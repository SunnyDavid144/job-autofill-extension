import { PlatformDetector, DetectionResult, DetectedField, FieldType } from './types';
import { getFieldContext, identifyFieldType } from './field-patterns';

/**
 * Lever ATS detector
 * Lever forms at jobs.lever.co use:
 * - .application-form
 * - input[name="name"], input[name="email"], input[name="phone"]
 * - .application-question with textarea
 * - Custom questions with data attributes
 */
export class LeverDetector implements PlatformDetector {
  platform = 'lever' as const;

  canDetect(): boolean {
    return window.location.href.includes('jobs.lever.co') ||
           !!document.querySelector('.posting-page') ||
           !!document.querySelector('[data-qa="application-form"]');
  }

  detect(): DetectionResult {
    const fields: DetectedField[] = [];
    const form = document.querySelector('.application-form, form.postings-form, form') as HTMLFormElement | null;

    // Lever known fields
    const leverMappings: Record<string, FieldType> = {
      'name': 'fullName',
      'email': 'email',
      'phone': 'phone',
      'org': 'currentCompany',
      'urls[LinkedIn]': 'linkedIn',
      'urls[GitHub]': 'github',
      'urls[Portfolio]': 'portfolio',
      'urls[Twitter]': 'website',
      'urls[Other]': 'website',
    };

    for (const [name, fieldType] of Object.entries(leverMappings)) {
      const el = document.querySelector(`[name="${name}"]`) as HTMLElement;
      if (el) {
        fields.push({
          element: el,
          fieldType,
          confidence: 0.95,
          platform: 'lever',
          label: this.getLabel(el) || name,
        });
      }
    }

    // Lever URL fields (they use a pattern with labels)
    const urlSections = document.querySelectorAll('.application-additional');
    urlSections.forEach((section) => {
      const inputs = section.querySelectorAll('input[type="text"]');
      inputs.forEach((input) => {
        const el = input as HTMLElement;
        if (fields.some((f) => f.element === el)) return;
        const context = getFieldContext(el);
        const { type, confidence } = identifyFieldType(context);
        if (type !== 'unknown') {
          fields.push({ element: el, fieldType: type, confidence, platform: 'lever', label: this.getLabel(el) || context.substring(0, 40) });
        }
      });
    });

    // Resume upload
    const fileInput = document.querySelector('input[type="file"][name="resume"]') ||
                      document.querySelector('.application-form input[type="file"]');
    if (fileInput) {
      fields.push({
        element: fileInput as HTMLElement,
        fieldType: 'resume',
        confidence: 0.95,
        platform: 'lever',
        label: 'Resume / CV',
      });
    }

    // Scan remaining inputs
    const matchedElements = new Set(fields.map((f) => f.element));
    const allInputs = (form || document).querySelectorAll('.application-form input, .application-form select, .application-form textarea');
    allInputs.forEach((el) => {
      if (matchedElements.has(el as HTMLElement)) return;
      const input = el as HTMLInputElement;
      if (input.type === 'hidden' || input.type === 'submit' || input.type === 'file') return;

      const context = getFieldContext(input);
      const { type, confidence } = identifyFieldType(context);
      if (type !== 'unknown' && confidence > 0.5) {
        fields.push({
          element: input,
          fieldType: type,
          confidence,
          platform: 'lever',
          label: this.getLabel(input) || context.substring(0, 40),
        });
      }
    });

    return {
      platform: 'lever',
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
    const container = el.closest('.application-question, .posting-field');
    if (container) {
      const label = container.querySelector('label, .label, .posting-field-label');
      if (label) return label.textContent?.trim() || '';
    }
    return '';
  }
}
