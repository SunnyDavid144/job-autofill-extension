import { PlatformDetector, DetectionResult, DetectedField } from './types';
import { getFieldContext, identifyFieldType } from './field-patterns';

/**
 * BambooHR ATS detector
 * 
 * BambooHR application pages:
 * - URLs match *.bamboohr.com/careers/* or *.bamboohr.com/jobs/*
 * - Use standard HTML forms with predictable field naming
 * - Fields use id/name like "firstName", "lastName", "email", etc.
 * - Radio buttons are standard <input type="radio">
 * - File uploads are standard <input type="file">
 * - EEO section uses select dropdowns
 * - Custom questions use textarea or select elements
 */
export class BambooHRDetector implements PlatformDetector {
  platform = 'bamboohr' as const;

  canDetect(): boolean {
    const url = window.location.href;
    return url.includes('bamboohr.com') ||
           !!document.querySelector('[class*="bamboo"]') ||
           !!document.querySelector('[id*="bamboo"]') ||
           !!document.querySelector('form[class*="application"], form[id*="application"]');
  }

  detect(): DetectionResult {
    const fields: DetectedField[] = [];
    const matchedElements = new Set<HTMLElement>();

    const form = document.querySelector(
      'form[class*="application"], form[id*="application"], form[class*="careers"], form'
    ) as HTMLFormElement | null;

    const searchRoot = form || document;

    // ===== Known BambooHR field patterns =====
    const knownFields: [string, string][] = [
      ['firstName', 'firstName'],
      ['first_name', 'firstName'],
      ['lastName', 'lastName'],
      ['last_name', 'lastName'],
      ['email', 'email'],
      ['phone', 'phone'],
      ['phoneNumber', 'phone'],
      ['address', 'address'],
      ['streetAddress', 'address'],
      ['city', 'city'],
      ['state', 'state'],
      ['zip', 'zipCode'],
      ['zipCode', 'zipCode'],
      ['postalCode', 'zipCode'],
      ['country', 'country'],
      ['linkedin', 'linkedIn'],
      ['linkedinUrl', 'linkedIn'],
      ['github', 'github'],
      ['website', 'website'],
      ['portfolio', 'portfolio'],
      ['currentCompany', 'currentCompany'],
      ['currentTitle', 'currentTitle'],
      ['coverLetter', 'coverLetter'],
      ['resume', 'resume'],
      ['gender', 'gender'],
      ['ethnicity', 'ethnicity'],
      ['race', 'ethnicity'],
      ['veteranStatus', 'veteranStatus'],
      ['disability', 'disabilityStatus'],
    ];

    // Match by name, id, or data attributes
    for (const [pattern, fieldType] of knownFields) {
      const selectors = [
        `[name="${pattern}" i]`,
        `[id="${pattern}" i]`,
        `[name*="${pattern}" i]`,
        `[id*="${pattern}" i]`,
        `[data-field="${pattern}" i]`,
      ];

      for (const selector of selectors) {
        const el = searchRoot.querySelector(selector) as HTMLElement;
        if (el && !matchedElements.has(el) && this.isFillable(el)) {
          matchedElements.add(el);
          fields.push({
            element: el,
            fieldType: fieldType as DetectedField['fieldType'],
            confidence: 0.9,
            platform: 'bamboohr',
            label: this.getLabel(el) || pattern,
          });
          break;
        }
      }
    }

    // ===== Scan remaining fields by label text =====
    const allInputs = searchRoot.querySelectorAll(
      'input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select, textarea'
    );

    allInputs.forEach((el) => {
      const input = el as HTMLElement;
      if (matchedElements.has(input)) return;
      if (!this.isVisible(input)) return;

      const labelText = this.getLabel(input);
      const context = `${labelText} ${getFieldContext(input)}`;
      const { type, confidence } = identifyFieldType(context);

      if (type !== 'unknown' && confidence > 0.5) {
        matchedElements.add(input);
        fields.push({
          element: input,
          fieldType: type,
          confidence: confidence * 0.85,
          platform: 'bamboohr',
          label: labelText || context.substring(0, 40),
        });
      }
    });

    // ===== File uploads =====
    const fileInputs = searchRoot.querySelectorAll('input[type="file"]');
    fileInputs.forEach((el) => {
      const input = el as HTMLElement;
      if (matchedElements.has(input)) return;

      const context = (getFieldContext(input) + ' ' + this.getLabel(input)).toLowerCase();
      matchedElements.add(input);
      fields.push({
        element: input,
        fieldType: context.includes('cover') ? 'coverLetter' : 'resume',
        confidence: 0.9,
        platform: 'bamboohr',
        label: context.includes('cover') ? 'Cover Letter' : 'Resume',
      });
    });

    return {
      platform: 'bamboohr',
      fields,
      formElement: form,
      isApplicationPage: fields.length >= 2,
    };
  }

  private getLabel(el: HTMLElement): string {
    const input = el as HTMLInputElement;
    if (input.id) {
      const label = document.querySelector(`label[for="${input.id}"]`);
      if (label) return (label.textContent || '').trim();
    }
    const parentLabel = el.closest('label');
    if (parentLabel) return (parentLabel.textContent || '').trim();
    const container = el.closest('.field, .form-group, [class*="field"], [class*="Field"]');
    if (container) {
      const label = container.querySelector('label, [class*="label"]');
      if (label) return (label.textContent || '').trim();
    }
    return el.getAttribute('aria-label') || el.getAttribute('placeholder') || '';
  }

  private isFillable(el: HTMLElement): boolean {
    const tag = el.tagName;
    if (tag === 'SELECT' || tag === 'TEXTAREA') return true;
    if (tag === 'INPUT') {
      const type = (el as HTMLInputElement).type;
      return !['hidden', 'submit', 'button', 'image'].includes(type);
    }
    return false;
  }

  private isVisible(el: HTMLElement): boolean {
    if ((el as HTMLInputElement).type === 'radio') return true;
    if (!el.offsetParent && el.style.position !== 'fixed') return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }
}
