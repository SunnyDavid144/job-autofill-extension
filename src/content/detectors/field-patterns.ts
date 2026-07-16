import { FieldType } from './types';

/**
 * Pattern matchers for identifying field types from labels, names, IDs, and placeholders.
 * Each pattern is a regex tested against the combined text of the field's label, name, id, and placeholder.
 */
export const FIELD_PATTERNS: { type: FieldType; patterns: RegExp[] }[] = [
  // Personal info
  {
    type: 'firstName',
    patterns: [
      /first[\s_-]?name/i,
      /given[\s_-]?name/i,
      /fname/i,
      /^first$/i,
    ],
  },
  {
    type: 'lastName',
    patterns: [
      /last[\s_-]?name/i,
      /sur[\s_-]?name/i,
      /family[\s_-]?name/i,
      /lname/i,
      /^last$/i,
    ],
  },
  {
    type: 'fullName',
    patterns: [
      /full[\s_-]?name/i,
      /^name$/i,
      /your[\s_-]?name/i,
      /candidate[\s_-]?name/i,
    ],
  },
  {
    type: 'email',
    patterns: [
      /e[\s_-]?mail/i,
      /email[\s_-]?address/i,
      /^email$/i,
    ],
  },
  {
    type: 'phone',
    patterns: [
      /phone/i,
      /telephone/i,
      /mobile/i,
      /cell/i,
      /contact[\s_-]?number/i,
    ],
  },
  {
    type: 'location',
    patterns: [
      /^location$/i,
      /current[\s_-]?location/i,
      /where[\s_-]?are[\s_-]?you[\s_-]?located/i,
    ],
  },
  {
    type: 'city',
    patterns: [/^city$/i, /city[\s_-]?name/i],
  },
  {
    type: 'state',
    patterns: [/^state$/i, /province/i, /state[\s_-]?province/i, /region/i],
  },
  {
    type: 'zipCode',
    patterns: [/zip/i, /postal/i, /post[\s_-]?code/i],
  },
  {
    type: 'country',
    patterns: [/^country$/i, /country[\s_-]?name/i],
  },
  {
    type: 'address',
    patterns: [/street[\s_-]?address/i, /^address$/i, /mailing[\s_-]?address/i],
  },

  // Links
  {
    type: 'linkedIn',
    patterns: [/linkedin/i, /linked[\s_-]?in/i],
  },
  {
    type: 'github',
    patterns: [/github/i, /git[\s_-]?hub/i],
  },
  {
    type: 'portfolio',
    patterns: [/portfolio/i, /personal[\s_-]?site/i, /work[\s_-]?samples/i],
  },
  {
    type: 'website',
    patterns: [/website/i, /web[\s_-]?site/i, /url/i, /personal[\s_-]?url/i, /blog/i],
  },

  // Work
  {
    type: 'currentCompany',
    patterns: [/current[\s_-]?company/i, /company[\s_-]?name/i, /employer/i, /organization/i],
  },
  {
    type: 'currentTitle',
    patterns: [/current[\s_-]?title/i, /job[\s_-]?title/i, /position/i, /role/i],
  },

  // Education
  {
    type: 'school',
    patterns: [/school/i, /university/i, /college/i, /institution/i, /alma[\s_-]?mater/i],
  },
  {
    type: 'degree',
    patterns: [/degree/i, /qualification/i, /^degree[\s_-]?type$/i],
  },
  {
    type: 'fieldOfStudy',
    patterns: [/field[\s_-]?of[\s_-]?study/i, /major/i, /discipline/i, /concentration/i],
  },
  {
    type: 'gpa',
    patterns: [/gpa/i, /grade[\s_-]?point/i, /cumulative/i],
  },

  // EEO
  {
    type: 'gender',
    patterns: [/gender/i, /sex$/i],
  },
  {
    type: 'pronouns',
    patterns: [/pronoun/i, /pronouns/i, /what[\s_-]?pronouns/i, /preferred[\s_-]?pronouns/i],
  },
  {
    type: 'ethnicity',
    patterns: [/race/i, /ethnicity/i, /ethnic/i],
  },
  {
    type: 'veteranStatus',
    patterns: [/veteran/i, /military/i, /armed[\s_-]?forces/i],
  },
  {
    type: 'disabilityStatus',
    patterns: [/disability/i, /disabled/i, /handicap/i],
  },
  {
    type: 'authorizedToWork',
    patterns: [/authorized[\s_-]?to[\s_-]?work/i, /work[\s_-]?authorization/i, /legally[\s_-]?authorized/i, /eligible[\s_-]?to[\s_-]?work/i],
  },
  {
    type: 'requireSponsorship',
    patterns: [/sponsorship/i, /visa[\s_-]?sponsor/i, /require[\s_-]?sponsor/i, /immigration[\s_-]?sponsor/i],
  },

  // Files
  {
    type: 'resume',
    patterns: [/resume/i, /cv$/i, /curriculum[\s_-]?vitae/i],
  },
  {
    type: 'coverLetter',
    patterns: [/cover[\s_-]?letter/i],
  },

  // Other common fields
  {
    type: 'salary',
    patterns: [/salary/i, /compensation/i, /pay[\s_-]?expectation/i, /desired[\s_-]?pay/i],
  },
  {
    type: 'startDate',
    patterns: [/start[\s_-]?date/i, /available[\s_-]?date/i, /earliest[\s_-]?start/i, /when[\s_-]?can[\s_-]?you[\s_-]?start/i],
  },
  {
    type: 'howDidYouHear',
    patterns: [/how[\s_-]?did[\s_-]?you[\s_-]?hear/i, /referred[\s_-]?by/i, /source/i, /where[\s_-]?did[\s_-]?you[\s_-]?find/i],
  },
  {
    type: 'yearsExperience',
    patterns: [/years[\s_-]?of[\s_-]?experience/i, /experience[\s_-]?years/i, /how[\s_-]?many[\s_-]?years/i],
  },
];

/**
 * Identify field type from its textual context
 */
export function identifyFieldType(text: string): { type: FieldType; confidence: number } {
  const normalizedText = text.toLowerCase().trim();

  for (const { type, patterns } of FIELD_PATTERNS) {
    for (const pattern of patterns) {
      if (pattern.test(normalizedText)) {
        return { type, confidence: 0.9 };
      }
    }
  }

  return { type: 'unknown', confidence: 0 };
}

/**
 * Get all textual context for a form field element
 */
export function getFieldContext(element: HTMLElement): string {
  const parts: string[] = [];

  // Element's own attributes
  const input = element as HTMLInputElement;
  if (input.name) parts.push(input.name);
  if (input.id) parts.push(input.id);
  if (input.placeholder) parts.push(input.placeholder);
  if (input.getAttribute('aria-label')) parts.push(input.getAttribute('aria-label')!);

  // Associated label
  if (input.id) {
    const label = document.querySelector(`label[for="${input.id}"]`);
    if (label) parts.push(label.textContent || '');
  }

  // Parent label
  const parentLabel = element.closest('label');
  if (parentLabel) parts.push(parentLabel.textContent || '');

  // Nearby label (previous sibling or parent's text)
  const parent = element.parentElement;
  if (parent) {
    const prevSibling = element.previousElementSibling;
    if (prevSibling && (prevSibling.tagName === 'LABEL' || prevSibling.tagName === 'SPAN' || prevSibling.tagName === 'P')) {
      parts.push(prevSibling.textContent || '');
    }
    // Check for label within same container
    const containerLabel = parent.querySelector('label, .label, [class*="label"]');
    if (containerLabel && containerLabel !== element) {
      parts.push(containerLabel.textContent || '');
    }
  }

  // data-qa, data-test attributes (common in ATS systems)
  const dataAttrs = ['data-qa', 'data-test', 'data-testid', 'data-field', 'data-automation'];
  dataAttrs.forEach((attr) => {
    const val = element.getAttribute(attr);
    if (val) parts.push(val);
  });

  return parts.join(' ');
}
