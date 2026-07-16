import { PlatformDetector, DetectionResult, DetectedField, FieldType } from './types';
import { getFieldContext, identifyFieldType } from './field-patterns';

/**
 * SmartRecruiters ATS detector
 * 
 * SmartRecruiters forms:
 * - Use React with controlled components
 * - URLs match jobs.smartrecruiters.com or *.smartrecruiters.com
 * - Forms have data-test attributes for automation
 * - Labels are well-structured with `for` attributes
 * - Custom dropdowns use role="listbox" pattern
 * - File uploads have a drag-drop zone + file input
 * - Multi-section layout (Personal, Experience, Questions, etc.)
 */
export class SmartRecruitersDetector implements PlatformDetector {
  platform = 'smartrecruiters' as const;

  canDetect(): boolean {
    const url = window.location.href;
    return url.includes('smartrecruiters.com') ||
           !!document.querySelector('[class*="smartrecruiters"]') ||
           !!document.querySelector('[data-test*="application"]') ||
           !!document.querySelector('.js-application-form');
  }

  detect(): DetectionResult {
    const fields: DetectedField[] = [];
    const matchedElements = new Set<HTMLElement>();

    const form = document.querySelector(
      'form[data-test*="application"], form.application-form, .js-application-form, form'
    ) as HTMLFormElement | null;

    const searchRoot = form || document;

    // ===== PASS 1: data-test attribute mappings =====
    const testMappings: Record<string, FieldType> = {
      'first-name': 'firstName',
      'firstName': 'firstName',
      'last-name': 'lastName',
      'lastName': 'lastName',
      'email': 'email',
      'phone': 'phone',
      'phoneNumber': 'phone',
      'location': 'location',
      'city': 'city',
      'state': 'state',
      'country': 'country',
      'zip': 'zipCode',
      'postalCode': 'zipCode',
      'linkedin': 'linkedIn',
      'linkedInUrl': 'linkedIn',
      'github': 'github',
      'portfolio': 'portfolio',
      'website': 'website',
      'currentCompany': 'currentCompany',
      'currentTitle': 'currentTitle',
    };

    for (const [testId, fieldType] of Object.entries(testMappings)) {
      const el = searchRoot.querySelector(
        `[data-test="${testId}"] input, [data-test="${testId}"] select, [data-test="${testId}"] textarea, ` +
        `[data-test="${testId}"], ` +
        `input[data-test="${testId}"], select[data-test="${testId}"], textarea[data-test="${testId}"]`
      ) as HTMLElement;

      if (el && !matchedElements.has(el) && this.isFillable(el)) {
        matchedElements.add(el);
        fields.push({
          element: el,
          fieldType,
          confidence: 0.93,
          platform: 'smartrecruiters',
          label: this.getLabel(el) || testId.replace(/([A-Z])/g, ' $1').trim(),
        });
      }
    }

    // ===== PASS 2: Name attribute patterns =====
    const namePatterns: [RegExp, FieldType][] = [
      [/^first.?name$/i, 'firstName'],
      [/^last.?name$/i, 'lastName'],
      [/^email$/i, 'email'],
      [/^phone/i, 'phone'],
      [/^city$/i, 'city'],
      [/^state$/i, 'state'],
      [/^country$/i, 'country'],
      [/^zip|postal/i, 'zipCode'],
      [/linkedin/i, 'linkedIn'],
      [/github/i, 'github'],
      [/website|portfolio/i, 'website'],
    ];

    const allInputs = searchRoot.querySelectorAll('input, select, textarea');
    allInputs.forEach((el) => {
      const input = el as HTMLInputElement;
      if (matchedElements.has(input)) return;
      if (input.type === 'hidden' || input.type === 'submit' || input.type === 'button') return;
      if (!this.isVisible(input)) return;

      const name = input.name || '';
      for (const [pattern, fieldType] of namePatterns) {
        if (pattern.test(name)) {
          matchedElements.add(input);
          fields.push({
            element: input,
            fieldType,
            confidence: 0.88,
            platform: 'smartrecruiters',
            label: this.getLabel(input) || name,
          });
          return;
        }
      }
    });

    // ===== PASS 3: Label-based detection for remaining fields =====
    const formGroups = searchRoot.querySelectorAll(
      '.form-group, .field-group, [class*="field"], [class*="FormField"], [class*="formField"]'
    );

    formGroups.forEach((group) => {
      const label = group.querySelector('label, .label, [class*="label"]');
      const input = group.querySelector('input, select, textarea, [role="combobox"]') as HTMLElement;

      if (!label || !input) return;
      if (matchedElements.has(input)) return;
      if (!this.isVisible(input)) return;

      const labelText = (label.textContent || '').trim();
      const { type, confidence } = identifyFieldType(labelText);

      if (type !== 'unknown' && confidence > 0.5) {
        matchedElements.add(input);
        fields.push({
          element: input,
          fieldType: type,
          confidence: confidence * 0.85,
          platform: 'smartrecruiters',
          label: labelText,
        });
      }
    });

    // ===== PASS 4: ARIA-based detection =====
    const ariaElements = searchRoot.querySelectorAll('[aria-label]');
    ariaElements.forEach((el) => {
      const input = el as HTMLElement;
      if (matchedElements.has(input)) return;
      if (!this.isFillable(input)) return;
      if (!this.isVisible(input)) return;

      const ariaLabel = input.getAttribute('aria-label') || '';
      const { type, confidence } = identifyFieldType(ariaLabel);

      if (type !== 'unknown' && confidence > 0.6) {
        matchedElements.add(input);
        fields.push({
          element: input,
          fieldType: type,
          confidence: confidence * 0.8,
          platform: 'smartrecruiters',
          label: ariaLabel,
        });
      }
    });

    // ===== PASS 5: File uploads =====
    const fileZones = searchRoot.querySelectorAll(
      'input[type="file"], [class*="dropzone"], [class*="upload"], [data-test*="upload"], [data-test*="resume"]'
    );
    fileZones.forEach((el) => {
      let target = el as HTMLElement;
      if (target.tagName !== 'INPUT' || (target as HTMLInputElement).type !== 'file') {
        const fileInput = target.querySelector('input[type="file"]');
        if (fileInput) target = fileInput as HTMLElement;
        else return;
      }
      if (matchedElements.has(target)) return;

      const context = (getFieldContext(target) + ' ' + this.getLabel(target)).toLowerCase();
      matchedElements.add(target);
      fields.push({
        element: target,
        fieldType: context.includes('cover') ? 'coverLetter' : 'resume',
        confidence: 0.9,
        platform: 'smartrecruiters',
        label: context.includes('cover') ? 'Cover Letter' : 'Resume / CV',
      });
    });

    // ===== PASS 6: EEO/Voluntary questions =====
    const eeoSection = searchRoot.querySelector(
      '[class*="equal-opportunity"], [class*="eeo"], [data-test*="eeo"], [class*="voluntary"]'
    );
    if (eeoSection) {
      const eeoInputs = eeoSection.querySelectorAll('select, input[type="radio"], [role="combobox"]');
      eeoInputs.forEach((el) => {
        const input = el as HTMLElement;
        if (matchedElements.has(input)) return;

        const context = getFieldContext(input) + ' ' + this.getLabel(input);
        const { type, confidence } = identifyFieldType(context);

        if (type !== 'unknown') {
          matchedElements.add(input);
          fields.push({
            element: input,
            fieldType: type,
            confidence,
            platform: 'smartrecruiters',
            label: this.getLabel(input) || type,
          });
        }
      });
    }

    return {
      platform: 'smartrecruiters',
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
    if (parentLabel) {
      const text = parentLabel.textContent || '';
      // Remove the input's own text content
      return text.replace(input.value || '', '').trim();
    }

    const container = el.closest('.form-group, .field-group, [class*="field"], [class*="Field"]');
    if (container) {
      const label = container.querySelector('label, .label, [class*="label"], [class*="Label"]');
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
    if (el.getAttribute('role') === 'combobox') return true;
    if (el.getAttribute('contenteditable') === 'true') return true;
    return false;
  }

  private isVisible(el: HTMLElement): boolean {
    if (!el.offsetParent && el.style.position !== 'fixed') return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
  }
}
