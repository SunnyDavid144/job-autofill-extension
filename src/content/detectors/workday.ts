import { PlatformDetector, DetectionResult, DetectedField, FieldType } from './types';
import { getFieldContext, identifyFieldType } from './field-patterns';

/**
 * Enhanced Workday ATS detector
 * 
 * Workday is the most complex ATS to handle because:
 * 1. Custom React components for all form elements
 * 2. Dropdowns are custom comboboxes (not native <select>)
 * 3. Multi-step application flow (My Information → My Experience → Application Questions → etc.)
 * 4. data-automation-id attributes are the most reliable selectors
 * 5. Some instances use different automation IDs depending on configuration
 * 6. File uploads use a button + hidden file input pattern
 * 7. Phone numbers have separate country code + number fields
 * 8. Address uses country-dependent field sets
 */
export class WorkdayDetector implements PlatformDetector {
  platform = 'workday' as const;

  canDetect(): boolean {
    const url = window.location.href;
    return url.includes('myworkdayjobs.com') ||
           url.includes('workday.com') ||
           !!document.querySelector('[data-automation-id="jobPostingPage"]') ||
           !!document.querySelector('[data-automation-id="applyButton"]') ||
           !!document.querySelector('[data-automation-id="navigationBar"]') ||
           !!document.querySelector('[class*="workday"]');
  }

  detect(): DetectionResult {
    const fields: DetectedField[] = [];
    const matchedElements = new Set<HTMLElement>();

    // Detect the current page/step
    const currentStep = this.detectCurrentStep();

    // ===== PASS 1: Direct automation-id mappings =====
    const directMappings = this.getDirectMappings();
    for (const [selector, fieldType, label] of directMappings) {
      const elements = document.querySelectorAll(selector);
      elements.forEach((el) => {
        const target = this.findFillableChild(el as HTMLElement);
        if (target && !matchedElements.has(target)) {
          matchedElements.add(target);
          fields.push({
            element: target,
            fieldType,
            confidence: 0.95,
            platform: 'workday',
            label,
            isCombobox: this.isWorkdayDropdown(target),
          } as DetectedField & { isCombobox?: boolean });
        }
      });
    }

    // ===== PASS 2: Pattern-based automation-id matching =====
    const allAutoElements = document.querySelectorAll('[data-automation-id]');
    allAutoElements.forEach((el) => {
      const autoId = el.getAttribute('data-automation-id') || '';
      const target = this.findFillableChild(el as HTMLElement);
      if (!target || matchedElements.has(target)) return;

      const fieldType = this.inferFieldTypeFromAutoId(autoId);
      if (fieldType !== 'unknown') {
        matchedElements.add(target);
        fields.push({
          element: target,
          fieldType,
          confidence: 0.88,
          platform: 'workday',
          label: this.formatAutoId(autoId),
          isCombobox: this.isWorkdayDropdown(target),
        } as DetectedField & { isCombobox?: boolean });
      }
    });

    // ===== PASS 3: ARIA-labeled inputs =====
    const ariaInputs = document.querySelectorAll(
      'input[aria-label], textarea[aria-label], [role="combobox"][aria-label], [role="spinbutton"][aria-label]'
    );
    ariaInputs.forEach((el) => {
      const input = el as HTMLInputElement;
      if (matchedElements.has(input)) return;
      if (input.type === 'hidden' || input.type === 'submit' || input.type === 'button') return;
      if (!this.isVisible(input)) return;

      const ariaLabel = input.getAttribute('aria-label') || '';
      const context = `${ariaLabel} ${getFieldContext(input)}`;
      const { type, confidence } = identifyFieldType(context);

      if (type !== 'unknown' && confidence > 0.5) {
        matchedElements.add(input);
        fields.push({
          element: input,
          fieldType: type,
          confidence: confidence * 0.9,
          platform: 'workday',
          label: ariaLabel || context.substring(0, 40),
          isCombobox: this.isWorkdayDropdown(input),
        } as DetectedField & { isCombobox?: boolean });
      }
    });

    // ===== PASS 4: Label-associated inputs =====
    const labels = document.querySelectorAll('label[for], label[data-automation-id]');
    labels.forEach((labelEl) => {
      const labelText = (labelEl.textContent || '').trim();
      if (!labelText) return;

      // Find associated input
      const forId = labelEl.getAttribute('for');
      let input: HTMLElement | null = null;
      if (forId) {
        input = document.getElementById(forId);
      }
      if (!input) {
        // Look for next sibling input
        const parent = labelEl.parentElement;
        if (parent) {
          input = parent.querySelector('input, textarea, select, [role="combobox"]');
        }
      }

      if (!input || matchedElements.has(input)) return;
      if (!this.isVisible(input)) return;

      const { type, confidence } = identifyFieldType(labelText);
      if (type !== 'unknown' && confidence > 0.5) {
        matchedElements.add(input);
        fields.push({
          element: input,
          fieldType: type,
          confidence: confidence * 0.85,
          platform: 'workday',
          label: labelText,
          isCombobox: this.isWorkdayDropdown(input),
        } as DetectedField & { isCombobox?: boolean });
      }
    });

    // ===== PASS 5: Workday custom dropdown buttons =====
    const dropdownButtons = document.querySelectorAll(
      '[data-automation-id*="select"] button, [data-automation-id*="dropdown"] button, button[aria-haspopup="listbox"]'
    );
    dropdownButtons.forEach((btn) => {
      const button = btn as HTMLElement;
      if (matchedElements.has(button)) return;

      const container = button.closest('[data-automation-id]');
      const autoId = container?.getAttribute('data-automation-id') || '';
      const ariaLabel = button.getAttribute('aria-label') || container?.getAttribute('aria-label') || '';
      const context = `${autoId} ${ariaLabel}`;
      const { type, confidence } = identifyFieldType(context);

      if (type !== 'unknown') {
        matchedElements.add(button);
        fields.push({
          element: button,
          fieldType: type,
          confidence: confidence * 0.85,
          platform: 'workday',
          label: ariaLabel || this.formatAutoId(autoId),
          isCombobox: true,
        } as DetectedField & { isCombobox?: boolean });
      }
    });

    // ===== PASS 6: File uploads =====
    const fileUploadSelectors = [
      '[data-automation-id*="resume"] input[type="file"]',
      '[data-automation-id*="upload"] input[type="file"]',
      '[data-automation-id*="file"] input[type="file"]',
      '[data-automation-id*="attachResume"]',
      '[data-automation-id*="Resume"]',
      'input[type="file"]',
    ];

    for (const selector of fileUploadSelectors) {
      const els = document.querySelectorAll(selector);
      els.forEach((el) => {
        let target = el as HTMLElement;
        // If not a file input, look for one inside
        if (target.tagName !== 'INPUT' || (target as HTMLInputElement).type !== 'file') {
          const fileInput = target.querySelector('input[type="file"]');
          if (fileInput) target = fileInput as HTMLElement;
        }
        if (matchedElements.has(target)) return;

        const context = getFieldContext(target).toLowerCase();
        const isResume = context.includes('resume') || context.includes('cv') || !context.includes('cover');
        matchedElements.add(target);
        fields.push({
          element: target,
          fieldType: isResume ? 'resume' : 'coverLetter',
          confidence: 0.9,
          platform: 'workday',
          label: isResume ? 'Resume / CV' : 'Cover Letter',
        });
      });
    }

    // Determine form element
    const form = document.querySelector(
      '[data-automation-id="jobApplicationForm"], [data-automation-id="questionnairePage"], form'
    ) as HTMLFormElement | null;

    return {
      platform: 'workday',
      fields,
      formElement: form,
      isApplicationPage: fields.length >= 1, // Workday pages can have just 1 field per step
      currentStep,
    } as DetectionResult & { currentStep?: string };
  }

  /**
   * Detect which step of the Workday application we're on
   */
  private detectCurrentStep(): string {
    // Check navigation bar for active step
    const navItems = document.querySelectorAll('[data-automation-id="navigationBar"] li, [class*="nav"] [class*="active"]');
    for (const item of navItems) {
      if (item.classList.contains('active') || item.getAttribute('aria-current') === 'step') {
        return (item.textContent || '').trim();
      }
    }

    // Check page title/heading
    const pageTitle = document.querySelector(
      '[data-automation-id="pageTitle"], [data-automation-id="stepTitle"], h2[data-automation-id]'
    );
    if (pageTitle) return (pageTitle.textContent || '').trim();

    // Infer from content
    const pageText = document.body.innerText.toLowerCase();
    if (pageText.includes('my information') || pageText.includes('personal information')) return 'Personal Info';
    if (pageText.includes('my experience') || pageText.includes('work experience')) return 'Experience';
    if (pageText.includes('application questions')) return 'Questions';
    if (pageText.includes('voluntary disclosures') || pageText.includes('self-identify')) return 'EEO';
    if (pageText.includes('review')) return 'Review';

    return 'unknown';
  }

  /**
   * Direct automation-id → field type mappings.
   * Returns [selector, fieldType, humanLabel] tuples.
   */
  private getDirectMappings(): [string, FieldType, string][] {
    return [
      // Personal info section
      ['[data-automation-id="legalNameSection_firstName"]', 'firstName', 'First Name'],
      ['[data-automation-id="legalNameSection_lastName"]', 'lastName', 'Last Name'],
      ['[data-automation-id="legalNameSection_middleName"]', 'firstName', 'Middle Name'],
      ['[data-automation-id="formField-firstName"]', 'firstName', 'First Name'],
      ['[data-automation-id="formField-lastName"]', 'lastName', 'Last Name'],

      // Contact
      ['[data-automation-id="email"]', 'email', 'Email'],
      ['[data-automation-id="formField-email"]', 'email', 'Email'],
      ['[data-automation-id="phone-number"]', 'phone', 'Phone Number'],
      ['[data-automation-id="formField-phone"]', 'phone', 'Phone Number'],
      ['[data-automation-id="phone-device-type"]', 'phone', 'Phone Type'],

      // Address
      ['[data-automation-id="addressSection_addressLine1"]', 'address', 'Street Address'],
      ['[data-automation-id="addressSection_city"]', 'city', 'City'],
      ['[data-automation-id="addressSection_countryRegion"]', 'state', 'State/Region'],
      ['[data-automation-id="addressSection_postalCode"]', 'zipCode', 'Postal Code'],
      ['[data-automation-id="addressSection_country"]', 'country', 'Country'],
      ['[data-automation-id="formField-addressLine1"]', 'address', 'Address Line 1'],
      ['[data-automation-id="formField-city"]', 'city', 'City'],
      ['[data-automation-id="formField-region"]', 'state', 'State'],
      ['[data-automation-id="formField-postalCode"]', 'zipCode', 'Postal Code'],
      ['[data-automation-id="formField-country"]', 'country', 'Country'],
      ['[data-automation-id="countryDropdown"]', 'country', 'Country'],

      // Links & URLs (these appear as custom questions)
      ['[data-automation-id="linkedinQuestion"]', 'linkedIn', 'LinkedIn'],
      ['[data-automation-id="githubQuestion"]', 'github', 'GitHub'],
      ['[data-automation-id="websiteQuestion"]', 'website', 'Website'],
      ['[data-automation-id="formField-linkedInProfile"]', 'linkedIn', 'LinkedIn Profile'],
      ['[data-automation-id="formField-websiteUrl"]', 'website', 'Website URL'],

      // Work experience
      ['[data-automation-id="formField-jobTitle"]', 'currentTitle', 'Job Title'],
      ['[data-automation-id="formField-company"]', 'currentCompany', 'Company'],

      // Education
      ['[data-automation-id="formField-school"]', 'school', 'School'],
      ['[data-automation-id="formField-degree"]', 'degree', 'Degree'],
      ['[data-automation-id="formField-fieldOfStudy"]', 'fieldOfStudy', 'Field of Study'],
      ['[data-automation-id="formField-gpa"]', 'gpa', 'GPA'],

      // EEO / Self-identification
      ['[data-automation-id="formField-gender"]', 'gender', 'Gender'],
      ['[data-automation-id="formField-ethnicity"]', 'ethnicity', 'Race/Ethnicity'],
      ['[data-automation-id="formField-veteranStatus"]', 'veteranStatus', 'Veteran Status'],
      ['[data-automation-id="formField-disabilityStatus"]', 'disabilityStatus', 'Disability Status'],

      // Sponsorship questions
      ['[data-automation-id="formField-sponsorship"]', 'requireSponsorship', 'Visa Sponsorship'],
      ['[data-automation-id="formField-workAuthorization"]', 'authorizedToWork', 'Work Authorization'],
    ];
  }

  /**
   * Infer field type from a data-automation-id string using pattern matching
   */
  private inferFieldTypeFromAutoId(autoId: string): FieldType {
    const lower = autoId.toLowerCase();

    // Name fields
    if (lower.includes('firstname') || lower.includes('first_name') || lower.includes('first-name')) return 'firstName';
    if (lower.includes('lastname') || lower.includes('last_name') || lower.includes('last-name')) return 'lastName';
    if (lower.includes('fullname') || lower.includes('full_name')) return 'fullName';

    // Contact
    if (lower.includes('email') && !lower.includes('notification')) return 'email';
    if (lower.includes('phone') && !lower.includes('type') && !lower.includes('device')) return 'phone';

    // Address
    if (lower.includes('addressline') || lower.includes('street')) return 'address';
    if (lower.includes('city') && !lower.includes('country')) return 'city';
    if (lower.includes('state') || lower.includes('region') || lower.includes('province')) return 'state';
    if (lower.includes('postal') || lower.includes('zip')) return 'zipCode';
    if (lower.includes('country') && !lower.includes('region')) return 'country';

    // Links
    if (lower.includes('linkedin')) return 'linkedIn';
    if (lower.includes('github')) return 'github';
    if (lower.includes('portfolio')) return 'portfolio';
    if (lower.includes('website') || lower.includes('url')) return 'website';

    // Work
    if (lower.includes('jobtitle') || lower.includes('job_title') || lower.includes('position')) return 'currentTitle';
    if (lower.includes('company') || lower.includes('employer') || lower.includes('organization')) return 'currentCompany';

    // Education
    if (lower.includes('school') || lower.includes('university') || lower.includes('institution')) return 'school';
    if (lower.includes('degree') && !lower.includes('field')) return 'degree';
    if (lower.includes('major') || lower.includes('fieldstudy') || lower.includes('field_of_study')) return 'fieldOfStudy';
    if (lower.includes('gpa')) return 'gpa';

    // EEO
    if (lower.includes('gender') || lower.includes('sex')) return 'gender';
    if (lower.includes('race') || lower.includes('ethnic')) return 'ethnicity';
    if (lower.includes('veteran')) return 'veteranStatus';
    if (lower.includes('disability') || lower.includes('handicap')) return 'disabilityStatus';
    if (lower.includes('sponsor')) return 'requireSponsorship';
    if (lower.includes('authorized') || lower.includes('authorization') || lower.includes('eligible')) return 'authorizedToWork';

    return 'unknown';
  }

  /**
   * Find the actual fillable element within a container
   */
  private findFillableChild(container: HTMLElement): HTMLElement | null {
    // If the container itself is fillable
    if (this.isFillable(container)) return container;

    // Look for fillable children
    const candidates = [
      'input:not([type="hidden"]):not([type="submit"]):not([type="button"])',
      'textarea',
      'select',
      '[role="combobox"]',
      '[role="spinbutton"]',
      '[contenteditable="true"]',
    ];

    for (const selector of candidates) {
      const el = container.querySelector(selector) as HTMLElement;
      if (el && this.isVisible(el)) return el;
    }

    // Workday sometimes uses buttons as dropdown triggers
    const button = container.querySelector('button[aria-haspopup]') as HTMLElement;
    if (button) return button;

    return null;
  }

  /**
   * Check if an element is directly fillable
   */
  private isFillable(el: HTMLElement): boolean {
    const tag = el.tagName;
    if (tag === 'SELECT' || tag === 'TEXTAREA') return true;
    if (tag === 'INPUT') {
      const type = (el as HTMLInputElement).type;
      return !['hidden', 'submit', 'button', 'image'].includes(type);
    }
    if (el.getAttribute('role') === 'combobox') return true;
    if (el.getAttribute('role') === 'spinbutton') return true;
    if (el.getAttribute('contenteditable') === 'true') return true;
    return false;
  }

  /**
   * Detect if an element is a Workday custom dropdown
   */
  private isWorkdayDropdown(el: HTMLElement): boolean {
    // Check the element itself
    if (el.getAttribute('role') === 'combobox') return true;
    if (el.getAttribute('aria-haspopup') === 'listbox') return true;
    if (el.getAttribute('aria-expanded') !== null) return true;

    // Check parent container
    const parent = el.closest('[data-automation-id]');
    if (parent) {
      const autoId = (parent.getAttribute('data-automation-id') || '').toLowerCase();
      if (autoId.includes('select') || autoId.includes('dropdown') || autoId.includes('combobox')) {
        return true;
      }
    }

    // Check for Workday's specific dropdown class patterns
    const classes = (el.className || '').toLowerCase();
    if (classes.includes('select') || classes.includes('dropdown') || classes.includes('combobox')) {
      return true;
    }

    return false;
  }

  /**
   * Check if an element is visible on screen
   */
  private isVisible(el: HTMLElement): boolean {
    if (!el.offsetParent && el.style.position !== 'fixed') return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' &&
           style.visibility !== 'hidden' &&
           style.opacity !== '0' &&
           el.offsetWidth > 0;
  }

  /**
   * Format automation ID into a human-readable label
   */
  private formatAutoId(autoId: string): string {
    return autoId
      .replace(/([A-Z])/g, ' $1')
      .replace(/[_-]/g, ' ')
      .replace(/section/gi, '')
      .replace(/formField/gi, '')
      .trim()
      .replace(/^\w/, (c) => c.toUpperCase());
  }
}
