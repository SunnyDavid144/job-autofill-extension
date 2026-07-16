import { UserProfile, DEFAULT_PROFILE } from '../types/profile';

const STORAGE_KEY = 'autoapply_profile';
const STATS_KEY = 'autoapply_stats';

export interface FillStats {
  totalFilled: number;
  lastFilledAt: number | null;
  platformBreakdown: Record<string, number>;
}

const DEFAULT_STATS: FillStats = {
  totalFilled: 0,
  lastFilledAt: null,
  platformBreakdown: {},
};

/**
 * Get the user's profile from Chrome storage
 */
export async function getProfile(): Promise<UserProfile> {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return result[STORAGE_KEY] || DEFAULT_PROFILE;
}

/**
 * Save the user's profile to Chrome storage
 */
export async function saveProfile(profile: Partial<UserProfile>): Promise<UserProfile> {
  const current = await getProfile();
  const updated: UserProfile = {
    ...current,
    ...profile,
    updatedAt: Date.now(),
  };
  await chrome.storage.local.set({ [STORAGE_KEY]: updated });
  return updated;
}

/**
 * Get fill statistics
 */
export async function getStats(): Promise<FillStats> {
  const result = await chrome.storage.local.get(STATS_KEY);
  return result[STATS_KEY] || DEFAULT_STATS;
}

/**
 * Record a successful form fill
 */
export async function recordFill(platform: string): Promise<FillStats> {
  const stats = await getStats();
  const updated: FillStats = {
    totalFilled: stats.totalFilled + 1,
    lastFilledAt: Date.now(),
    platformBreakdown: {
      ...stats.platformBreakdown,
      [platform]: (stats.platformBreakdown[platform] || 0) + 1,
    },
  };
  await chrome.storage.local.set({ [STATS_KEY]: updated });
  return updated;
}

/**
 * Clear all stored data
 */
export async function clearAllData(): Promise<void> {
  await chrome.storage.local.clear();
}

/**
 * Export profile as JSON for backup
 */
export async function exportProfile(): Promise<string> {
  const profile = await getProfile();
  return JSON.stringify(profile, null, 2);
}

/**
 * Import profile from JSON backup
 */
export async function importProfile(json: string): Promise<UserProfile> {
  const profile = JSON.parse(json) as UserProfile;
  return saveProfile(profile);
}
