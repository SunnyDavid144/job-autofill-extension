import { PlatformDetector, DetectionResult, DetectedField } from './types';
import { getFieldContext, identifyFieldType } from './field-patterns';

/**
 * Enhanced Ashby ATS detector
 * 
 * Ashby (jobs.ashbyhq.com) uses React with:
 * - Text inputs: standard <input> elements with labels
 * - Radio groups: <label> wrapping hidden <input type="radio"> + styled circle + <span> text
 * - Button groups (Yes/No): clickable <div> or <button> elements side by side
 * - File uploads: dropzone-style <input type="file">
 * - Custom questions: various field types with labels above
 * 
 * Key selectors:
 * - Form fields are inside a <form> element
 * - Labels use standard <label> with "for" attribute OR wrap the input
 * - Radio groups have a fieldset or div container with role="radiogroup" or multiple radio inputs
 * - The page has class patterns like ashby-application-form-*
 */
export class AshbyDetector implements PlatformDetector {
  platform = 'ashby' as const;

  canDetect(): boolean {
    return window.location.href.includes('ashbyhq.com') ||
           !!document.querySelector('[class*="ashby"]') ||
           !!document.querySelector('[data-testid*="application"]') ||
           !!document.querySelector('form[class*="application"]');
  }

  detect(): DetectionResult {
    const fields: DetectedField[] = [];
    const matchedElements = new Set<HTMLElement>();

    const form = document.querySelector('form') as HTMLFormElement | null;
    const searchRoot = form || document;

    // ===== PASS 1: Standard text inputs with labels =====
    const textInputs = searchRoot.querySelectorAll(
      'input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input:not([type]), textarea'
    );

    textInputs.forEach((el) => {
      const input = el as HTMLInputElement;
      if (input.type === 'hidden' || input.type === 'radio' || input.type === 'checkbox') return;
      if (!this.isVisible(input)) return;
      if (matchedElements.has(input)) return;

      const labelText = this.getLabel(input);
      const context = `${labelText} ${getFieldContext(input)}`;
      const { type, confidence } = identifyFieldType(context);

      if (type !== 'unknown' && confidence > 0.5) {
        matchedElements.add(input);
        fields.push({
          element: input,
          fieldType: type,
          confidence,
          platform: 'ashby',
          label: labelText || type,
        });
      }
    });

    // ===== PASS 2: Radio groups (Gender, Ethnicity, Veteran, Disability) =====
    // Ashby renders radio groups as a set of <input type="radio"> with the same name
    const radioGroups = new Map<string, HTMLInputElement[]>();
    const allRadios = searchRoot.querySelectorAll('input[type="radio"]');
    allRadios.forEach((radio) => {
      const input = radio as HTMLInputElement;
      const name = input.name;
      if (!name) return;
      if (!radioGroups.has(name)) radioGroups.set(name, []);
      radioGroups.get(name)!.push(input);
    });

    radioGroups.forEach((radios, name) => {
      if (radios.length < 2) return;

      // Find the group's label (usually a heading or label above the group)
      const groupLabel = this.getRadioGroupLabel(radios[0]);
      const context = `${groupLabel} ${name}`;
      const { type, confidence } = identifyFieldType(context);

      if (type !== 'unknown' && confidence > 0.5) {
        // Store the FIRST radio as the element — our fill engine will handle the group
        const firstRadio = radios[0];
        if (!matchedElements.has(firstRadio)) {
          matchedElements.add(firstRadio);
          fields.push({
            element: firstRadio,
            fieldType: type,
            confidence,
            platform: 'ashby',
            label: groupLabel || name,
            isRadioGroup: true,
            radioGroupName: name,
          } as DetectedField & { isRadioGroup?: boolean; radioGroupName?: string });
        }
      }
    });

    // ===== PASS 3: Button groups (Yes/No segmented controls) =====
    // These are typically a row of buttons/divs that act like radio buttons
    const buttonGroups = searchRoot.querySelectorAll(
      '[role="radiogroup"], [class*="button-group"], [class*="ButtonGroup"], [class*="segmented"], [class*="toggle-group"]'
    );

    buttonGroups.forEach((group) => {
      const buttons = group.querySelectorAll('button, [role="radio"], [class*="option"]');
      if (buttons.length < 2) return;

      const groupLabel = this.getContainerLabel(group as HTMLElement);
      const context = groupLabel;
      const { type, confidence } = identifyFieldType(context);

      if (type !== 'unknown' && confidence > 0.5) {
        const firstBtn = buttons[0] as HTMLElement;
        if (!matchedElements.has(firstBtn)) {
          matchedElements.add(firstBtn);
          fields.push({
            element: firstBtn,
            fieldType: type,
            confidence,
            platform: 'ashby',
            label: groupLabel || type,
            isButtonGroup: true,
          } as DetectedField & { isButtonGroup?: boolean });
        }
      }
    });

    // ===== PASS 4: Select dropdowns =====
    const selects = searchRoot.querySelectorAll('select');
    selects.forEach((el) => {
      const select = el as HTMLSelectElement;
      if (matchedElements.has(select)) return;

      const labelText = this.getLabel(select);
      const context = `${labelText} ${getFieldContext(select)}`;
      const { type, confidence } = identifyFieldType(context);

      if (type !== 'unknown' && confidence > 0.5) {
        matchedElements.add(select);
        fields.push({
          element: select,
          fieldType: type,
          confidence,
          platform: 'ashby',
          label: labelText || type,
        });
      }
    });

    // ===== PASS 5: File uploads =====
    const fileInputs = searchRoot.querySelectorAll('input[type="file"]');
    fileInputs.forEach((el) => {
      const input = el as HTMLElement;
      if (matchedElements.has(input)) return;

      const context = (getFieldContext(input) + ' ' + this.getLabel(input as HTMLInputElement)).toLowerCase();
      matchedElements.add(input);
      fields.push({
        element: input,
        fieldType: context.includes('cover') ? 'coverLetter' : 'resume',
        confidence: 0.9,
        platform: 'ashby',
        label: context.includes('cover') ? 'Cover Letter' : 'Resume',
      });
    });

    return {
      platform: 'ashby',
      fields,
      formElement: form,
      isApplicationPage: fields.length >= 2,
    };
  }

  /**
   * Get the label for a radio group by looking for nearby headings/labels
   */
  private getRadioGroupLabel(firstRadio: HTMLInputElement): string {
    // Strategy 1: Look for a fieldset > legend
    const fieldset = firstRadio.closest('fieldset');
    if (fieldset) {
      const legend = fieldset.querySelector('legend');
      if (legend) return (legend.textContent || '').trim();
    }

    // Strategy 2: Walk up to find a container with a heading/label before the radios
    let container = firstRadio.parentElement;
    for (let i = 0; i < 6 && container; i++) {
      // Check if this container has a label/heading that's NOT inside a radio label
      const heading = container.querySelector('h1, h2, h3, h4, h5, h6, [class*="heading"], [class*="title"], [class*="label"]:not(label)');
      if (heading) {
        const text = (heading.textContent || '').trim();
        // Make sure this heading isn't just an option label
        if (text.length < 100 && text.length > 2) return text;
      }

      // Check for a label element that's a sibling of the radio container (not wrapping a radio)
      const prevSibling = container.previousElementSibling;
      if (prevSibling && (prevSibling.tagName === 'LABEL' || prevSibling.tagName === 'P' || prevSibling.tagName === 'SPAN' || prevSibling.tagName.startsWith('H'))) {
        const text = (prevSibling.textContent || '').trim();
        if (text.length < 100 && text.length > 2) return text;
      }

      container = container.parentElement;
    }

    // Strategy 3: aria-label on a container
    const ariaContainer = firstRadio.closest('[aria-label], [aria-labelledby]');
    if (ariaContainer) {
      const ariaLabel = ariaContainer.getAttribute('aria-label');
      if (ariaLabel) return ariaLabel;
      const labelledBy = ariaContainer.getAttribute('aria-labelledby');
      if (labelledBy) {
        const labelEl = document.getElementById(labelledBy);
        if (labelEl) return (labelEl.textContent || '').trim();
      }
    }

    return '';
  }

  /**
   * Get label for a container element (button group, etc.)
   */
  private getContainerLabel(container: HTMLElement): string {
    // Look for a preceding label/heading
    const prev = container.previousElementSibling;
    if (prev) {
      const text = (prev.textContent || '').trim();
      if (text.length > 2 && text.length < 150) return text;
    }

    // Look for a parent with a label
    const parent = container.parentElement;
    if (parent) {
      const label = parent.querySelector('label, [class*="label"], [class*="title"], h3, h4, p');
      if (label && !container.contains(label)) {
        return (label.textContent || '').trim();
      }
    }

    return container.getAttribute('aria-label') || '';
  }

  private getLabel(el: HTMLInputElement | HTMLSelectElement): string {
    // label[for]
    if (el.id) {
      const label = document.querySelector(`label[for="${el.id}"]`);
      if (label) return (label.textContent || '').trim();
    }

    // Parent label (but not the radio option label)
    const parentLabel = el.closest('label');
    if (parentLabel && el.type !== 'radio') {
      return (parentLabel.textContent || '').replace(el.value || '', '').trim();
    }

    // Previous sibling
    const prev = el.parentElement?.previousElementSibling;
    if (prev && (prev.tagName === 'LABEL' || prev.tagName === 'SPAN' || prev.tagName === 'P')) {
      return (prev.textContent || '').trim();
    }

    // Container label
    const container = el.closest('[class*="field"], [class*="Field"], [class*="form-group"]');
    if (container) {
      const label = container.querySelector('label, [class*="label"]');
      if (label && label !== parentLabel) return (label.textContent || '').trim();
    }

    return el.getAttribute('aria-label') || el.getAttribute('placeholder') || '';
  }

  private isVisible(el: HTMLElement): boolean {
    // For radio inputs, they might be visually hidden but still functional
    if ((el as HTMLInputElement).type === 'radio') return true;
    if (!el.offsetParent && el.style.position !== 'fixed') return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }
}
