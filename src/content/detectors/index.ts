import { PlatformDetector, DetectionResult } from './types';
import { GreenhouseDetector } from './greenhouse';
import { LeverDetector } from './lever';
import { WorkdayDetector } from './workday';
import { AshbyDetector } from './ashby';
import { SmartRecruitersDetector } from './smartrecruiters';
import { ICIMSDetector } from './icims';
import { BambooHRDetector } from './bamboohr';
import { GenericDetector } from './generic';

export type { DetectionResult, DetectedField, FieldType, Platform } from './types';

/**
 * All platform detectors in priority order.
 * Specific detectors are tried first; generic is the fallback.
 */
const detectors: PlatformDetector[] = [
  new GreenhouseDetector(),
  new LeverDetector(),
  new WorkdayDetector(),
  new AshbyDetector(),
  new SmartRecruitersDetector(),
  new ICIMSDetector(),
  new BambooHRDetector(),
  new GenericDetector(),
];

/**
 * Run detection on the current page.
 * Returns the first detector that matches, or null if no application form is found.
 */
export function detectForm(): DetectionResult | null {
  for (const detector of detectors) {
    if (detector.canDetect()) {
      const result = detector.detect();
      if (result.isApplicationPage && result.fields.length > 0) {
        return result;
      }
    }
  }
  return null;
}

/**
 * Re-detect after page mutations (SPA navigation, lazy-loaded forms)
 */
export function observeAndDetect(callback: (result: DetectionResult) => void): MutationObserver {
  let debounceTimer: ReturnType<typeof setTimeout>;
  let lastFieldCount = 0;

  const observer = new MutationObserver(() => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      const result = detectForm();
      if (result && result.fields.length !== lastFieldCount) {
        lastFieldCount = result.fields.length;
        callback(result);
      }
    }, 500);
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: false,
  });

  return observer;
}
