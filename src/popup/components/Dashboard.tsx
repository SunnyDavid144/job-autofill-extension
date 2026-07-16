import { useState, useEffect } from 'react';
import { UserProfile } from '../../types/profile';
import { FillStats } from '../../storage';

interface DashboardProps {
  profile: UserProfile;
  stats: FillStats;
}

interface TabStatus {
  detected: boolean;
  fields?: number;
  platform?: string;
}

export function Dashboard({ profile, stats }: DashboardProps) {
  const completeness = calculateCompleteness(profile);
  const [tabStatus, setTabStatus] = useState<TabStatus | null>(null);

  useEffect(() => {
    // Ask the active tab if it has a detected form
    chrome.runtime.sendMessage({ type: 'GET_TAB_STATUS' }, (response) => {
      if (response) setTabStatus(response);
    });
  }, []);

  function triggerFill() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0];
      if (tab?.id) {
        chrome.tabs.sendMessage(tab.id, { type: 'TRIGGER_FILL' });
        window.close(); // Close popup after triggering
      }
    });
  }

  return (
    <div className="px-5 py-4 space-y-4">
      {/* Active Page Detection */}
      {tabStatus && tabStatus.detected && (
        <div className="card bg-brand-50 border-brand-200">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              <h3 className="text-sm font-semibold text-brand-900">Form Detected</h3>
            </div>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-brand-600 bg-brand-100 px-2 py-0.5 rounded">
              {tabStatus.platform}
            </span>
          </div>
          <p className="text-xs text-brand-700 mb-3">{tabStatus.fields} fields ready to fill</p>
          <button onClick={triggerFill} className="btn-primary w-full text-sm">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            Fill This Page
          </button>
        </div>
      )}

      {/* Quick Status */}
      <div className="card">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-surface-900">Ready to Apply</h3>
          <StatusBadge completeness={completeness} />
        </div>

        {/* Profile Completeness */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-surface-500">Profile completeness</span>
            <span className="text-xs font-medium text-surface-700">{completeness}%</span>
          </div>
          <div className="h-2 bg-surface-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-brand-500 to-brand-600 rounded-full transition-all duration-500"
              style={{ width: `${completeness}%` }}
            />
          </div>
        </div>

        {completeness < 100 && (
          <p className="text-xs text-surface-400 mt-2">
            Complete your profile for better auto-fill accuracy
          </p>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3">
        <div className="card text-center">
          <p className="text-2xl font-bold text-surface-900">{stats.totalFilled}</p>
          <p className="text-xs text-surface-500 mt-0.5">Applications filled</p>
        </div>
        <div className="card text-center">
          <p className="text-2xl font-bold text-surface-900">
            {Object.keys(stats.platformBreakdown).length}
          </p>
          <p className="text-xs text-surface-500 mt-0.5">Platforms used</p>
        </div>
      </div>

      {/* Supported Platforms */}
      <div className="card">
        <h3 className="text-sm font-semibold text-surface-900 mb-3">Supported Platforms</h3>
        <div className="grid grid-cols-2 gap-2">
          <PlatformTag name="Greenhouse" active />
          <PlatformTag name="Lever" active />
          <PlatformTag name="Workday" active />
          <PlatformTag name="Ashby" active />
          <PlatformTag name="iCIMS" active />
          <PlatformTag name="SmartRecruiters" active />
          <PlatformTag name="BambooHR" active />
          <PlatformTag name="Custom forms" active={false} />
        </div>
      </div>

      {/* How to Use */}
      <div className="card bg-brand-50 border-brand-100">
        <h3 className="text-sm font-semibold text-brand-900 mb-2">How it works</h3>
        <ol className="space-y-2">
          <HowToStep num={1} text="Navigate to a job application page" />
          <HowToStep num={2} text="Click the AutoApply button that appears" />
          <HowToStep num={3} text="Review filled fields and submit" />
        </ol>
        <div className="mt-3 pt-3 border-t border-brand-200">
          <p className="text-[10px] text-brand-600">
            <strong>Shortcut:</strong> Press <kbd className="px-1 py-0.5 bg-brand-100 rounded text-brand-800 font-mono">⌘+Shift+F</kbd> to fill without clicking
          </p>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ completeness }: { completeness: number }) {
  if (completeness === 100) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700 bg-green-50 px-2 py-1 rounded-lg">
        <span className="w-1.5 h-1.5 bg-green-500 rounded-full" />
        Ready
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 bg-amber-50 px-2 py-1 rounded-lg">
      <span className="w-1.5 h-1.5 bg-amber-500 rounded-full" />
      Incomplete
    </span>
  );
}

function PlatformTag({ name, active }: { name: string; active: boolean }) {
  return (
    <div className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium
      ${active ? 'bg-surface-50 text-surface-700' : 'bg-surface-50 text-surface-400'}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-green-500' : 'bg-surface-300'}`} />
      {name}
    </div>
  );
}

function HowToStep({ num, text }: { num: number; text: string }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className="flex-shrink-0 w-5 h-5 bg-brand-600 text-white text-xs font-medium rounded-full flex items-center justify-center mt-0.5">
        {num}
      </span>
      <span className="text-xs text-brand-800">{text}</span>
    </li>
  );
}

function calculateCompleteness(profile: UserProfile): number {
  let filled = 0;
  let total = 0;

  // Personal info
  const requiredPersonal: (keyof typeof profile.personal)[] = ['firstName', 'lastName', 'email', 'phone', 'city', 'state'];
  requiredPersonal.forEach((key) => {
    total++;
    if (profile.personal[key]) filled++;
  });

  // Resume (check documents array or legacy)
  total++;
  if (profile.documents?.some((d) => d.type === 'resume') || profile.resumeFileName) filled++;

  // At least one link
  total++;
  if (profile.personal.linkedIn || profile.personal.github || profile.personal.portfolio) filled++;

  // EEO (gender + pronouns + ethnicity)
  total++;
  if (profile.eeo.gender || profile.eeo.pronouns) filled++;

  total++;
  if (profile.eeo.ethnicity) filled++;

  return Math.round((filled / total) * 100);
}
