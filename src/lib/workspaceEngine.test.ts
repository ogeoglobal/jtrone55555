import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialWorkspaceState,
  openModuleInWorkspace,
  closeWorkspaceTab,
  setTabDirtyState,
  evaluateOverlayDismissal,
  resolveModuleBinding,
} from './workspaceEngine';

describe('Workspace Engine & Overlay Dismissal Policies', () => {
  it('opens modules in new tabs without duplicating existing tabs', () => {
    let state = createInitialWorkspaceState('find-product');
    assert.equal(state.tabs.length, 1);

    state = openModuleInWorkspace(state, 'production-entry', { mode: 'NEW_TAB' });
    assert.equal(state.tabs.length, 2);
    assert.equal(state.activeTabId, 'tab-production-entry');

    state = openModuleInWorkspace(state, 'production-summary', { mode: 'NEW_TAB' });
    assert.equal(state.tabs.length, 3);
    assert.equal(state.activeTabId, 'tab-production-summary');

    // Clicking an already-open module switches to it instead of duplicating
    state = openModuleInWorkspace(state, 'production-entry', { mode: 'NEW_TAB' });
    assert.equal(state.tabs.length, 3);
    assert.equal(state.activeTabId, 'tab-production-entry');
  });

  it('supports side-by-side split view without losing primary active tab', () => {
    let state = createInitialWorkspaceState('production-entry');
    state = openModuleInWorkspace(state, 'production-summary', { mode: 'SPLIT_VIEW' });

    assert.equal(state.activeTabId, 'tab-production-entry');
    assert.equal(state.splitTabId, 'tab-production-summary');
    assert.equal(state.tabs.length, 2);
  });

  it('protects dirty tabs with unsaved changes from accidental closure', () => {
    let state = createInitialWorkspaceState('production-entry');
    state = openModuleInWorkspace(state, 'production-summary', { mode: 'NEW_TAB' });
    state = setTabDirtyState(state, 'production-entry', true);

    const attempt = closeWorkspaceTab(state, 'tab-production-entry', false);
    assert.equal(attempt.requiresConfirmation, true);
    assert.equal(attempt.nextState.tabs.length, 2);

    const forced = closeWorkspaceTab(state, 'tab-production-entry', true);
    assert.equal(forced.requiresConfirmation, false);
    assert.equal(forced.nextState.tabs.length, 1);
    assert.equal(forced.nextState.activeTabId, 'tab-production-summary');
  });

  it('maps every ERP screen to its exact Studio View ID and physical database table', () => {
    const prodEntry = resolveModuleBinding('production-entry');
    assert.equal(prodEntry.viewId, 'VIEW-PRODUCTION-ENTRY');
    assert.equal(prodEntry.tableName, 'production_entry');

    const prodSummary = resolveModuleBinding('production-summary');
    assert.equal(prodSummary.viewId, 'VIEW-PRODUCTION-SUMMARY');
    assert.equal(prodSummary.tableName, 'production_entry');

    const matIssue = resolveModuleBinding('material-issue');
    assert.equal(matIssue.viewId, 'VIEW-MAT-FORM');
    assert.equal(matIssue.tableName, 'material_issue');
  });

  it('enforces distinct dismissal rules for popovers, confirm dialogs, and editors', () => {
    // Popover closes on outside click and Escape
    assert.deepEqual(evaluateOverlayDismissal('POPOVER', 'OUTSIDE_CLICK'), {
      shouldCloseImmediately: true,
      shouldPromptUnsaved: false,
    });
    assert.deepEqual(evaluateOverlayDismissal('POPOVER', 'ESCAPE_KEY'), {
      shouldCloseImmediately: true,
      shouldPromptUnsaved: false,
    });

    // Confirmation dialog never closes on outside click or Escape
    assert.deepEqual(evaluateOverlayDismissal('CONFIRM_DIALOG', 'OUTSIDE_CLICK'), {
      shouldCloseImmediately: false,
      shouldPromptUnsaved: false,
    });
    assert.deepEqual(evaluateOverlayDismissal('CONFIRM_DIALOG', 'ESCAPE_KEY'), {
      shouldCloseImmediately: false,
      shouldPromptUnsaved: false,
    });

    // Editor panel never closes on outside click, and prompts when dirty on close/Escape
    assert.deepEqual(evaluateOverlayDismissal('EDITOR_PANEL', 'OUTSIDE_CLICK', true), {
      shouldCloseImmediately: false,
      shouldPromptUnsaved: false,
    });
    assert.deepEqual(evaluateOverlayDismissal('EDITOR_PANEL', 'CLOSE_BUTTON', true), {
      shouldCloseImmediately: false,
      shouldPromptUnsaved: true,
    });
    assert.deepEqual(evaluateOverlayDismissal('EDITOR_PANEL', 'CLOSE_BUTTON', false), {
      shouldCloseImmediately: true,
      shouldPromptUnsaved: false,
    });
  });
});
