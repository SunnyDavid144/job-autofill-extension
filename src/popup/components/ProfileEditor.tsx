import { useState } from 'react';
import { UserProfile, WorkExperience, Education } from '../../types/profile';
import { saveProfile } from '../../storage';

interface ProfileEditorProps {
  profile: UserProfile;
  onUpdate: () => void;
}

type Tab = 'personal' | 'experience' | 'education' | 'eeo' | 'extras';

export function ProfileEditor({ profile, onUpdate }: ProfileEditorProps) {
  const [tab, setTab] = useState<Tab>('personal');
  const [data, setData] = useState(profile);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleSave() {
    setSaving(true);
    await saveProfile(data);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    onUpdate();
  }

  return (
    <div className="flex flex-col h-full">
      {/* Tabs */}
      <div className="flex gap-1 px-5 pt-4 pb-3">
        <TabButton label="Personal" active={tab === 'personal'} onClick={() => setTab('personal')} />
        <TabButton label="Experience" active={tab === 'experience'} onClick={() => setTab('experience')} />
        <TabButton label="Education" active={tab === 'education'} onClick={() => setTab('education')} />
        <TabButton label="EEO" active={tab === 'eeo'} onClick={() => setTab('eeo')} />
        <TabButton label="Extras" active={tab === 'extras'} onClick={() => setTab('extras')} />
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto px-5 pb-4">
        {tab === 'personal' && <PersonalTab data={data} setData={setData} />}
        {tab === 'experience' && <ExperienceTab data={data} setData={setData} />}
        {tab === 'education' && <EducationTab data={data} setData={setData} />}
        {tab === 'eeo' && <EEOTab data={data} setData={setData} />}
        {tab === 'extras' && <ExtrasTab data={data} setData={setData} />}
      </div>

      {/* Save Button */}
      <div className="px-5 py-3 border-t border-surface-100">
        <button onClick={handleSave} disabled={saving} className="btn-primary w-full text-sm">
          {saved ? (
            <span className="flex items-center gap-2">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              Saved
            </span>
          ) : saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
}

function TabButton({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all
        ${active ? 'bg-brand-600 text-white' : 'text-surface-500 hover:text-surface-700 hover:bg-surface-100'}`}
    >
      {label}
    </button>
  );
}

function PersonalTab({ data, setData }: { data: UserProfile; setData: (d: UserProfile) => void }) {
  function update(field: keyof typeof data.personal, value: string) {
    setData({ ...data, personal: { ...data.personal, [field]: value } });
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="First name" value={data.personal.firstName} onChange={(v) => update('firstName', v)} />
        <Field label="Last name" value={data.personal.lastName} onChange={(v) => update('lastName', v)} />
      </div>
      <Field label="Email" value={data.personal.email} onChange={(v) => update('email', v)} type="email" />
      <Field label="Phone" value={data.personal.phone} onChange={(v) => update('phone', v)} type="tel" />
      <div className="grid grid-cols-2 gap-3">
        <Field label="City" value={data.personal.city} onChange={(v) => update('city', v)} />
        <Field label="State" value={data.personal.state} onChange={(v) => update('state', v)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Zip code" value={data.personal.zipCode} onChange={(v) => update('zipCode', v)} />
        <Field label="Country" value={data.personal.country} onChange={(v) => update('country', v)} />
      </div>
      <Field label="LinkedIn" value={data.personal.linkedIn} onChange={(v) => update('linkedIn', v)} />
      <Field label="GitHub" value={data.personal.github} onChange={(v) => update('github', v)} />
      <Field label="Portfolio" value={data.personal.portfolio} onChange={(v) => update('portfolio', v)} />
      <Field label="Website" value={data.personal.website} onChange={(v) => update('website', v)} />
    </div>
  );
}

function ExperienceTab({ data, setData }: { data: UserProfile; setData: (d: UserProfile) => void }) {
  function addExperience() {
    const newExp: WorkExperience = {
      id: crypto.randomUUID(),
      company: '',
      title: '',
      location: '',
      startDate: '',
      endDate: '',
      current: false,
      description: '',
    };
    setData({ ...data, workExperience: [...data.workExperience, newExp] });
  }

  function updateExperience(id: string, updates: Partial<WorkExperience>) {
    setData({
      ...data,
      workExperience: data.workExperience.map((exp) =>
        exp.id === id ? { ...exp, ...updates } : exp
      ),
    });
  }

  function removeExperience(id: string) {
    setData({
      ...data,
      workExperience: data.workExperience.filter((exp) => exp.id !== id),
    });
  }

  return (
    <div className="space-y-4">
      {data.workExperience.map((exp) => (
        <div key={exp.id} className="card space-y-3 relative group">
          <button
            onClick={() => removeExperience(exp.id)}
            className="absolute top-3 right-3 w-6 h-6 flex items-center justify-center rounded-lg text-surface-400 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all"
            aria-label="Remove experience"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
          <Field label="Job title" value={exp.title} onChange={(v) => updateExperience(exp.id, { title: v })} />
          <Field label="Company" value={exp.company} onChange={(v) => updateExperience(exp.id, { company: v })} />
          <Field label="Location" value={exp.location} onChange={(v) => updateExperience(exp.id, { location: v })} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date" value={exp.startDate} onChange={(v) => updateExperience(exp.id, { startDate: v })} placeholder="Jan 2023" />
            <Field label="End date" value={exp.current ? 'Present' : exp.endDate} onChange={(v) => updateExperience(exp.id, { endDate: v, current: v === 'Present' })} placeholder="Present" />
          </div>
          <TextArea label="Description" value={exp.description} onChange={(v) => updateExperience(exp.id, { description: v })} rows={3} />
        </div>
      ))}
      <button onClick={addExperience} className="btn-secondary w-full text-sm">
        + Add Experience
      </button>
    </div>
  );
}

function EducationTab({ data, setData }: { data: UserProfile; setData: (d: UserProfile) => void }) {
  function addEducation() {
    const newEdu: Education = {
      id: crypto.randomUUID(),
      school: '',
      degree: '',
      field: '',
      startDate: '',
      endDate: '',
      gpa: '',
    };
    setData({ ...data, education: [...data.education, newEdu] });
  }

  function updateEducation(id: string, updates: Partial<Education>) {
    setData({
      ...data,
      education: data.education.map((edu) =>
        edu.id === id ? { ...edu, ...updates } : edu
      ),
    });
  }

  function removeEducation(id: string) {
    setData({
      ...data,
      education: data.education.filter((edu) => edu.id !== id),
    });
  }

  return (
    <div className="space-y-4">
      {data.education.map((edu) => (
        <div key={edu.id} className="card space-y-3 relative group">
          <button
            onClick={() => removeEducation(edu.id)}
            className="absolute top-3 right-3 w-6 h-6 flex items-center justify-center rounded-lg text-surface-400 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all"
            aria-label="Remove education"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
          <Field label="School" value={edu.school} onChange={(v) => updateEducation(edu.id, { school: v })} />
          <Field label="Degree" value={edu.degree} onChange={(v) => updateEducation(edu.id, { degree: v })} placeholder="Bachelor of Science" />
          <Field label="Field of study" value={edu.field} onChange={(v) => updateEducation(edu.id, { field: v })} />
          <div className="grid grid-cols-3 gap-3">
            <Field label="Start" value={edu.startDate} onChange={(v) => updateEducation(edu.id, { startDate: v })} placeholder="2019" />
            <Field label="End" value={edu.endDate} onChange={(v) => updateEducation(edu.id, { endDate: v })} placeholder="2023" />
            <Field label="GPA" value={edu.gpa} onChange={(v) => updateEducation(edu.id, { gpa: v })} placeholder="3.8" />
          </div>
        </div>
      ))}
      <button onClick={addEducation} className="btn-secondary w-full text-sm">
        + Add Education
      </button>
    </div>
  );
}

function EEOTab({ data, setData }: { data: UserProfile; setData: (d: UserProfile) => void }) {
  function updateEEO(field: keyof typeof data.eeo, value: string | boolean) {
    setData({ ...data, eeo: { ...data.eeo, [field]: value } });
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-surface-400">
        These are used to auto-fill EEO and work authorization questions on applications. Leave blank to skip.
      </p>

      <SelectField
        label="Gender"
        value={data.eeo.gender}
        onChange={(v) => updateEEO('gender', v)}
        options={['', 'Male', 'Female', 'Non-binary', 'Prefer not to say', 'Decline to self-identify']}
      />
      <SelectField
        label="Pronouns"
        value={data.eeo.pronouns}
        onChange={(v) => updateEEO('pronouns', v)}
        options={['', 'He/Him', 'She/Her', 'They/Them', 'Prefer not to say', 'Not represented here']}
      />
      <SelectField
        label="Ethnicity / Race"
        value={data.eeo.ethnicity}
        onChange={(v) => updateEEO('ethnicity', v)}
        options={['', 'Hispanic or Latino', 'White', 'Black or African American', 'Asian', 'American Indian or Alaska Native', 'Native Hawaiian or Other Pacific Islander', 'Two or More Races', 'Prefer not to say', 'Decline to self-identify']}
      />
      <SelectField
        label="Veteran Status"
        value={data.eeo.veteranStatus}
        onChange={(v) => updateEEO('veteranStatus', v)}
        options={['', 'I am not a protected veteran', 'I identify as one or more of the classifications of protected veteran', 'I am a veteran', 'Prefer not to say', 'I decline to self-identify for protected veteran status']}
      />
      <SelectField
        label="Disability Status"
        value={data.eeo.disabilityStatus}
        onChange={(v) => updateEEO('disabilityStatus', v)}
        options={['', 'I do not have a disability', 'I have a disability', 'Prefer not to say', 'I do not wish to answer']}
      />

      <div className="border-t border-surface-100 pt-4 space-y-3">
        <h4 className="text-xs font-semibold text-surface-700">Work Authorization</h4>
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

function SelectField({ label, value, onChange, options }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-surface-600 mb-1">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="input-field text-sm"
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
    <label className="flex items-center justify-between cursor-pointer">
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

function ExtrasTab({ data, setData }: { data: UserProfile; setData: (d: UserProfile) => void }) {
  const [skillInput, setSkillInput] = useState('');

  function addSkill() {
    if (skillInput.trim() && !data.skills.includes(skillInput.trim())) {
      setData({ ...data, skills: [...data.skills, skillInput.trim()] });
      setSkillInput('');
    }
  }

  function removeSkill(skill: string) {
    setData({ ...data, skills: data.skills.filter((s) => s !== skill) });
  }

  function addCustomAnswer() {
    setData({
      ...data,
      customAnswers: [
        ...data.customAnswers,
        { id: crypto.randomUUID(), question: '', answer: '' },
      ],
    });
  }

  function updateCustomAnswer(id: string, field: 'question' | 'answer', value: string) {
    setData({
      ...data,
      customAnswers: data.customAnswers.map((a) =>
        a.id === id ? { ...a, [field]: value } : a
      ),
    });
  }

  function removeCustomAnswer(id: string) {
    setData({
      ...data,
      customAnswers: data.customAnswers.filter((a) => a.id !== id),
    });
  }

  return (
    <div className="space-y-5">
      {/* Skills */}
      <div>
        <h4 className="text-xs font-semibold text-surface-700 mb-2">Skills</h4>
        <div className="flex gap-2 mb-2">
          <input
            type="text"
            value={skillInput}
            onChange={(e) => setSkillInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addSkill()}
            placeholder="Add a skill..."
            className="input-field text-sm flex-1"
          />
          <button onClick={addSkill} className="btn-secondary text-sm px-3">Add</button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {data.skills.map((skill) => (
            <span key={skill} className="inline-flex items-center gap-1 px-2.5 py-1 bg-surface-100 text-surface-700 text-xs font-medium rounded-lg">
              {skill}
              <button onClick={() => removeSkill(skill)} className="text-surface-400 hover:text-red-500" aria-label={`Remove ${skill}`}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* Custom Q&A */}
      <div>
        <h4 className="text-xs font-semibold text-surface-700 mb-2">Custom Answers</h4>
        <p className="text-xs text-surface-400 mb-3">
          Save answers to common questions (e.g., "Why do you want to work here?")
        </p>
        <div className="space-y-3">
          {data.customAnswers.map((qa) => (
            <div key={qa.id} className="card space-y-2 relative group">
              <button
                onClick={() => removeCustomAnswer(qa.id)}
                className="absolute top-2 right-2 w-6 h-6 flex items-center justify-center rounded-lg text-surface-400 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all"
                aria-label="Remove answer"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
              <Field label="Question keyword" value={qa.question} onChange={(v) => updateCustomAnswer(qa.id, 'question', v)} placeholder="salary expectations" />
              <TextArea label="Answer" value={qa.answer} onChange={(v) => updateCustomAnswer(qa.id, 'answer', v)} rows={2} />
            </div>
          ))}
        </div>
        <button onClick={addCustomAnswer} className="btn-secondary w-full text-sm mt-3">
          + Add Custom Answer
        </button>
      </div>
    </div>
  );
}

// Shared field components
function Field({ label, value, onChange, placeholder, type = 'text' }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-surface-600 mb-1">{label}</label>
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

function TextArea({ label, value, onChange, rows = 3 }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-surface-600 mb-1">{label}</label>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        className="input-field text-sm resize-none"
      />
    </div>
  );
}
