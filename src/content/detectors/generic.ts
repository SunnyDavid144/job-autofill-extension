import { PlatformDetector, DetectionResult, DetectedField } from './types';
import { getFieldContext, identifyFieldType } from './field-patterns';

/**
 * Generic form detector - fallback for unknown ATS platforms.
 * Scans all visible form fields and uses heuristics to identify them.
 */
export class GenericDetector implements PlatformDetector {
  platform = 'generic' as const;

  canDetect(): boolean {
    // Generic detector is always available as a fallback
    // But only returns true if we find what looks like a job application form
    return this.hasApplicationForm();
  }

  detect(): DetectionResult {
    const fields: DetectedField[] = [];

    // Find the most likely application form
    const form = this.findApplicationForm();
    const searchRoot = form || document;

    // Get all fillable elements
    const inputs = searchRoot.querySelectorAll('input, select, textarea');
    inputs.forEach((el) => {
      const input = el as HTMLInputElement;

      // Skip hidden, submit, and already-filled fields
      if (input.type === 'hidden' || input.type === 'submit' || input.type === 'button') return;
      if (!this.isVisible(input)) return;

      const context = getFieldContext(input);
      const { type, confidence } = identifyFieldType(context);

      if (type !== 'unknown' && confidence > 0.5) {
        fields.push({
          element: input,
          fieldType: type,
          confidence: confidence * 0.8, // Slightly lower confidence for generic detection
          platform: 'generic',
          label: this.getFieldLabel(input) || context.substring(0, 40),
        });
      }
    });

    return {
      platform: 'generic',
      fields,
      formElement: form,
      isApplicationPage: fields.length >= 2, // Need at least 2 recognized fields
    };
  }

  private hasApplicationForm(): boolean {
    // URL heuristics
    const url = window.location.href.toLowerCase();
    if (url.includes('/apply') || url.includes('/application') || url.includes('/careers/') || url.includes('/jobs/')) {
      return true;
    }

    // Page content heuristics
    const pageText = document.body.innerText.toLowerCase();
    const applicationKeywords = ['apply', 'application', 'submit your', 'personal information', 'upload resume', 'cover letter', 'work experience'];
    const matchCount = applicationKeywords.filter((k) => pageText.includes(k)).length;
    return matchCount >= 2;
  }

  private findApplicationForm(): HTMLFormElement | null {
    // Look for forms with application-related classes/IDs
    const candidates = [
      'form[class*="apply"]',
      'form[class*="application"]',
      'form[id*="apply"]',
      'form[id*="application"]',
      'form[action*="apply"]',
      'form[action*="application"]',
    ];

    for (const selector of candidates) {
      const form = document.querySelector(selector) as HTMLFormElement;
      if (form) return form;
    }

    // Fall back to the form with the most inputs
    const forms = Array.from(document.querySelectorAll('form'));
    if (forms.length === 0) return null;

    return forms.reduce((best, current) => {
      const bestInputs = best.querySelectorAll('input, select, textarea').length;
      const currentInputs = current.querySelectorAll('input, select, textarea').length;
      return currentInputs > bestInputs ? current : best;
    });
  }

  private isVisible(el: HTMLElement): boolean {
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0' &&
           el.offsetWidth > 0 && el.offsetHeight > 0;
  }

  private getFieldLabel(el: HTMLElement): string {
    const input = el as HTMLInputElement;

    // Check for label[for]
    if (input.id) {
      const label = document.querySelector(`label[for="${input.id}"]`);
      if (label) return label.textContent?.trim() || '';
    }

    // Parent label
    const parentLabel = el.closest('label');
    if (parentLabel) return parentLabel.textContent?.trim() || '';

    // aria-label
    const ariaLabel = el.getAttribute('aria-label');
    if (ariaLabel) return ariaLabel;

    // Placeholder
    if (input.placeholder) return input.placeholder;

    return '';
  }
}
