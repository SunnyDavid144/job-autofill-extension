import { PlatformDetector, DetectionResult, DetectedField, FieldType } from './types';
import { getFieldContext, identifyFieldType } from './field-patterns';

/**
 * iCIMS ATS detector
 * 
 * iCIMS is widely used by large enterprises. Their application forms:
 * - Use iframes heavily (the application form is often inside an iframe)
 * - Have predictable field naming: `input[name="FirstName"]`, `input[name="LastName"]`
 * - Use class patterns like `.iCIMS_Field`, `.iCIMS_InfoMsg`
 * - Labels use `for` attributes reliably
 * - Dropdowns are usually native <select> elements
 * - File uploads use standard file inputs
 * - URLs match *.icims.com/jobs/{id}/application or similar
 */
export class ICIMSDetector implements PlatformDetector {
  platform = 'icims' as const;

  canDetect(): boolean {
    const url = window.location.href;
    return url.includes('icims.com') ||
           url.includes('.icims.') ||
           !!document.querySelector('.iCIMS_MainWrapper') ||
           !!document.querySelector('[class*="icims"]') ||
           !!document.querySelector('form[name="application"]');
  }

  detect(): DetectionResult {
    const fields: DetectedField[] = [];
    const matchedElements = new Set<HTMLElement>();

    // Find the application form
    const form = document.querySelector(
      'form[name="application"], form[id*="application"], form.iCIMS_Form, form'
    ) as HTMLFormElement | null;

    const searchRoot = form || document;

    // ===== PASS 1: iCIMS known name-based mappings =====
    const nameMappings: Record<string, FieldType> = {
      'FirstName': 'firstName',
      'LastName': 'lastName',
      'Email': 'email',
      'Phone': 'phone',
      'MobilePhone': 'phone',
      'Street': 'address',
      'City': 'city',
      'State': 'state',
      'Zip': 'zipCode',
      'ZipCode': 'zipCode',
      'PostalCode': 'zipCode',
      'Country': 'country',
      'LinkedIn': 'linkedIn',
      'LinkedInProfile': 'linkedIn',
      'Website': 'website',
      'Portfolio': 'portfolio',
      'CurrentEmployer': 'currentCompany',
      'CurrentTitle': 'currentTitle',
      'JobTitle': 'currentTitle',
      'School': 'school',
      'Degree': 'degree',
      'Major': 'fieldOfStudy',
      'GPA': 'gpa',
      'Gender': 'gender',
      'Ethnicity': 'ethnicity',
      'Race': 'ethnicity',
      'VeteranStatus': 'veteranStatus',
      'Disability': 'disabilityStatus',
    };

    for (const [name, fieldType] of Object.entries(nameMappings)) {
      // Try exact name, then partial name match
      const el = searchRoot.querySelector(
        `input[name="${name}"], select[name="${name}"], textarea[name="${name}"], ` +
        `input[name*="${name}" i], select[name*="${name}" i], textarea[name*="${name}" i]`
      ) as HTMLElement;

      if (el && !matchedElements.has(el)) {
        matchedElements.add(el);
        fields.push({
          element: el,
          fieldType,
          confidence: 0.92,
          platform: 'icims',
          label: this.getLabel(el) || name,
        });
      }
    }

    // ===== PASS 2: ID-based matching =====
    const idMappings: Record<string, FieldType> = {
      'firstName': 'firstName',
      'lastName': 'lastName',
      'email': 'email',
      'phone': 'phone',
      'address': 'address',
      'city': 'city',
      'state': 'state',
      'zip': 'zipCode',
      'country': 'country',
    };

    for (const [idPart, fieldType] of Object.entries(idMappings)) {
      const el = searchRoot.querySelector(
        `[id*="${idPart}" i]:is(input, select, textarea)`
      ) as HTMLElement;

      if (el && !matchedElements.has(el)) {
        matchedElements.add(el);
        fields.push({
          element: el,
          fieldType,
          confidence: 0.85,
          platform: 'icims',
          label: this.getLabel(el) || idPart,
        });
      }
    }

    // ===== PASS 3: Scan remaining visible form fields =====
    const allInputs = searchRoot.querySelectorAll(
      'input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select, textarea'
    );

    allInputs.forEach((el) => {
      const input = el as HTMLInputElement;
      if (matchedElements.has(input)) return;
      if (!this.isVisible(input)) return;

      const context = getFieldContext(input);
      const labelText = this.getLabel(input);
      const fullContext = `${labelText} ${context}`;
      const { type, confidence } = identifyFieldType(fullContext);

      if (type !== 'unknown' && confidence > 0.5) {
        matchedElements.add(input);
        fields.push({
          element: input,
          fieldType: type,
          confidence: confidence * 0.85,
          platform: 'icims',
          label: labelText || context.substring(0, 40),
        });
      }
    });

    // ===== PASS 4: File uploads =====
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
        platform: 'icims',
        label: context.includes('cover') ? 'Cover Letter' : 'Resume / CV',
      });
    });

    return {
      platform: 'icims',
      fields,
      formElement: form,
      isApplicationPage: fields.length >= 2,
    };
  }

  private getLabel(el: HTMLElement): string {
    const input = el as HTMLInputElement;

    // label[for] association
    if (input.id) {
      const label = document.querySelector(`label[for="${input.id}"]`);
      if (label) return (label.textContent || '').trim();
    }

    // Parent label
    const parentLabel = el.closest('label');
    if (parentLabel) return (parentLabel.textContent || '').trim();

    // iCIMS-specific: look for .iCIMS_Label in the same row/container
    const container = el.closest('.iCIMS_Field, .iCIMS_TableRow, .form-group, [class*="field"]');
    if (container) {
      const label = container.querySelector('.iCIMS_Label, label, .label, [class*="label"]');
      if (label) return (label.textContent || '').trim();
    }

    // aria-label
    return el.getAttribute('aria-label') || '';
  }

  private isVisible(el: HTMLElement): boolean {
    if (!el.offsetParent && el.style.position !== 'fixed') return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
  }
}
