import { DetectedField, FieldType } from '../detectors/types';
import { UserProfile } from '../../types/profile';
import { fillCombobox, isCustomCombobox } from './combobox';

export interface FillResult {
  field: DetectedField;
  success: boolean;
  value: string;
  method?: string;
}

export interface FillOptions {
  /** Delay between filling each field (ms) — helps with reactive frameworks */
  delayBetweenFields?: number;
  /** Number of retry attempts per field */
  maxRetries?: number;
  /** Whether to highlight filled fields */
  highlightFilled?: boolean;
  /** Callback for progress updates */
  onProgress?: (filled: number, total: number, current: DetectedField) => void;
}

const DEFAULT_OPTIONS: FillOptions = {
  delayBetweenFields: 150,
  maxRetries: 2,
  highlightFilled: true,
};

/**
 * Enhanced auto-fill engine with:
 * - Sequential filling with configurable delays
 * - Custom combobox/dropdown handling
 * - Retry logic for failed fields
 * - Field highlighting for visual feedback
 * - Undo support (stores original values)
 */
export async function fillFields(
  fields: DetectedField[],
  profile: UserProfile,
  options: FillOptions = {}
): Promise<FillResult[]> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const results: FillResult[] = [];

  // Deduplicate: remove fields that reference the same DOM element
  const seenElements = new Set<HTMLElement>();
  const dedupedFields = fields.filter((f) => {
    if (seenElements.has(f.element)) return false;
    seenElements.add(f.element);
    return true;
  });

  // Sort fields by priority: simple text fields first, then selects, then comboboxes
  const sortedFields = [...dedupedFields].sort((a, b) => {
    return getFieldPriority(a) - getFieldPriority(b);
  });

  for (let i = 0; i < sortedFields.length; i++) {
    const field = sortedFields[i];

    // Skip fields that are disabled or hidden
    if (isFieldDisabled(field.element)) continue;

    let value = getValueForField(field.fieldType, profile);

    // If no standard value, try matching against custom answers
    if (value === null || value === undefined) {
      value = matchCustomAnswer(field, profile.customAnswers);
    }

    if (value === null || value === undefined) continue;

    // Skip if field already has the correct value (don't overwrite user input)
    if (fieldAlreadyHasValue(field.element, value)) {
      results.push({ field, success: true, value, method: 'already-filled' });
      continue;
    }

    opts.onProgress?.(i, sortedFields.length, field);

    const stringValue = typeof value === 'string' ? value : String(value);
    let success = false;
    let method = 'direct';

    // Retry loop — but NOT for radio/click operations (retrying clicks toggles them off)
    const isClickBased = field.element.tagName === 'INPUT' && (field.element as HTMLInputElement).type === 'radio';
    const maxAttempts = isClickBased ? 0 : (opts.maxRetries || 0);

    for (let attempt = 0; attempt <= maxAttempts; attempt++) {
      if (attempt > 0) {
        await delay(200 * attempt); // Exponential backoff
      }

      const fillResult = await fillSingleField(field, stringValue);
      success = fillResult.success;
      method = fillResult.method;

      if (success) break;
    }

    // Highlight the field for visual feedback
    if (opts.highlightFilled && success) {
      highlightField(field.element);
    }

    // Verify the value actually stuck (confidence check)
    // Skip verification for radio groups and click-based fills — can't reliably verify those
    if (success && !method.includes('radio') && !method.includes('click') && !method.includes('combobox')) {
      if (field.element.tagName === 'INPUT' || field.element.tagName === 'TEXTAREA') {
        const inputEl = field.element as HTMLInputElement;
        if (inputEl.type !== 'radio' && inputEl.type !== 'checkbox') {
          const verified = verifyFieldValue(field.element, stringValue);
          if (!verified) {
            success = false;
            method = `${method}-unverified`;
          }
        }
      }
    }

    results.push({ field, success, value: stringValue, method });

    // Delay between fields to let frameworks process
    if (i < sortedFields.length - 1 && opts.delayBetweenFields) {
      await delay(opts.delayBetweenFields);
    }
  }

  return results;
}

/**
 * Fill a single field, choosing the right strategy based on the element type
 */
async function fillSingleField(
  field: DetectedField,
  value: string
): Promise<{ success: boolean; method: string }> {
  const element = field.element;
  const isCombobox = (field as DetectedField & { isCombobox?: boolean }).isCombobox || isCustomCombobox(element);

  try {
    // Strategy 0: Ashby-style radio group (element is a radio input, need to find and click the right one in its group)
    if (element.tagName === 'INPUT' && (element as HTMLInputElement).type === 'radio') {
      const success = await fillRadioGroup(element as HTMLInputElement, value);
      return { success, method: 'radio-group-click' };
    }

    // Strategy 0b: Clickable option group (custom radio buttons, Yes/No button groups)
    // Must come first because React apps use div/label-based "radios" that need clicks
    const clickableResult = await tryClickableOptionGroup(element, value, field.fieldType);
    if (clickableResult.attempted) {
      return { success: clickableResult.success, method: 'click-option' };
    }

    // Strategy 1: Custom combobox handling
    if (isCombobox) {
      const result = await fillCombobox({
        trigger: element,
        value,
        timeout: 2500,
        clearFirst: true,
      });
      return { success: result.success, method: `combobox-${result.method}` };
    }

    // Strategy 2: Native select
    if (element.tagName === 'SELECT') {
      const success = setSelectValue(element as HTMLSelectElement, value);
      return { success, method: 'native-select' };
    }

    // Strategy 3: Checkbox/Radio (native)
    if (element.tagName === 'INPUT') {
      const input = element as HTMLInputElement;
      if (input.type === 'checkbox' || input.type === 'radio') {
        const success = setCheckboxRadioValue(input, value);
        if (!success) {
          // If native approach failed, try clicking the associated label
          const labelClick = await tryClickLabel(input, value);
          if (labelClick) return { success: true, method: 'click-label' };
        }
        return { success, method: 'checkbox-radio' };
      }
      if (input.type === 'file') {
        return { success: false, method: 'file-skip' };
      }
    }

    // Strategy 4: Contenteditable
    if (element.getAttribute('contenteditable') === 'true') {
      element.textContent = value;
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
      return { success: true, method: 'contenteditable' };
    }

    // Strategy 5: Standard text input/textarea with verification
    const success = setTextValue(element, value);

    // Verify value actually persisted (React may have reverted it)
    await delay(60);
    const actual = (element as HTMLInputElement).value;
    if (actual !== value && success) {
      // Try again with more aggressive event dispatch
      const retry = await setTextValueWithEvents(element, value);
      return { success: retry, method: 'text-input-retry' };
    }

    return { success, method: 'text-input' };
  } catch (err) {
    console.warn('[AutoApply] Error filling field:', field.label, err);
    return { success: false, method: 'error' };
  }
}

/**
 * Get the appropriate value from the user profile for a field type
 */
function getValueForField(fieldType: FieldType, profile: UserProfile): string | null {
  const { personal, eeo, workExperience, education } = profile;

  switch (fieldType) {
    // Personal
    case 'firstName': return personal.firstName || null;
    case 'lastName': return personal.lastName || null;
    case 'fullName': return personal.firstName && personal.lastName ? `${personal.firstName} ${personal.lastName}` : null;
    case 'email': return personal.email || null;
    case 'phone': return personal.phone || null;
    case 'location': return buildLocation(personal) || null;
    case 'city': return personal.city || null;
    case 'state': return personal.state || null;
    case 'zipCode': return personal.zipCode || null;
    case 'country': return personal.country || null;
    case 'address': return personal.location || null;

    // Links
    case 'linkedIn': return personal.linkedIn || null;
    case 'github': return personal.github || null;
    case 'portfolio': return personal.portfolio || null;
    case 'website': return personal.website || personal.portfolio || null;

    // Work (most recent)
    case 'currentCompany': {
      const current = workExperience.find((w) => w.current) || workExperience[0];
      return current?.company || null;
    }
    case 'currentTitle': {
      const current = workExperience.find((w) => w.current) || workExperience[0];
      return current?.title || null;
    }

    // Education (most recent)
    case 'school': return education[0]?.school || null;
    case 'degree': return education[0]?.degree || null;
    case 'fieldOfStudy': return education[0]?.field || null;
    case 'gpa': return education[0]?.gpa || null;

    // EEO
    case 'gender': return eeo.gender || null;
    case 'pronouns': return eeo.pronouns || null;
    case 'ethnicity': return eeo.ethnicity || null;
    case 'veteranStatus': return eeo.veteranStatus || null;
    case 'disabilityStatus': return eeo.disabilityStatus || null;
    case 'authorizedToWork': return eeo.authorizedToWork ? 'Yes' : 'No';
    case 'requireSponsorship': return eeo.requireSponsorship ? 'Yes' : 'No';

    // File uploads handled separately
    case 'resume': return null;
    case 'coverLetter': return null;

    // Others
    case 'salary':
    case 'startDate':
    case 'howDidYouHear':
    case 'yearsExperience':
    case 'unknown':
      return null;
  }
}

/**
 * Try to match a field against the user's saved custom Q&A answers.
 * Compares the field's label/question text against stored question keywords.
 */
function matchCustomAnswer(field: DetectedField, customAnswers: UserProfile['customAnswers']): string | null {
  if (!customAnswers || customAnswers.length === 0) return null;

  const fieldLabel = (field.label || '').toLowerCase().trim();
  if (!fieldLabel || fieldLabel.length < 3) return null;

  let bestMatch: { answer: string; score: number } | null = null;

  for (const qa of customAnswers) {
    if (!qa.question || !qa.answer) continue;

    const keywords = qa.question.toLowerCase().trim().split(/\s+/);
    const normalizedQuestion = qa.question.toLowerCase().trim();

    let score = 0;

    // Exact question match
    if (fieldLabel === normalizedQuestion) {
      score = 100;
    }
    // Field label contains the full question keyword
    else if (fieldLabel.includes(normalizedQuestion)) {
      score = 90;
    }
    // Question keyword is contained in field label
    else if (normalizedQuestion.includes(fieldLabel)) {
      score = 80;
    }
    // Word overlap scoring
    else {
      const fieldWords = fieldLabel.split(/\s+/);
      const matchedWords = keywords.filter((kw) =>
        kw.length >= 3 && fieldWords.some((fw) => fw.includes(kw) || kw.includes(fw))
      );
      if (matchedWords.length > 0) {
        score = (matchedWords.length / keywords.length) * 60;
      }
    }

    if (score > 0 && (!bestMatch || score > bestMatch.score)) {
      bestMatch = { answer: qa.answer, score };
    }
  }

  // Only return if we have a reasonably confident match
  return bestMatch && bestMatch.score >= 40 ? bestMatch.answer : null;
}

/**
 * Fill a radio group by finding all radios with the same name and clicking the matching one.
 * Handles Ashby's pattern where radios are hidden and their labels are the clickable targets.
 */
async function fillRadioGroup(radio: HTMLInputElement, value: string): Promise<boolean> {
  const name = radio.name;
  if (!name) return false;

  const normalizedValue = value.toLowerCase().trim().replace(/\s+/g, ' ');
  if (!normalizedValue) return false;

  // Get all radios in this group
  const allRadios = document.querySelectorAll(`input[type="radio"][name="${name}"]`) as NodeListOf<HTMLInputElement>;
  if (allRadios.length < 2) return false;

  let bestRadio: HTMLInputElement | null = null;
  let bestScore = 0;

  for (const r of allRadios) {
    // Get the text associated with this specific radio option
    const optionText = getRadioOptionText(r).toLowerCase().trim().replace(/\s+/g, ' ');
    const radioValue = (r.value || '').toLowerCase().trim();

    let score = 0;

    // Exact match on option text or value attribute
    if (optionText === normalizedValue || radioValue === normalizedValue) {
      score = 100;
    }
    // Yes/No matching
    else if (normalizedValue === 'yes' && /^yes\b/i.test(optionText)) {
      score = 95;
    }
    else if (normalizedValue === 'no' && /^no\b/i.test(optionText)) {
      score = 95;
    }
    // Option text starts with our value (e.g., "Asian" → "Asian (Not Hispanic or Latino)")
    else if (optionText.startsWith(normalizedValue + ' ') || optionText.startsWith(normalizedValue + '(') || optionText === normalizedValue) {
      score = 85;
    }
    // Our value starts with option text
    else if (normalizedValue.startsWith(optionText) && optionText.length > 4) {
      score = 80;
    }
    // Word-boundary match with negation check
    else if (normalizedValue.length >= 3) {
      const escaped = normalizedValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(^|\\s|\\()${escaped}(\\s|\\)|,|$)`, 'i');
      if (regex.test(optionText)) {
        // Check for negation ("Not Hispanic" shouldn't match "Hispanic")
        const idx = optionText.indexOf(normalizedValue);
        const before = optionText.substring(Math.max(0, idx - 4), idx).trim();
        if (before === 'not' || before.endsWith('not')) {
          score = 0;
        } else {
          score = 60;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestRadio = r;
    }
  }

  if (bestRadio && bestScore >= 60) {
    // Click the radio's label (this is what Ashby/React expects)
    const label = getRadioLabel(bestRadio);
    if (label) {
      label.click();
      await delay(100);
    } else {
      // No label found, click the radio directly
      bestRadio.click();
      await delay(100);
    }

    // Dispatch change event for frameworks
    bestRadio.dispatchEvent(new Event('change', { bubbles: true }));
    bestRadio.dispatchEvent(new Event('input', { bubbles: true }));

    // Trust the click — don't check .checked since React may manage state async
    return true;
  }

  return false;
}

/**
 * Get the visible text for a specific radio option
 */
function getRadioOptionText(radio: HTMLInputElement): string {
  // 1. Check wrapping label
  const parentLabel = radio.closest('label');
  if (parentLabel) {
    // Get text content excluding the input itself
    const clone = parentLabel.cloneNode(true) as HTMLElement;
    const inputs = clone.querySelectorAll('input');
    inputs.forEach((i) => i.remove());
    return (clone.textContent || '').trim();
  }

  // 2. Check label[for]
  if (radio.id) {
    const label = document.querySelector(`label[for="${radio.id}"]`);
    if (label) return (label.textContent || '').trim();
  }

  // 3. Check next sibling text
  const next = radio.nextElementSibling || radio.nextSibling;
  if (next) {
    if (next instanceof HTMLElement) return (next.textContent || '').trim();
    if (next.nodeType === Node.TEXT_NODE) return (next.textContent || '').trim();
  }

  // 4. Check parent's text (excluding the radio itself)
  const parent = radio.parentElement;
  if (parent) {
    const clone = parent.cloneNode(true) as HTMLElement;
    const inputs = clone.querySelectorAll('input');
    inputs.forEach((i) => i.remove());
    const text = (clone.textContent || '').trim();
    if (text.length < 200) return text;
  }

  return radio.value || '';
}

/**
 * Get the clickable label element for a radio input
 */
function getRadioLabel(radio: HTMLInputElement): HTMLElement | null {
  // Wrapping label
  const parentLabel = radio.closest('label');
  if (parentLabel) return parentLabel;

  // label[for]
  if (radio.id) {
    const label = document.querySelector(`label[for="${radio.id}"]`) as HTMLElement;
    if (label) return label;
  }

  // Parent element (for custom styled radios)
  return radio.parentElement;
}

/**
 * Try to fill a clickable option group (custom radio buttons, Yes/No button groups).
 * Many modern ATS platforms (Ashby, etc.) use styled divs/labels as radio buttons.
 * They don't respond to value setting — you must CLICK the correct option.
 */
async function tryClickableOptionGroup(
  element: HTMLElement,
  value: string,
  fieldType: FieldType
): Promise<{ attempted: boolean; success: boolean }> {
  // Detect if this element is inside or near a group of clickable options
  const container = element.closest(
    '[role="radiogroup"], [class*="radio"], [class*="option"], [class*="button-group"], [class*="ButtonGroup"], [class*="choices"], [class*="toggle"]'
  ) || findOptionGroupContainer(element, fieldType);

  if (!container) return { attempted: false, success: false };

  // Find all clickable options within the group
  const options = Array.from(container.querySelectorAll(
    'label, [role="radio"], [role="option"], button, [class*="option"], [class*="choice"], [class*="radio"], [data-value], input[type="radio"]'
  )) as HTMLElement[];

  if (options.length < 2) return { attempted: false, success: false };

  const normalizedValue = value.toLowerCase().trim().replace(/\s+/g, ' ');

  // Don't attempt if value is empty or a "skip" answer
  if (!normalizedValue) {
    return { attempted: true, success: false };
  }

  // Find the best matching option using STRICT matching to avoid wrong selections
  let bestMatch: HTMLElement | null = null;
  let bestScore = 0;

  for (const option of options) {
    const rawText = (option.textContent || '').trim();
    const text = rawText.toLowerCase().replace(/\s+/g, ' '); // Normalize whitespace
    const dataValue = (option.getAttribute('data-value') || option.getAttribute('value') || '').toLowerCase().trim();

    // Skip empty options or parent containers (which contain ALL option text concatenated)
    if (!text || text.length > 150) continue;

    let score = 0;

    // 1. Exact match on text or data-value (highest confidence)
    if (text === normalizedValue || dataValue === normalizedValue) {
      score = 100;
    }
    // 2. Yes/No - only match if option text IS literally "yes" or "no" (not partial)
    else if (normalizedValue === 'yes' && /^yes\b/.test(text)) {
      score = 95;
    }
    else if (normalizedValue === 'no' && /^no\b/.test(text)) {
      score = 95;
    }
    // 3. Option starts with our value followed by a separator
    //    e.g., stored "Asian" → option "Asian (Not Hispanic or Latino)" ✓
    //    but stored "Asian" → option "Hispanic or Latino" ✗
    else if (text.startsWith(normalizedValue) && (
      text.length === normalizedValue.length ||
      text[normalizedValue.length] === ' ' ||
      text[normalizedValue.length] === '(' ||
      text[normalizedValue.length] === ','
    )) {
      score = 85;
    }
    // 4. Our stored value starts with the option text
    //    e.g., stored "I am not a protected veteran" → option "I am not a protected veteran" ✓
    else if (normalizedValue.startsWith(text) && text.length > 3) {
      score = 80;
    }
    // 5. Word-boundary match: value appears as a standalone word in option text
    //    Avoids "Male" matching "Female" or "Hispanic" matching "Not Hispanic"
    else if (normalizedValue.length >= 3) {
      const escaped = normalizedValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const wordBoundary = new RegExp(`(^|\\s|\\()${escaped}(\\s|\\)|,|$)`, 'i');
      if (wordBoundary.test(text)) {
        // Extra check: make sure we're not matching a negation
        // e.g., "Hispanic" should NOT match "Not Hispanic or Latino"
        const beforeMatch = text.indexOf(normalizedValue);
        const preceding = text.substring(Math.max(0, beforeMatch - 5), beforeMatch).trim();
        if (preceding === 'not' || preceding.endsWith('not')) {
          score = 0; // This is a negation, skip
        } else {
          score = 60;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = option;
    }
  }

  // Require a high confidence to click — avoids wrong selections
  if (bestMatch && bestScore >= 60) {
    // Click the matching option ONCE — React handles the state change
    // Don't dispatch extra mousedown/mouseup as they can cause double-toggling
    bestMatch.click();

    // If it's a label wrapping a hidden input, the click propagates naturally
    // Only set .checked if the inner input exists but wasn't toggled by the label click
    const innerInput = bestMatch.querySelector('input[type="radio"], input[type="checkbox"]') as HTMLInputElement;
    if (innerInput && !innerInput.checked) {
      innerInput.checked = true;
      innerInput.dispatchEvent(new Event('change', { bubbles: true }));
    }

    await delay(100);
    return { attempted: true, success: true };
  }

  return { attempted: true, success: false };
}

/**
 * Find the container for an option group by looking at siblings/parents
 */
function findOptionGroupContainer(element: HTMLElement, fieldType: FieldType): Element | null {
  // For EEO/boolean fields, look for a parent container with multiple clickable options
  const eeoFields: FieldType[] = ['gender', 'pronouns', 'ethnicity', 'veteranStatus', 'disabilityStatus', 'authorizedToWork', 'requireSponsorship'];

  if (eeoFields.includes(fieldType)) {
    // Walk up the DOM looking for a container with multiple interactive elements
    let parent = element.parentElement;
    for (let i = 0; i < 8 && parent; i++) {
      const radios = parent.querySelectorAll('input[type="radio"], [role="radio"], label, [class*="option"], [class*="choice"]');
      if (radios.length >= 2) return parent;

      // Also check for buttons/divs that look like option groups
      const clickables = parent.querySelectorAll('button, [role="option"], [tabindex]');
      if (clickables.length >= 2) return parent;

      parent = parent.parentElement;
    }
  }

  // Generic: check siblings and nearby structure
  let parent = element.parentElement;
  for (let i = 0; i < 5 && parent; i++) {
    const options = parent.querySelectorAll('label, button, [role="radio"], [role="option"], input[type="radio"]');
    if (options.length >= 2) return parent;
    parent = parent.parentElement;
  }

  return null;
}

/**
 * Try clicking the label associated with a radio/checkbox input
 */
async function tryClickLabel(input: HTMLInputElement, value: string): Promise<boolean> {
  const name = input.name;
  if (!name) return false;

  // Find all radios in this group
  const group = document.querySelectorAll(`input[type="radio"][name="${name}"], input[name="${name}"]`);
  const normalizedValue = value.toLowerCase().trim();

  for (const radio of group) {
    const radioEl = radio as HTMLInputElement;

    // Find associated label
    const label = document.querySelector(`label[for="${radioEl.id}"]`) ||
                  radioEl.closest('label') ||
                  radioEl.parentElement;

    if (!label) continue;

    const labelText = (label.textContent || '').trim().toLowerCase();

    if (labelText === normalizedValue || labelText.includes(normalizedValue) || normalizedValue.includes(labelText)) {
      (label as HTMLElement).click();
      radioEl.checked = true;
      radioEl.dispatchEvent(new Event('change', { bubbles: true }));
      await delay(30);
      return true;
    }
  }

  return false;
}

/**
 * More aggressive text value setting with simulated user interaction events.
 * Used as a fallback when the simple native setter approach gets reverted by React.
 */
async function setTextValueWithEvents(el: HTMLElement, value: string): Promise<boolean> {
  const input = el as HTMLInputElement;

  // Focus
  input.focus();
  input.dispatchEvent(new FocusEvent('focus', { bubbles: true }));
  await delay(30);

  // Clear existing value
  const nativeSetter = Object.getOwnPropertyDescriptor(
    el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype,
    'value'
  )?.set;

  if (nativeSetter) nativeSetter.call(input, '');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await delay(20);

  // Type each character with keydown/keypress/keyup
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    input.dispatchEvent(new KeyboardEvent('keydown', { key: char, code: `Key${char.toUpperCase()}`, bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keypress', { key: char, code: `Key${char.toUpperCase()}`, bubbles: true }));

    if (nativeSetter) nativeSetter.call(input, value.substring(0, i + 1));
    input.dispatchEvent(new Event('input', { bubbles: true }));

    input.dispatchEvent(new KeyboardEvent('keyup', { key: char, code: `Key${char.toUpperCase()}`, bubbles: true }));

    if (i < 3) await delay(10); // Small delay for first few chars
  }

  // Blur to trigger validation
  input.dispatchEvent(new Event('change', { bubbles: true }));
  input.dispatchEvent(new FocusEvent('blur', { bubbles: true }));

  await delay(30);
  return input.value === value;
}

/**
 * Set a text value using native input setter to work with React/Angular controlled components
 */
function setTextValue(el: HTMLElement, value: string): boolean {
  const input = el as HTMLInputElement;

  // Focus first (some frameworks only accept input on focused elements)
  input.focus();

  // Use the native value setter to bypass React's synthetic event system
  const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype, 'value'
  )?.set;
  const nativeTextAreaValueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype, 'value'
  )?.set;

  const setter = el.tagName === 'TEXTAREA' ? nativeTextAreaValueSetter : nativeInputValueSetter;

  if (setter) {
    setter.call(input, value);
  } else {
    input.value = value;
  }

  // Dispatch comprehensive events for maximum framework compatibility
  // React listens to these
  input.dispatchEvent(new Event('focus', { bubbles: true }));
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));

  // Angular listens to compositionstart/end for some inputs
  input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
  input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: value }));

  // Final blur to trigger validation
  input.dispatchEvent(new Event('blur', { bubbles: true }));

  // Verify the value stuck
  return input.value === value;
}

/**
 * Set a select value by matching option text or value (enhanced with fuzzy matching)
 */
function setSelectValue(select: HTMLSelectElement, value: string): boolean {
  const normalizedValue = value.toLowerCase().trim();
  const options = Array.from(select.options);

  // Scoring: try multiple matching strategies
  const scoredOptions = options
    .filter((opt) => opt.value !== '' || opt.text.trim() !== '') // Skip empty placeholder
    .map((opt) => {
      const text = opt.text.toLowerCase().trim();
      const val = opt.value.toLowerCase().trim();
      let score = 0;

      // Exact match on value
      if (val === normalizedValue) score = 100;
      // Exact match on text
      else if (text === normalizedValue) score = 95;
      // Value starts with target
      else if (val.startsWith(normalizedValue)) score = 80;
      // Text starts with target
      else if (text.startsWith(normalizedValue)) score = 75;
      // Contains match
      else if (text.includes(normalizedValue) || normalizedValue.includes(text)) score = 60;
      // Word overlap
      else {
        const valWords = normalizedValue.split(/\s+/);
        const textWords = text.split(/\s+/);
        const overlap = valWords.filter((w) => textWords.includes(w)).length;
        if (overlap > 0) score = overlap * 20;
      }

      return { option: opt, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scoredOptions.length > 0) {
    const best = scoredOptions[0];
    select.value = best.option.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    select.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  // Special handling for Yes/No boolean selects
  if (value === 'Yes' || value === 'No') {
    const boolOption = options.find((opt) => {
      const t = opt.text.toLowerCase().trim();
      return t === value.toLowerCase() || t === (value === 'Yes' ? 'true' : 'false');
    });
    if (boolOption) {
      select.value = boolOption.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
  }

  return false;
}

/**
 * Set checkbox/radio value with improved group handling
 */
function setCheckboxRadioValue(input: HTMLInputElement, value: string): boolean {
  const shouldCheck = ['yes', 'true', '1'].includes(value.toLowerCase());

  if (input.type === 'radio') {
    const name = input.name;
    if (!name) {
      input.checked = shouldCheck;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }

    const radios = document.querySelectorAll(`input[type="radio"][name="${name}"]`) as NodeListOf<HTMLInputElement>;
    const normalizedValue = value.toLowerCase().trim();

    for (const radio of radios) {
      // Check value attribute
      if (radio.value.toLowerCase().trim() === normalizedValue) {
        radio.checked = true;
        radio.dispatchEvent(new Event('change', { bubbles: true }));
        radio.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }

      // Check associated label
      const label = document.querySelector(`label[for="${radio.id}"]`);
      const labelText = (label?.textContent || '').toLowerCase().trim();
      if (labelText === normalizedValue || labelText.includes(normalizedValue)) {
        radio.checked = true;
        radio.dispatchEvent(new Event('change', { bubbles: true }));
        radio.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }

      // Check parent/sibling text
      const parentText = (radio.parentElement?.textContent || '').toLowerCase().trim();
      if (parentText === normalizedValue || parentText.includes(normalizedValue)) {
        radio.checked = true;
        radio.dispatchEvent(new Event('change', { bubbles: true }));
        radio.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
    }

    return false;
  }

  // Checkbox
  input.checked = shouldCheck;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

/**
 * Build a location string from personal data
 */
function buildLocation(personal: UserProfile['personal']): string {
  const parts = [personal.city, personal.state, personal.country].filter(Boolean);
  return parts.join(', ');
}

/**
 * Get fill priority (lower = fill first)
 */
function getFieldPriority(field: DetectedField): number {
  const el = field.element;
  const isCombo = (field as DetectedField & { isCombobox?: boolean }).isCombobox || isCustomCombobox(el);

  if (isCombo) return 3; // Fill comboboxes last (they take time)
  if (el.tagName === 'SELECT') return 2;
  if (el.tagName === 'INPUT' && ((el as HTMLInputElement).type === 'checkbox' || (el as HTMLInputElement).type === 'radio')) return 2;
  return 1; // Text inputs first
}

/**
 * Highlight a field after successful fill
 */
function highlightField(element: HTMLElement): void {
  element.classList.add('autoapply-filled');
  setTimeout(() => {
    element.classList.remove('autoapply-filled');
    element.classList.add('autoapply-filled-fade');
    setTimeout(() => element.classList.remove('autoapply-filled-fade'), 1000);
  }, 1500);
}

/**
 * Check if a field is disabled or readonly
 */
function isFieldDisabled(element: HTMLElement): boolean {
  const el = element as HTMLInputElement;
  if (el.disabled || el.readOnly) return true;
  if (el.getAttribute('aria-disabled') === 'true') return true;
  const style = window.getComputedStyle(element);
  if (style.pointerEvents === 'none' && style.opacity === '0') return true;
  return false;
}

/**
 * Check if a field already has the value we want to set (skip re-filling)
 */
function fieldAlreadyHasValue(element: HTMLElement, value: string): boolean {
  const el = element as HTMLInputElement;

  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    if (el.type === 'radio' || el.type === 'checkbox') return false; // Always attempt these
    return el.value === value;
  }
  if (el.tagName === 'SELECT') {
    const select = el as unknown as HTMLSelectElement;
    const selectedText = select.options[select.selectedIndex]?.text || '';
    return select.value === value || selectedText.toLowerCase().includes(value.toLowerCase());
  }
  return false;
}

/**
 * Verify that a field's value actually persisted after setting
 */
function verifyFieldValue(element: HTMLElement, expectedValue: string): boolean {
  const el = element as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    return el.value === expectedValue;
  }
  if (el.tagName === 'SELECT') {
    const select = el as HTMLSelectElement;
    const selectedText = select.options[select.selectedIndex]?.text?.toLowerCase() || '';
    const selectedValue = select.value.toLowerCase();
    const expected = expectedValue.toLowerCase();
    return selectedValue === expected || selectedText.includes(expected) || expected.includes(selectedText);
  }
  // For other elements (combobox, radio groups), trust the fill method's own success check
  return true;
}

/**
 * Simple delay utility
 */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Attempt to attach a resume file to a file input
 */
export async function attachResume(
  fileInput: HTMLElement,
  resumeDataUrl: string,
  fileName: string
): Promise<boolean> {
  try {
    // Convert data URL to File
    const response = await fetch(resumeDataUrl);
    const blob = await response.blob();
    const file = new File([blob], fileName, { type: blob.type });

    // Create a DataTransfer to set files on the input
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(file);

    const input = fileInput as HTMLInputElement;
    input.files = dataTransfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.dispatchEvent(new Event('input', { bubbles: true }));

    // Verify files were set
    return (input.files?.length || 0) > 0;
  } catch (err) {
    console.warn('[AutoApply] Resume attachment failed:', err);
    return false;
  }
}

/**
 * Store original values for undo support
 */
export function captureFieldValues(fields: DetectedField[]): Map<HTMLElement, string> {
  const values = new Map<HTMLElement, string>();
  for (const field of fields) {
    const el = field.element;
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      values.set(el, (el as HTMLInputElement).value);
    } else if (el.tagName === 'SELECT') {
      values.set(el, (el as HTMLSelectElement).value);
    }
  }
  return values;
}

/**
 * Restore original values (undo)
 */
export function restoreFieldValues(originalValues: Map<HTMLElement, string>): void {
  originalValues.forEach((value, el) => {
    if (el.tagName === 'SELECT') {
      (el as HTMLSelectElement).value = value;
    } else {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype, 'value'
      )?.set;
      if (setter) setter.call(el, value);
      else (el as HTMLInputElement).value = value;
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
