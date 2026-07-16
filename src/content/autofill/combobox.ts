/**
 * Smart combobox/dropdown interaction utility.
 * Handles the click → type → wait → select pattern used by modern ATS platforms.
 * 
 * Workday, Ashby, SmartRecruiters, and others use custom dropdowns that:
 * 1. Require a click to open
 * 2. Filter options as you type
 * 3. Require clicking an option to select it
 * 4. May use virtualized lists (only render visible options)
 */

export interface ComboboxFillOptions {
  /** The trigger element (input or button that opens the dropdown) */
  trigger: HTMLElement;
  /** The value to search/select */
  value: string;
  /** Max time (ms) to wait for dropdown to appear */
  timeout?: number;
  /** Selector for the dropdown container once open */
  dropdownSelector?: string;
  /** Selector for individual options within the dropdown */
  optionSelector?: string;
  /** Whether to clear existing value first */
  clearFirst?: boolean;
}

export interface ComboboxResult {
  success: boolean;
  method: 'direct-select' | 'type-and-select' | 'type-only' | 'failed';
  selectedText?: string;
}

/**
 * Fill a custom combobox/dropdown by simulating user interaction.
 * Tries multiple strategies in sequence.
 */
export async function fillCombobox(options: ComboboxFillOptions): Promise<ComboboxResult> {
  const {
    trigger,
    value,
    timeout = 2000,
    dropdownSelector,
    optionSelector,
    clearFirst = true,
  } = options;

  // Strategy 1: Try direct value set (works if it's actually a native input)
  if (trigger.tagName === 'INPUT' || trigger.tagName === 'SELECT') {
    const directResult = await tryDirectFill(trigger as HTMLInputElement, value);
    if (directResult) {
      return { success: true, method: 'type-only', selectedText: value };
    }
  }

  // Strategy 2: Click to open → type to filter → select matching option
  const typeAndSelectResult = await tryTypeAndSelect(trigger, value, {
    timeout,
    dropdownSelector,
    optionSelector,
    clearFirst,
  });
  if (typeAndSelectResult.success) return typeAndSelectResult;

  // Strategy 3: Click to open → scan all options → click matching one
  const scanResult = await tryScanAndSelect(trigger, value, {
    timeout,
    dropdownSelector,
    optionSelector,
  });
  if (scanResult.success) return scanResult;

  // Strategy 4: Just type the value and move on (best effort)
  if (trigger.tagName === 'INPUT') {
    await simulateTyping(trigger as HTMLInputElement, value, clearFirst);
    trigger.dispatchEvent(new Event('blur', { bubbles: true }));
    return { success: true, method: 'type-only', selectedText: value };
  }

  return { success: false, method: 'failed' };
}

/**
 * Try setting value directly with React-compatible events
 */
async function tryDirectFill(input: HTMLInputElement, value: string): Promise<boolean> {
  if (input.tagName === 'SELECT') {
    const select = input as unknown as HTMLSelectElement;
    const option = Array.from(select.options).find(
      (opt) => opt.text.toLowerCase().includes(value.toLowerCase()) ||
               opt.value.toLowerCase().includes(value.toLowerCase())
    );
    if (option) {
      select.value = option.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    return false;
  }

  // Check if this input has a predefined list (datalist or role=combobox with no popup)
  const hasPopup = input.getAttribute('aria-haspopup');
  const hasExpanded = input.getAttribute('aria-expanded');
  if (!hasPopup && !hasExpanded && input.getAttribute('role') !== 'combobox') {
    // Simple text input, just set value
    setNativeValue(input, value);
    return true;
  }

  return false;
}

/**
 * Click to open dropdown, type to filter, then select the best match
 */
async function tryTypeAndSelect(
  trigger: HTMLElement,
  value: string,
  opts: { timeout: number; dropdownSelector?: string; optionSelector?: string; clearFirst: boolean }
): Promise<ComboboxResult> {
  const { timeout, dropdownSelector, optionSelector, clearFirst } = opts;

  // Focus and click to open
  trigger.focus();
  trigger.click();
  trigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  trigger.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));

  // Wait for dropdown to appear
  const dropdown = await waitForElement(
    dropdownSelector || '[role="listbox"], [role="menu"], [class*="dropdown"], [class*="options"], [class*="listbox"], [data-automation-id*="dropdown"], ul[class*="select"]',
    timeout
  );

  if (!dropdown) {
    return { success: false, method: 'failed' };
  }

  // If trigger is an input, type the value to filter
  if (trigger.tagName === 'INPUT') {
    await simulateTyping(trigger as HTMLInputElement, value, clearFirst);
    // Wait for filtering
    await delay(300);
  }

  // Find and click the best matching option
  const selected = await selectBestOption(dropdown, value, optionSelector);
  if (selected) {
    return { success: true, method: 'type-and-select', selectedText: selected };
  }

  return { success: false, method: 'failed' };
}

/**
 * Open dropdown and scan all visible options for a match
 */
async function tryScanAndSelect(
  trigger: HTMLElement,
  value: string,
  opts: { timeout: number; dropdownSelector?: string; optionSelector?: string }
): Promise<ComboboxResult> {
  const { dropdownSelector, optionSelector } = opts;

  // Click to open
  trigger.focus();
  trigger.click();
  await delay(200);

  // Find dropdown
  const dropdown = document.querySelector(
    dropdownSelector || '[role="listbox"], [role="menu"], [class*="dropdown"], [class*="options"], [class*="listbox"]'
  );

  if (!dropdown) return { success: false, method: 'failed' };

  // Scroll through and find option
  const selected = await selectBestOption(dropdown, value, optionSelector);
  if (selected) {
    return { success: true, method: 'direct-select', selectedText: selected };
  }

  // Try scrolling the dropdown to load virtualized options
  const scrollable = dropdown.querySelector('[class*="scroll"], [style*="overflow"]') || dropdown;
  for (let i = 0; i < 5; i++) {
    (scrollable as HTMLElement).scrollTop += 200;
    await delay(150);
    const selected = await selectBestOption(dropdown, value, optionSelector);
    if (selected) {
      return { success: true, method: 'direct-select', selectedText: selected };
    }
  }

  return { success: false, method: 'failed' };
}

/**
 * Find and click the best matching option in a dropdown
 */
async function selectBestOption(
  container: Element,
  value: string,
  optionSelector?: string
): Promise<string | null> {
  const normalizedValue = value.toLowerCase().trim();

  // Get all option elements
  const selectors = optionSelector || '[role="option"], [role="menuitem"], li, [class*="option"], [data-automation-id*="option"]';
  const options = Array.from(container.querySelectorAll(selectors));

  if (options.length === 0) return null;

  // Score each option
  let bestMatch: { element: Element; score: number; text: string } | null = null;

  for (const opt of options) {
    const text = (opt.textContent || '').trim();
    const normalizedText = text.toLowerCase();

    if (!text) continue;

    let score = 0;

    // Exact match
    if (normalizedText === normalizedValue) {
      score = 100;
    }
    // Starts with
    else if (normalizedText.startsWith(normalizedValue)) {
      score = 80;
    }
    // Contains
    else if (normalizedText.includes(normalizedValue)) {
      score = 60;
    }
    // Value contains option text
    else if (normalizedValue.includes(normalizedText)) {
      score = 40;
    }
    // Fuzzy word match
    else {
      const valueWords = normalizedValue.split(/\s+/);
      const textWords = normalizedText.split(/\s+/);
      const matchedWords = valueWords.filter((w) => textWords.some((tw) => tw.includes(w) || w.includes(tw)));
      if (matchedWords.length > 0) {
        score = (matchedWords.length / valueWords.length) * 30;
      }
    }

    if (score > 0 && (!bestMatch || score > bestMatch.score)) {
      bestMatch = { element: opt, score, text };
    }
  }

  if (bestMatch && bestMatch.score >= 30) {
    // Click the option
    const el = bestMatch.element as HTMLElement;
    el.scrollIntoView({ block: 'nearest' });
    await delay(50);
    el.click();
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    await delay(100);
    return bestMatch.text;
  }

  return null;
}

/**
 * Simulate typing character by character (for comboboxes that filter on keystroke)
 */
async function simulateTyping(input: HTMLInputElement, value: string, clearFirst: boolean): Promise<void> {
  if (clearFirst) {
    // Select all and delete
    input.focus();
    setNativeValue(input, '');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await delay(50);
  }

  // Type character by character for better compatibility with filter logic
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    input.dispatchEvent(new KeyboardEvent('keydown', { key: char, bubbles: true }));
    
    const currentVal = value.substring(0, i + 1);
    setNativeValue(input, currentVal);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    
    input.dispatchEvent(new KeyboardEvent('keyup', { key: char, bubbles: true }));
    
    // Small delay between characters to let filters process
    if (i < Math.min(value.length - 1, 5)) {
      await delay(30);
    }
  }

  await delay(100);
}

/**
 * Set native value bypassing React's controlled component system
 */
function setNativeValue(input: HTMLInputElement, value: string): void {
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype, 'value'
  )?.set;

  if (nativeSetter) {
    nativeSetter.call(input, value);
  } else {
    input.value = value;
  }
}

/**
 * Wait for an element matching the selector to appear in the DOM
 */
function waitForElement(selector: string, timeout: number): Promise<Element | null> {
  return new Promise((resolve) => {
    const existing = document.querySelector(selector);
    if (existing) {
      resolve(existing);
      return;
    }

    const observer = new MutationObserver(() => {
      const el = document.querySelector(selector);
      if (el) {
        observer.disconnect();
        resolve(el);
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });

    setTimeout(() => {
      observer.disconnect();
      resolve(null);
    }, timeout);
  });
}

/**
 * Simple delay utility
 */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Detect if an element is a custom combobox (not a native select/input)
 */
export function isCustomCombobox(element: HTMLElement): boolean {
  const role = element.getAttribute('role');
  const ariaHasPopup = element.getAttribute('aria-haspopup');
  const ariaExpanded = element.getAttribute('aria-expanded');
  const hasListbox = element.getAttribute('aria-controls') || element.getAttribute('aria-owns');

  // Explicit combobox role
  if (role === 'combobox') return true;

  // Has popup indicator
  if (ariaHasPopup === 'listbox' || ariaHasPopup === 'true') return true;

  // Has expandable state
  if (ariaExpanded !== null) return true;

  // Has associated listbox
  if (hasListbox) return true;

  // Workday-specific: button-like elements that open dropdowns
  if (element.getAttribute('data-automation-id')?.includes('select') ||
      element.getAttribute('data-automation-id')?.includes('dropdown')) {
    return true;
  }

  // Check parent for combobox patterns
  const parent = element.closest('[role="combobox"], [class*="combobox"], [class*="dropdown"], [class*="select"]');
  if (parent && parent !== element) return true;

  return false;
}
