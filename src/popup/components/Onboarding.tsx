import { useState } from 'react';
import { UserProfile } from '../../types/profile';
import { saveProfile } from '../../storage';

interface OnboardingProps {
  profile: UserProfile;
  onComplete: () => void;
}

export function Onboarding({ profile, onComplete }: OnboardingProps) {
  const [step, setStep] = useState(0);
  const [data, setData] = useState(profile);

  const steps = [
    { title: 'Welcome', subtitle: "Let's set up your profile" },
    { title: 'Basic Info', subtitle: 'The essentials for applications' },
    { title: 'Links', subtitle: 'Your professional presence' },
    { title: 'Work Auth', subtitle: 'Authorization & demographics' },
    { title: 'Resume', subtitle: 'Upload your resume' },
  ];

  async function handleFinish() {
    await saveProfile({
      ...data,
      onboardingComplete: true,
    });
    onComplete();
  }

  function handleResumeUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const newDoc = {
        id: crypto.randomUUID(),
        name: file.name.replace(/\.[^.]+$/, ''),
        type: 'resume' as const,
        fileName: file.name,
        dataUrl: reader.result as string,
        isDefault: true,
        uploadedAt: Date.now(),
      };
      setData({
        ...data,
        resumeFileName: file.name,
        resumeDataUrl: reader.result as string,
        documents: [...(data.documents || []), newDoc],
      });
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="flex flex-col h-[560px]">
      {/* Progress bar */}
      <div className="px-5 pt-5 pb-3">
        <div className="flex gap-1.5">
          {steps.map((_, i) => (
            <div
              key={i}
              className={`h-1 flex-1 rounded-full transition-all duration-300 ${
                i <= step ? 'bg-brand-600' : 'bg-surface-200'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Header */}
      <div className="px-5 pb-4">
        <h2 className="text-lg font-semibold text-surface-900">{steps[step].title}</h2>
        <p className="text-sm text-surface-500 mt-0.5">{steps[step].subtitle}</p>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-5 pb-4">
        {step === 0 && <StepWelcome />}
        {step === 1 && <StepBasicInfo data={data} setData={setData} />}
        {step === 2 && <StepLinks data={data} setData={setData} />}
        {step === 3 && <StepWorkAuth data={data} setData={setData} />}
        {step === 4 && <StepResume data={data} onUpload={handleResumeUpload} />}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between px-5 py-4 border-t border-surface-100">
        <button
          onClick={() => setStep(Math.max(0, step - 1))}
          className={`btn-secondary text-sm ${step === 0 ? 'invisible' : ''}`}
        >
          Back
        </button>
        {step < steps.length - 1 ? (
          <button onClick={() => setStep(step + 1)} className="btn-primary text-sm">
            Continue
          </button>
        ) : (
          <button onClick={handleFinish} className="btn-primary text-sm">
            Start Applying
          </button>
        )}
      </div>
    </div>
  );
}

function StepWelcome() {
  return (
    <div className="flex flex-col items-center justify-center text-center pt-8 gap-6">
      <div className="w-16 h-16 bg-brand-50 rounded-2xl flex items-center justify-center">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-brand-600">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      </div>
      <div>
        <h3 className="text-base font-semibold text-surface-900 mb-2">Fill applications in one click</h3>
        <p className="text-sm text-surface-500 leading-relaxed max-w-[280px]">
          Save your info once, then auto-fill job applications on Greenhouse, Lever, Workday, and more. No AI costs, no subscriptions.
        </p>
      </div>
      <div className="grid grid-cols-3 gap-3 w-full mt-2">
        <FeatureCard icon="⚡" label="Instant fill" />
        <FeatureCard icon="🔒" label="100% local" />
        <FeatureCard icon="🆓" label="Always free" />
      </div>
    </div>
  );
}

function FeatureCard({ icon, label }: { icon: string; label: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5 p-3 bg-surface-50 rounded-xl">
      <span className="text-lg">{icon}</span>
      <span className="text-xs font-medium text-surface-600">{label}</span>
    </div>
  );
}

function StepBasicInfo({ data, setData }: { data: UserProfile; setData: (d: UserProfile) => void }) {
  function update(field: keyof typeof data.personal, value: string) {
    setData({ ...data, personal: { ...data.personal, [field]: value } });
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="First name" value={data.personal.firstName} onChange={(v) => update('firstName', v)} placeholder="Jane" />
        <Field label="Last name" value={data.personal.lastName} onChange={(v) => update('lastName', v)} placeholder="Smith" />
      </div>
      <Field label="Email" value={data.personal.email} onChange={(v) => update('email', v)} placeholder="jane@email.com" type="email" />
      <Field label="Phone" value={data.personal.phone} onChange={(v) => update('phone', v)} placeholder="(555) 123-4567" type="tel" />
      <div className="grid grid-cols-2 gap-3">
        <Field label="City" value={data.personal.city} onChange={(v) => update('city', v)} placeholder="San Francisco" />
        <Field label="State" value={data.personal.state} onChange={(v) => update('state', v)} placeholder="CA" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Zip code" value={data.personal.zipCode} onChange={(v) => update('zipCode', v)} placeholder="94105" />
        <Field label="Country" value={data.personal.country} onChange={(v) => update('country', v)} placeholder="United States" />
      </div>
    </div>
  );
}

function StepLinks({ data, setData }: { data: UserProfile; setData: (d: UserProfile) => void }) {
  function update(field: keyof typeof data.personal, value: string) {
    setData({ ...data, personal: { ...data.personal, [field]: value } });
  }

  return (
    <div className="space-y-3">
      <Field label="LinkedIn" value={data.personal.linkedIn} onChange={(v) => update('linkedIn', v)} placeholder="https://linkedin.com/in/janesmith" />
      <Field label="GitHub" value={data.personal.github} onChange={(v) => update('github', v)} placeholder="https://github.com/janesmith" />
      <Field label="Portfolio" value={data.personal.portfolio} onChange={(v) => update('portfolio', v)} placeholder="https://janesmith.com" />
      <Field label="Website" value={data.personal.website} onChange={(v) => update('website', v)} placeholder="https://blog.janesmith.com" />
      <p className="text-xs text-surface-400 mt-4">
        These links get auto-filled into application forms that ask for them. Leave blank any you don't have.
      </p>
    </div>
  );
}

function StepWorkAuth({ data, setData }: { data: UserProfile; setData: (d: UserProfile) => void }) {
  function updateEEO(field: keyof typeof data.eeo, value: string | boolean) {
    setData({ ...data, eeo: { ...data.eeo, [field]: value } });
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <SelectField
          label="Gender (optional)"
          value={data.eeo.gender}
          onChange={(v) => updateEEO('gender', v)}
          options={['', 'Male', 'Female', 'Non-binary', 'Prefer not to say']}
        />
        <SelectField
          label="Pronouns (optional)"
          value={data.eeo.pronouns}
          onChange={(v) => updateEEO('pronouns', v)}
          options={['', 'He/Him', 'She/Her', 'They/Them', 'Prefer not to say']}
        />
        <SelectField
          label="Ethnicity (optional)"
          value={data.eeo.ethnicity}
          onChange={(v) => updateEEO('ethnicity', v)}
          options={['', 'Hispanic or Latino', 'White', 'Black or African American', 'Asian', 'American Indian or Alaska Native', 'Native Hawaiian or Pacific Islander', 'Two or more races', 'Prefer not to say']}
        />
        <SelectField
          label="Veteran status (optional)"
          value={data.eeo.veteranStatus}
          onChange={(v) => updateEEO('veteranStatus', v)}
          options={['', 'I am not a veteran', 'I am a veteran', 'Prefer not to say']}
        />
        <SelectField
          label="Disability status (optional)"
          value={data.eeo.disabilityStatus}
          onChange={(v) => updateEEO('disabilityStatus', v)}
          options={['', 'I do not have a disability', 'I have a disability', 'Prefer not to say']}
        />
      </div>

      <div className="border-t border-surface-100 pt-4 space-y-3">
        <Toggle
          label="Authorized to work in the US"
          checked={data.eeo.authorizedToWork}
          onChange={(v) => updateEEO('authorizedToWork', v)}
        />
        <Toggle
          label="Require visa sponsorship"
          checked={data.eeo.requireSponsorship}
          onChange={(v) => updateEEO('requireSponsorship', v)}
        />
      </div>
    </div>
  );
}

function StepResume({ data, onUpload }: { data: UserProfile; onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void }) {
  return (
    <div className="space-y-4">
      <div className="border-2 border-dashed border-surface-200 rounded-2xl p-8 text-center hover:border-brand-300 transition-colors">
        <input
          type="file"
          accept=".pdf,.doc,.docx"
          onChange={onUpload}
          className="hidden"
          id="resume-upload"
        />
        <label htmlFor="resume-upload" className="cursor-pointer">
          <div className="w-12 h-12 bg-surface-100 rounded-xl flex items-center justify-center mx-auto mb-3">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-surface-500">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
          </div>
          <p className="text-sm font-medium text-surface-700">
            {data.resumeFileName || 'Upload your resume'}
          </p>
          <p className="text-xs text-surface-400 mt-1">PDF, DOC, or DOCX</p>
        </label>
      </div>

      {data.resumeFileName && (
        <div className="flex items-center gap-3 p-3 bg-green-50 rounded-xl">
          <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-green-600">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-green-800 truncate">{data.resumeFileName}</p>
            <p className="text-xs text-green-600">Ready to attach to applications</p>
          </div>
        </div>
      )}

      <p className="text-xs text-surface-400">
        Your resume is stored locally on your device. It's never uploaded to any server.
      </p>
    </div>
  );
}

// Shared UI components

function Field({ label, value, onChange, placeholder, type = 'text' }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-surface-600 mb-1.5">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="input-field text-sm"
      />
    </div>
  );
}

function SelectField({ label, value, onChange, options }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-surface-600 mb-1.5">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="input-field text-sm appearance-none bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTIiIGhlaWdodD0iOCIgdmlld0JveD0iMCAwIDEyIDgiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHBhdGggZD0iTTEgMS41TDYgNi41TDExIDEuNSIgc3Ryb2tlPSIjOTRhM2I4IiBzdHJva2Utd2lkdGg9IjEuNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+PC9zdmc+')] bg-no-repeat bg-[right_12px_center]"
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>{opt || 'Select...'}</option>
        ))}
      </select>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between cursor-pointer group">
      <span className="text-sm text-surface-700">{label}</span>
      <div className="relative">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="sr-only"
        />
        <div className={`w-10 h-6 rounded-full transition-colors ${checked ? 'bg-brand-600' : 'bg-surface-200'}`} />
        <div className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${checked ? 'translate-x-4' : ''}`} />
      </div>
    </label>
  );
}
