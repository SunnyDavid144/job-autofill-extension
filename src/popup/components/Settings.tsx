import { useState } from 'react';
import { UserProfile } from '../../types/profile';
import { saveProfile, clearAllData, exportProfile, importProfile } from '../../storage';

interface SettingsProps {
  profile: UserProfile;
  onUpdate: () => void;
}

export function Settings({ profile, onUpdate }: SettingsProps) {
  const [showConfirmClear, setShowConfirmClear] = useState(false);

  async function handleExport() {
    const json = await exportProfile();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'autoapply-profile.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImport() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const text = await file.text();
      await importProfile(text);
      onUpdate();
    };
    input.click();
  }

  async function handleClearData() {
    await clearAllData();
    setShowConfirmClear(false);
    onUpdate();
  }

  async function handleResumeUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      await saveProfile({
        resumeFileName: file.name,
        resumeDataUrl: reader.result as string,
      });
      onUpdate();
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="px-5 py-4 space-y-4">
      {/* Resume */}
      <div className="card">
        <h3 className="text-sm font-semibold text-surface-900 mb-3">Resume</h3>
        {profile.resumeFileName ? (
          <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-xl mb-3">
            <div className="w-8 h-8 bg-brand-100 rounded-lg flex items-center justify-center flex-shrink-0">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-brand-600">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-surface-700 truncate">{profile.resumeFileName}</p>
              <p className="text-[10px] text-surface-400">Attached to applications</p>
            </div>
          </div>
        ) : null}
        <label className="btn-secondary w-full text-sm cursor-pointer text-center block">
          <input type="file" accept=".pdf,.doc,.docx" onChange={handleResumeUpload} className="hidden" />
          {profile.resumeFileName ? 'Replace Resume' : 'Upload Resume'}
        </label>
      </div>

      {/* EEO Quick Edit */}
      <div className="card">
        <h3 className="text-sm font-semibold text-surface-900 mb-1">Work Authorization</h3>
        <p className="text-xs text-surface-400 mb-3">Quick access to frequently updated fields</p>
        <div className="space-y-3">
          <Toggle
            label="Authorized to work in the US"
            checked={profile.eeo.authorizedToWork}
            onChange={async (v) => {
              await saveProfile({ eeo: { ...profile.eeo, authorizedToWork: v } });
              onUpdate();
            }}
          />
          <Toggle
            label="Require visa sponsorship"
            checked={profile.eeo.requireSponsorship}
            onChange={async (v) => {
              await saveProfile({ eeo: { ...profile.eeo, requireSponsorship: v } });
              onUpdate();
            }}
          />
        </div>
      </div>

      {/* Data Management */}
      <div className="card">
        <h3 className="text-sm font-semibold text-surface-900 mb-3">Data Management</h3>
        <div className="space-y-2">
          <button onClick={handleExport} className="btn-secondary w-full text-sm justify-start">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Export Profile (JSON)
          </button>
          <button onClick={handleImport} className="btn-secondary w-full text-sm justify-start">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            Import Profile (JSON)
          </button>
        </div>
      </div>

      {/* Danger Zone */}
      <div className="card border-red-100">
        <h3 className="text-sm font-semibold text-red-700 mb-2">Danger Zone</h3>
        {showConfirmClear ? (
          <div className="space-y-2">
            <p className="text-xs text-surface-600">This will delete all your saved data. Are you sure?</p>
            <div className="flex gap-2">
              <button onClick={handleClearData} className="flex-1 px-3 py-2 bg-red-600 text-white text-sm font-medium rounded-xl hover:bg-red-700 transition-colors">
                Yes, delete everything
              </button>
              <button onClick={() => setShowConfirmClear(false)} className="btn-secondary text-sm">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setShowConfirmClear(true)}
            className="w-full px-3 py-2 text-sm font-medium text-red-600 bg-red-50 rounded-xl hover:bg-red-100 transition-colors"
          >
            Clear All Data
          </button>
        )}
      </div>

      {/* Footer */}
      <div className="text-center pt-2 pb-4">
        <p className="text-[10px] text-surface-400">
          AutoApply v1.0.0 · All data stored locally
        </p>
        <p className="text-[10px] text-surface-400 mt-0.5">
          Made with care for job seekers everywhere
        </p>
      </div>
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
