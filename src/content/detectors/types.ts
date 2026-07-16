/**
 * Represents a detected form field on the page
 */
export interface DetectedField {
  /** The DOM element (input, select, textarea) */
  element: HTMLElement;
  /** What type of profile data this field expects */
  fieldType: FieldType;
  /** Confidence score (0-1) for the field detection */
  confidence: number;
  /** The platform that detected this field */
  platform: Platform;
  /** Human-readable label for the field */
  label: string;
}

export type Platform =
  | 'greenhouse'
  | 'lever'
  | 'workday'
  | 'ashby'
  | 'icims'
  | 'smartrecruiters'
  | 'bamboohr'
  | 'generic';

export type FieldType =
  // Personal
  | 'firstName'
  | 'lastName'
  | 'fullName'
  | 'email'
  | 'phone'
  | 'location'
  | 'city'
  | 'state'
  | 'zipCode'
  | 'country'
  | 'address'
  // Links
  | 'linkedIn'
  | 'github'
  | 'portfolio'
  | 'website'
  // Work
  | 'currentCompany'
  | 'currentTitle'
  // Education
  | 'school'
  | 'degree'
  | 'fieldOfStudy'
  | 'gpa'
  // EEO
  | 'gender'
  | 'pronouns'
  | 'ethnicity'
  | 'veteranStatus'
  | 'disabilityStatus'
  | 'authorizedToWork'
  | 'requireSponsorship'
  // Files
  | 'resume'
  | 'coverLetter'
  // Other
  | 'salary'
  | 'startDate'
  | 'howDidYouHear'
  | 'yearsExperience'
  | 'unknown';

export interface DetectionResult {
  platform: Platform;
  fields: DetectedField[];
  formElement: HTMLFormElement | null;
  isApplicationPage: boolean;
}

/**
 * Interface for platform-specific detectors
 */
export interface PlatformDetector {
  platform: Platform;
  /** Check if this detector should handle the current page */
  canDetect(): boolean;
  /** Detect and return all fillable fields */
  detect(): DetectionResult;
}
