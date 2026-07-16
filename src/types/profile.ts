export interface PersonalInfo {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  location: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  linkedIn: string;
  github: string;
  portfolio: string;
  website: string;
}

export interface WorkExperience {
  id: string;
  company: string;
  title: string;
  location: string;
  startDate: string;
  endDate: string;
  current: boolean;
  description: string;
}

export interface Education {
  id: string;
  school: string;
  degree: string;
  field: string;
  startDate: string;
  endDate: string;
  gpa: string;
}

export interface EEOData {
  gender: string;
  pronouns: string;
  ethnicity: string;
  veteranStatus: string;
  disabilityStatus: string;
  authorizedToWork: boolean;
  requireSponsorship: boolean;
}

export interface CustomAnswer {
  id: string;
  question: string;
  answer: string;
}

export interface Document {
  id: string;
  name: string;
  type: 'resume' | 'cover_letter';
  fileName: string;
  dataUrl: string;
  isDefault: boolean;
  uploadedAt: number;
}

export interface UserProfile {
  personal: PersonalInfo;
  workExperience: WorkExperience[];
  education: Education[];
  skills: string[];
  eeo: EEOData;
  customAnswers: CustomAnswer[];
  documents: Document[];
  /** @deprecated Use documents array instead */
  resumeFileName: string;
  /** @deprecated Use documents array instead */
  resumeDataUrl: string;
  coverLetterTemplate: string;
  onboardingComplete: boolean;
  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_PROFILE: UserProfile = {
  personal: {
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    location: '',
    city: '',
    state: '',
    zipCode: '',
    country: 'United States',
    linkedIn: '',
    github: '',
    portfolio: '',
    website: '',
  },
  workExperience: [],
  education: [],
  skills: [],
  eeo: {
    gender: '',
    pronouns: '',
    ethnicity: '',
    veteranStatus: '',
    disabilityStatus: '',
    authorizedToWork: true,
    requireSponsorship: false,
  },
  customAnswers: [],
  documents: [],
  resumeFileName: '',
  resumeDataUrl: '',
  coverLetterTemplate: '',
  onboardingComplete: false,
  createdAt: Date.now(),
  updatedAt: Date.now(),
};
