import { PlatformDetector, DetectionResult, DetectedField, FieldType } from './types';
import { getFieldContext, identifyFieldType } from './field-patterns';

/**
 * Greenhouse ATS detector
 * Greenhouse forms use predictable IDs and class patterns:
 * - #first_name, #last_name, #email, #phone
 * - .field with label associations
 * - data-qa attributes on some fields
 * - Embedded forms: companies embed Greenhouse via iframe or grnhse_app div
 *   on their own domain (e.g., careers.stripe.com, jobs.ramp.com)
 */
export class GreenhouseDetector implements PlatformDetector {
  platform = 'greenhouse' as const;

  canDetect(): boolean {
    const url = window.location.href;
    // Direct Greenhouse URLs
    if (url.includes('greenhouse.io')) return true;
    // Greenhouse meta tag (embedded forms)
    const metaGH = document.querySelector('meta[name="greenhouse"]');
    if (metaGH) return true;
    // Greenhouse form element (embedded via script)
    const ghForm = document.querySelector('#application_form, #grnhse_app, [id*="greenhouse"], [class*="greenhouse"]');
    if (ghForm) return true;
    // Greenhouse iframe on company career pages
    const ghIframe = document.querySelector('iframe[src*="greenhouse.io"], iframe[src*="grnh.se"]');
    if (ghIframe) return true;
    // Greenhouse-specific field patterns
    const ghFields = document.querySelector('#first_name, #last_name, [name="first_name"][id*="name"]');
    return !!ghFields;
  }

  detect(): DetectionResult {
    const fields: DetectedField[] = [];
    const form = document.querySelector('#application_form, #grnhse_app, form') as HTMLFormElement | null;

    // Known Greenhouse field IDs
    const knownMappings: Record<string, FieldType> = {
      'first_name': 'firstName',
      'last_name': 'lastName',
      'email': 'email',
      'phone': 'phone',
      'location': 'location',
      'linkedin_url': 'linkedIn',
      'github_url': 'github',
      'portfolio_url': 'portfolio',
      'website_url': 'website',
      'current_company': 'currentCompany',
      'current_title': 'currentTitle',
    };

    // First pass: known ID mappings
    for (const [id, fieldType] of Object.entries(knownMappings)) {
      const el = document.getElementById(id) ||
                 document.querySelector(`[name="${id}"]`) ||
                 document.querySelector(`[name*="${id}"]`);
      if (el && el instanceof HTMLElement) {
        fields.push({
          element: el,
          fieldType,
          confidence: 0.95,
          platform: 'greenhouse',
          label: this.getLabel(el) || id.replace(/_/g, ' '),
        });
      }
    }

    // Second pass: scan all inputs/selects/textareas not yet matched
    const matchedElements = new Set(fields.map((f) => f.element));
    const allInputs = form
      ? form.querySelectorAll('input, select, textarea')
      : document.querySelectorAll('#application_form input, #application_form select, #application_form textarea, .application-form input, .application-form select, .application-form textarea');

    allInputs.forEach((el) => {
      if (matchedElements.has(el as HTMLElement)) return;
      const input = el as HTMLInputElement;
      if (input.type === 'hidden' || input.type === 'submit') return;

      const context = getFieldContext(input);
      const { type, confidence } = identifyFieldType(context);

      if (type !== 'unknown' && confidence > 0.5) {
        fields.push({
          element: input,
          fieldType: type,
          confidence,
          platform: 'greenhouse',
          label: this.getLabel(input) || context.substring(0, 40),
        });
      }
    });

    // Detect resume file input
    const fileInputs = document.querySelectorAll('input[type="file"]');
    fileInputs.forEach((el) => {
      const context = getFieldContext(el as HTMLElement).toLowerCase();
      if (context.includes('resume') || context.includes('cv')) {
        fields.push({
          element: el as HTMLElement,
          fieldType: 'resume',
          confidence: 0.9,
          platform: 'greenhouse',
          label: 'Resume',
        });
      } else if (context.includes('cover')) {
        fields.push({
          element: el as HTMLElement,
          fieldType: 'coverLetter',
          confidence: 0.9,
          platform: 'greenhouse',
          label: 'Cover Letter',
        });
      }
    });

    return {
      platform: 'greenhouse',
      fields,
      formElement: form,
      isApplicationPage: fields.length >= 2,
    };
  }

  private getLabel(el: HTMLElement): string {
    const input = el as HTMLInputElement;
    if (input.id) {
      const label = document.querySelector(`label[for="${input.id}"]`);
      if (label) return label.textContent?.trim() || '';
    }
    const parent = el.closest('.field, .form-field, .application-field');
    if (parent) {
      const label = parent.querySelector('label');
      if (label) return label.textContent?.trim() || '';
    }
    return '';
  }
}
