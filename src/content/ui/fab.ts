import { DetectionResult } from '../detectors/types';
import { FillResult } from '../autofill/engine';

/**
 * Enhanced floating action button with:
 * - Fill progress animation
 * - Undo support after filling
 * - Per-field success/error reporting
 * - Platform and step indicators
 * - Better error messaging
 * - Collapse/expand on repeat visits
 */
export class AutoApplyFAB {
  private container: HTMLElement;
  private shadow: ShadowRoot;
  private state: 'idle' | 'ready' | 'filling' | 'done' | 'error' = 'idle';
  private detectionResult: DetectionResult | null = null;
  private onFillClick: (() => void) | null = null;
  private onUndoClick: (() => void) | null = null;
  private panelOpen = false;

  constructor() {
    this.container = document.createElement('div');
    this.container.id = 'autoapply-fab-root';
    this.container.style.cssText = 'position: fixed; z-index: 2147483647; pointer-events: none; top: 0; left: 0; width: 100%; height: 100%;';
    this.shadow = this.container.attachShadow({ mode: 'closed' });
    document.body.appendChild(this.container);
    this.injectStyles();
    this.render();
  }

  private injectStyles() {
    const style = document.createElement('style');
    style.textContent = `
      @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');

      * { box-sizing: border-box; margin: 0; padding: 0; }

      :host {
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        font-size: 14px;
        line-height: 1.5;
        color: #1e293b;
      }

      .fab-wrapper {
        position: fixed;
        bottom: 24px;
        right: 24px;
        pointer-events: auto;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 12px;
        z-index: 2147483647;
      }

      /* ===== Panel ===== */
      .panel {
        background: white;
        border-radius: 16px;
        box-shadow: 0 20px 60px -12px rgba(0,0,0,0.25), 0 8px 24px -8px rgba(0,0,0,0.12);
        border: 1px solid rgba(0,0,0,0.06);
        width: 340px;
        max-height: 460px;
        overflow: hidden;
        transform-origin: bottom right;
        animation: panelIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      }

      .panel.hidden { display: none; }

      @keyframes panelIn {
        from { opacity: 0; transform: scale(0.92) translateY(8px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }

      .panel-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 14px 18px;
        border-bottom: 1px solid #f1f5f9;
      }

      .panel-header h3 { font-size: 13px; font-weight: 600; color: #0f172a; }

      .platform-badge {
        font-size: 10px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: #007ac7;
        background: #e0effe;
        padding: 3px 8px;
        border-radius: 6px;
      }

      .panel-body {
        padding: 12px 18px;
        max-height: 320px;
        overflow-y: auto;
      }

      .panel-body::-webkit-scrollbar { width: 4px; }
      .panel-body::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }

      /* ===== Field List ===== */
      .field-list { list-style: none; display: flex; flex-direction: column; gap: 6px; }

      .field-item {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 10px;
        border-radius: 10px;
        background: #f8fafc;
        border: 1px solid #f1f5f9;
        transition: all 0.2s;
        width: 100%;
        box-sizing: border-box;
      }

      .field-item.success { background: #f0fdf4; border-color: #bbf7d0; }
      .field-item.failed { background: #fef2f2; border-color: #fecaca; }
      .field-item.filling { background: #eff6ff; border-color: #bfdbfe; animation: fillPulse 1s ease infinite; }

      @keyframes fillPulse {
        0%, 100% { border-color: #bfdbfe; }
        50% { border-color: #60a5fa; }
      }

      .field-icon {
        width: 22px;
        height: 22px;
        border-radius: 6px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }

      .field-icon.success { background: #dcfce7; color: #16a34a; }
      .field-icon.failed { background: #fee2e2; color: #dc2626; }
      .field-icon.pending { background: #e0effe; color: #007ac7; }
      .field-icon.filling { background: #dbeafe; color: #2563eb; }

      .field-info { flex: 1; min-width: 0; overflow: hidden; }
      .field-label { font-size: 12px !important; font-weight: 500; color: #334155 !important; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: block; line-height: 1.4; }
      .field-value { font-size: 11px !important; color: #64748b !important; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: block; line-height: 1.4; }

      /* ===== Summary ===== */
      .summary {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 14px;
        margin-top: 10px;
        border-radius: 10px;
        font-size: 12px;
        font-weight: 500;
      }

      .summary.success { background: #f0fdf4; color: #166534; }
      .summary.partial { background: #fffbeb; color: #92400e; }
      .summary.error { background: #fef2f2; color: #991b1b; }

      /* ===== Progress Bar ===== */
      .progress-bar {
        height: 3px;
        background: #e2e8f0;
        border-radius: 2px;
        overflow: hidden;
        margin: 8px 0;
      }

      .progress-fill {
        height: 100%;
        background: linear-gradient(90deg, #007ac7, #0c99e9);
        border-radius: 2px;
        transition: width 0.3s ease;
      }

      /* ===== Panel Footer ===== */
      .panel-footer {
        display: flex;
        gap: 8px;
        padding: 12px 18px;
        border-top: 1px solid #f1f5f9;
        background: #fafbfc;
      }

      .btn {
        flex: 1;
        padding: 9px 14px;
        border-radius: 10px;
        font-size: 12px;
        font-weight: 600;
        border: none;
        cursor: pointer;
        transition: all 0.15s;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
      }

      .btn-fill { background: #007ac7; color: white; }
      .btn-fill:hover { background: #0061a1; }
      .btn-fill:active { transform: scale(0.97); }
      .btn-fill:disabled { opacity: 0.5; cursor: not-allowed; }

      .btn-undo { background: #fef3c7; color: #92400e; }
      .btn-undo:hover { background: #fde68a; }

      .btn-close { background: #f1f5f9; color: #475569; flex: 0; padding: 9px 12px; }
      .btn-close:hover { background: #e2e8f0; }

      .btn-done { background: #f1f5f9; color: #475569; }
      .btn-done:hover { background: #e2e8f0; }

      /* ===== FAB Button ===== */
      .fab-button {
        width: 52px;
        height: 52px;
        border-radius: 16px;
        background: linear-gradient(135deg, #007ac7 0%, #0061a1 100%);
        color: white;
        border: none;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 8px 24px -4px rgba(0, 122, 199, 0.4), 0 4px 8px -2px rgba(0,0,0,0.1);
        transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        pointer-events: auto;
        position: relative;
      }

      .fab-button:hover {
        transform: scale(1.06);
        box-shadow: 0 12px 32px -4px rgba(0, 122, 199, 0.5), 0 4px 12px -2px rgba(0,0,0,0.12);
      }

      .fab-button:active { transform: scale(0.95); }

      .fab-button.filling { animation: breathe 1.5s ease infinite; }
      .fab-button.done {
        background: linear-gradient(135deg, #16a34a 0%, #15803d 100%);
        box-shadow: 0 8px 24px -4px rgba(22, 163, 74, 0.4);
      }

      .fab-button .badge {
        position: absolute;
        top: -4px;
        right: -4px;
        min-width: 20px;
        height: 20px;
        border-radius: 10px;
        background: #16a34a;
        color: white;
        font-size: 10px;
        font-weight: 700;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0 5px;
        border: 2px solid white;
      }

      @keyframes breathe {
        0%, 100% { box-shadow: 0 8px 24px -4px rgba(0, 122, 199, 0.4); }
        50% { box-shadow: 0 8px 32px -2px rgba(0, 122, 199, 0.6); }
      }

      /* ===== Tooltip ===== */
      .tooltip {
        position: absolute;
        right: 62px;
        top: 50%;
        transform: translateY(-50%);
        background: #0f172a;
        color: white;
        padding: 6px 12px;
        border-radius: 8px;
        font-size: 11px;
        font-weight: 500;
        white-space: nowrap;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.15s;
      }

      .fab-button:hover .tooltip { opacity: 1; }

      .tooltip::after {
        content: '';
        position: absolute;
        right: -5px;
        top: 50%;
        transform: translateY(-50%);
        border-left: 5px solid #0f172a;
        border-top: 4px solid transparent;
        border-bottom: 4px solid transparent;
      }

      /* ===== No Profile Warning ===== */
      .no-profile {
        text-align: center;
        padding: 20px;
      }

      .no-profile p { font-size: 12px; color: #64748b; margin-bottom: 12px; }
      .no-profile .icon { font-size: 24px; margin-bottom: 8px; }
    `;
    this.shadow.appendChild(style);
  }

  private render() {
    const style = this.shadow.querySelector('style');
    this.shadow.innerHTML = '';
    if (style) this.shadow.appendChild(style);

    const wrapper = document.createElement('div');
    wrapper.className = 'fab-wrapper';

    // Panel
    const panel = document.createElement('div');
    panel.className = `panel ${this.panelOpen ? '' : 'hidden'}`;
    panel.id = 'panel';
    wrapper.appendChild(panel);

    // FAB button
    const fabBtn = document.createElement('button');
    fabBtn.className = `fab-button ${this.state === 'filling' ? 'filling' : ''} ${this.state === 'done' ? 'done' : ''}`;
    fabBtn.id = 'fab-btn';
    fabBtn.innerHTML = `
      <span class="tooltip">AutoApply · ${this.detectionResult?.fields.length || 0} fields</span>
      ${this.getFabIcon()}
      ${this.detectionResult ? `<span class="badge">${this.detectionResult.fields.length}</span>` : ''}
    `;
    wrapper.appendChild(fabBtn);

    this.shadow.appendChild(wrapper);
    this.attachEvents(wrapper);

    if (this.panelOpen) {
      this.renderPanelContent(panel);
    }
  }

  private getFabIcon(): string {
    if (this.state === 'done') {
      return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
    }
    if (this.state === 'filling') {
      return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4m0 12v4m-6-10H2m20 0h-4M4.93 4.93l2.83 2.83m8.48 8.48l2.83 2.83M4.93 19.07l2.83-2.83m8.48-8.48l2.83-2.83"/></svg>`;
    }
    return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
  }

  private attachEvents(wrapper: HTMLElement) {
    const fab = wrapper.querySelector('#fab-btn') as HTMLButtonElement;
    const panel = wrapper.querySelector('#panel') as HTMLElement;

    if (fab) {
      fab.addEventListener('click', () => {
        this.panelOpen = !this.panelOpen;
        if (this.panelOpen) {
          panel.classList.remove('hidden');
          this.renderPanelContent(panel);
        } else {
          panel.classList.add('hidden');
        }
      });
    }
  }

  private renderPanelContent(panel: HTMLElement) {
    if (!this.detectionResult) {
      panel.innerHTML = `
        <div class="panel-header">
          <h3>AutoApply</h3>
        </div>
        <div class="panel-body">
          <div class="no-profile">
            <div class="icon">🔍</div>
            <p>No application form detected on this page.</p>
          </div>
        </div>
      `;
      return;
    }

    const fields = this.detectionResult.fields;
    const fieldListHTML = fields.map((f) => `
      <li class="field-item" data-field-type="${f.fieldType}">
        <div class="field-icon pending">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="4"/></svg>
        </div>
        <div class="field-info">
          <div class="field-label">${this.escapeHTML(f.label || f.fieldType)}</div>
          <div class="field-value">${f.fieldType} · ${Math.round(f.confidence * 100)}% match</div>
        </div>
      </li>
    `).join('');

    panel.innerHTML = `
      <div class="panel-header">
        <h3>${fields.length} fields detected</h3>
        <span class="platform-badge">${this.detectionResult.platform}</span>
      </div>
      <div class="panel-body">
        <ul class="field-list" id="field-list">${fieldListHTML}</ul>
      </div>
      <div class="panel-footer">
        <button class="btn btn-close" id="close-btn">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
        <button class="btn btn-fill" id="fill-btn">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
          Fill All Fields
        </button>
      </div>
    `;

    const closeBtn = panel.querySelector('#close-btn');
    closeBtn?.addEventListener('click', () => {
      panel.classList.add('hidden');
      this.panelOpen = false;
    });

    const fillBtn = panel.querySelector('#fill-btn');
    fillBtn?.addEventListener('click', () => {
      if (this.onFillClick) {
        this.state = 'filling';
        this.render();
        this.onFillClick();
      }
    });
  }

  /**
   * Update progress during filling
   */
  updateProgress(filled: number, total: number, currentLabel: string) {
    const panel = this.shadow.querySelector('#panel') as HTMLElement;
    if (!panel) return;

    // Update the panel body with progress
    const body = panel.querySelector('.panel-body');
    if (body) {
      const percent = Math.round((filled / total) * 100);
      body.innerHTML = `
        <div style="text-align: center; padding: 16px 0;">
          <p style="font-size: 13px; font-weight: 600; color: #0f172a; margin-bottom: 4px;">
            Filling fields...
          </p>
          <p style="font-size: 11px; color: #64748b; margin-bottom: 12px;">
            ${currentLabel}
          </p>
          <div class="progress-bar">
            <div class="progress-fill" style="width: ${percent}%"></div>
          </div>
          <p style="font-size: 11px; color: #94a3b8; margin-top: 8px;">
            ${filled}/${total} fields
          </p>
        </div>
      `;
    }
  }

  /**
   * Show results after filling
   */
  showResults(results: FillResult[]) {
    this.state = 'done';
    const successCount = results.filter((r) => r.success).length;
    const totalCount = results.length;

    const panel = this.shadow.querySelector('#panel') as HTMLElement;
    if (!panel) {
      this.render();
      return;
    }

    const fieldListHTML = results.map((r) => `
      <li class="field-item ${r.success ? 'success' : 'failed'}">
        <div class="field-icon ${r.success ? 'success' : 'failed'}">
          ${r.success
            ? `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>`
            : `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`
          }
        </div>
        <div class="field-info">
          <div class="field-label">${this.escapeHTML(r.field.label || r.field.fieldType)}</div>
          <div class="field-value">${r.success ? this.truncate(r.value, 35) : (r.method === 'file-skip' ? 'Handled separately' : 'Could not fill')}</div>
        </div>
      </li>
    `).join('');

    const isFullSuccess = successCount === totalCount;
    const summaryClass = isFullSuccess ? 'success' : successCount > 0 ? 'partial' : 'error';
    const summaryIcon = isFullSuccess
      ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>`
      : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;

    panel.innerHTML = `
      <div class="panel-header">
        <h3>Fill Complete</h3>
        <span class="platform-badge">${this.detectionResult?.platform || ''}</span>
      </div>
      <div class="panel-body">
        <ul class="field-list">${fieldListHTML}</ul>
        <div class="summary ${summaryClass}">
          ${summaryIcon}
          ${successCount}/${totalCount} fields filled ${isFullSuccess ? 'successfully' : ''}
        </div>
      </div>
      <div class="panel-footer">
        ${this.onUndoClick ? `<button class="btn btn-undo" id="undo-btn">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
          Undo
        </button>` : ''}
        <button class="btn btn-done" id="done-btn">Done</button>
      </div>
    `;

    const doneBtn = panel.querySelector('#done-btn');
    doneBtn?.addEventListener('click', () => {
      panel.classList.add('hidden');
      this.panelOpen = false;
    });

    const undoBtn = panel.querySelector('#undo-btn');
    undoBtn?.addEventListener('click', () => {
      if (this.onUndoClick) {
        this.onUndoClick();
        this.state = 'ready';
        panel.classList.add('hidden');
        this.panelOpen = false;
        this.render();
      }
    });

    // Update FAB button
    this.render();
    // Re-show panel after render
    const newPanel = this.shadow.querySelector('#panel') as HTMLElement;
    if (newPanel) {
      newPanel.classList.remove('hidden');
      newPanel.innerHTML = panel.innerHTML;
      // Re-attach events
      const newDoneBtn = newPanel.querySelector('#done-btn');
      newDoneBtn?.addEventListener('click', () => {
        newPanel.classList.add('hidden');
        this.panelOpen = false;
      });
      const newUndoBtn = newPanel.querySelector('#undo-btn');
      newUndoBtn?.addEventListener('click', () => {
        if (this.onUndoClick) {
          this.onUndoClick();
          this.state = 'ready';
          newPanel.classList.add('hidden');
          this.panelOpen = false;
          this.render();
        }
      });
    }
  }

  /**
   * Show a "no profile" error
   */
  showNoProfileError() {
    const panel = this.shadow.querySelector('#panel') as HTMLElement;
    if (!panel) return;

    panel.classList.remove('hidden');
    this.panelOpen = true;
    panel.innerHTML = `
      <div class="panel-header">
        <h3>Setup Required</h3>
      </div>
      <div class="panel-body">
        <div class="no-profile">
          <div class="icon">👤</div>
          <p>Set up your profile first by clicking the AutoApply extension icon in your toolbar.</p>
        </div>
      </div>
      <div class="panel-footer">
        <button class="btn btn-done" id="close-error">Got it</button>
      </div>
    `;

    panel.querySelector('#close-error')?.addEventListener('click', () => {
      panel.classList.add('hidden');
      this.panelOpen = false;
    });
  }

  setDetection(result: DetectionResult) {
    this.detectionResult = result;
    this.state = 'ready';
    this.render();
  }

  onFill(callback: () => void) {
    this.onFillClick = callback;
  }

  onUndo(callback: () => void) {
    this.onUndoClick = callback;
  }

  destroy() {
    this.container.remove();
  }

  private escapeHTML(str: string): string {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  private truncate(str: string, max: number): string {
    return str.length > max ? str.substring(0, max) + '...' : str;
  }
}
