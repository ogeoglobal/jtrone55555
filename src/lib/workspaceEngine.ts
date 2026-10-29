import { DepartmentSide } from '../types/database';

export type WorkspaceOpenMode = 'NEW_TAB' | 'CURRENT_TAB' | 'SPLIT_VIEW' | 'NEW_WINDOW';

export type OverlayDismissalCategory =
  | 'POPOVER' // Closes on outside click, Escape, and trigger toggle; non-modal (no full-screen backdrop)
  | 'CONFIRM_DIALOG' // Never closes on outside click or Escape; requires explicit Confirm or Cancel
  | 'EDITOR_PANEL' // Remains open on outside click; if dirty, prompts Save / Discard / Continue on Close or Escape
  | 'TRANSACTION_FORM'; // Preserved across tab switches; warns before closing tab if dirty

export interface ModuleViewBinding {
  moduleKey: string;
  defaultLabel: string;
  group: 'WMS' | 'INVENTORY' | 'PRODUCTION' | 'QC' | 'PLATFORM & ACCESS';
  side?: DepartmentSide;
  viewId?: string;
  dashboardId?: string;
  tableName?: string;
}

export const CORE_MODULE_VIEW_BINDINGS: Record<string, ModuleViewBinding> = {
  'find-product': {
    moduleKey: 'find-product',
    defaultLabel: 'Find Product',
    group: 'WMS',
    side: 'WMS',
    viewId: 'VIEW-FIND-PRODUCT',
    dashboardId: 'find_product',
    tableName: 'wms',
  },
  'fg-dispatch': {
    moduleKey: 'fg-dispatch',
    defaultLabel: 'FG Dispatch',
    group: 'WMS',
    side: 'WMS',
    viewId: 'VIEW-FG-DISPATCH',
    dashboardId: 'fg_dispatch',
    tableName: 'GFG_DISPATCH',
  },
  'fg-receipt': {
    moduleKey: 'fg-receipt',
    defaultLabel: 'FG Receipt',
    group: 'WMS',
    side: 'WMS',
    viewId: 'VIEW-FG-RECEIPT',
    dashboardId: 'fg_receipt',
    tableName: 'JOB_RECEIPT',
  },
  'bin-transfer': {
    moduleKey: 'bin-transfer',
    defaultLabel: 'Bin Transfer',
    group: 'WMS',
    side: 'WMS',
    viewId: 'VIEW-BIN-TRANSFER',
    dashboardId: 'bin_transfer',
    tableName: 'BIN_TRANSFER',
  },
  'material-issue': {
    moduleKey: 'material-issue',
    defaultLabel: 'Material Issue & Return',
    group: 'INVENTORY',
    side: 'INVENTORY',
    viewId: 'VIEW-MAT-FORM',
    dashboardId: 'material_issue',
    tableName: 'material_issue',
  },
  'wip-to-wip': {
    moduleKey: 'wip-to-wip',
    defaultLabel: 'WIP-to-WIP Transfer',
    group: 'INVENTORY',
    side: 'INVENTORY',
    viewId: 'VIEW-WIP-TRANSFER',
    dashboardId: 'wip_transfer',
    tableName: 'wip',
  },
  'stock-receipt': {
    moduleKey: 'stock-receipt',
    defaultLabel: 'Stock Receipt',
    group: 'INVENTORY',
    side: 'INVENTORY',
    viewId: 'VIEW-STOCK-RECEIPT',
    dashboardId: 'stock_receipt',
    tableName: 'wms',
  },
  'production-entry': {
    moduleKey: 'production-entry',
    defaultLabel: 'Production Entry',
    group: 'PRODUCTION',
    side: 'PRODUCTION',
    viewId: 'VIEW-PRODUCTION-ENTRY',
    dashboardId: 'production_entry',
    tableName: 'production_entry',
  },
  'production-summary': {
    moduleKey: 'production-summary',
    defaultLabel: 'Production Summary',
    group: 'PRODUCTION',
    side: 'PRODUCTION',
    viewId: 'VIEW-PRODUCTION-SUMMARY',
    dashboardId: 'production_summary',
    tableName: 'production_entry',
  },
  'mismatch-report': {
    moduleKey: 'mismatch-report',
    defaultLabel: 'Mismatch Report',
    group: 'PRODUCTION',
    side: 'PRODUCTION',
    viewId: 'VIEW-MISMATCH-REPORT',
    dashboardId: 'mismatch_report',
    tableName: 'Mismatch_Report',
  },
  'qc-spec': {
    moduleKey: 'qc-spec',
    defaultLabel: 'QC Spec Entry',
    group: 'QC',
    side: 'QC',
    viewId: 'VIEW-QC-SPEC',
    dashboardId: 'qc_spec',
    tableName: 'QC_DATA',
  },
  'app-studio': {
    moduleKey: 'app-studio',
    defaultLabel: 'AppSheet Studio',
    group: 'PLATFORM & ACCESS',
  },
  'db-explorer': {
    moduleKey: 'db-explorer',
    defaultLabel: 'Database Explorer',
    group: 'PLATFORM & ACCESS',
    tableName: 'product_master',
  },
  'role-access': {
    moduleKey: 'role-access',
    defaultLabel: 'Role & Access',
    group: 'PLATFORM & ACCESS',
  },
  'approval-master': {
    moduleKey: 'approval-master',
    defaultLabel: 'Approval Master',
    group: 'PLATFORM & ACCESS',
  },
};

export interface WorkspaceTabItem {
  tabId: string;
  moduleKey: string;
  label: string;
  group: string;
  side?: DepartmentSide;
  viewId?: string;
  tableName?: string;
  isDirty?: boolean;
  prefill?: Record<string, string | number> | null;
}

export interface WorkspaceState {
  tabs: WorkspaceTabItem[];
  activeTabId: string;
  splitTabId: string | null;
  defaultOpenMode: WorkspaceOpenMode;
  pinnedModules: string[];
}

export function resolveModuleBinding(moduleKey: string): ModuleViewBinding {
  if (CORE_MODULE_VIEW_BINDINGS[moduleKey]) {
    return CORE_MODULE_VIEW_BINDINGS[moduleKey];
  }
  if (moduleKey.startsWith('dynview:')) {
    const viewId = moduleKey.replace('dynview:', '');
    return {
      moduleKey,
      defaultLabel: viewId,
      group: 'WMS',
      viewId,
    };
  }
  return {
    moduleKey,
    defaultLabel: moduleKey,
    group: 'WMS',
  };
}

export function createInitialWorkspaceState(initialModuleKey = 'find-product'): WorkspaceState {
  const binding = resolveModuleBinding(initialModuleKey);
  const firstTab: WorkspaceTabItem = {
    tabId: `tab-${initialModuleKey}`,
    moduleKey: initialModuleKey,
    label: binding.defaultLabel,
    group: binding.group,
    side: binding.side,
    viewId: binding.viewId,
    tableName: binding.tableName,
    isDirty: false,
  };
  return {
    tabs: [firstTab],
    activeTabId: firstTab.tabId,
    splitTabId: null,
    defaultOpenMode: 'NEW_TAB',
    pinnedModules: ['production-entry', 'production-summary', 'find-product'],
  };
}

/**
 * Opens a module in the workspace according to the requested open mode:
 * - NEW_TAB: Reuses an existing tab for that moduleKey if already open, or appends a new tab.
 * - CURRENT_TAB: Replaces the currently active tab's module (if not dirty) or switches to existing tab.
 * - SPLIT_VIEW: Opens the module in the secondary split-view pane alongside the active tab.
 */
export function openModuleInWorkspace(
  state: WorkspaceState,
  moduleKey: string,
  options?: {
    mode?: WorkspaceOpenMode;
    label?: string;
    group?: string;
    side?: DepartmentSide;
    viewId?: string;
    tableName?: string;
    prefill?: Record<string, string | number> | null;
  }
): WorkspaceState {
  const mode = options?.mode || state.defaultOpenMode;
  const binding = resolveModuleBinding(moduleKey);
  const resolvedLabel = options?.label || binding.defaultLabel;
  const resolvedGroup = options?.group || binding.group;
  const resolvedSide = options?.side ?? binding.side;
  const resolvedViewId = options?.viewId ?? binding.viewId;
  const resolvedTableName = options?.tableName ?? binding.tableName;

  // Check if a tab for this moduleKey already exists
  const existingTab = state.tabs.find((t) => t.moduleKey === moduleKey);

  if (mode === 'SPLIT_VIEW') {
    let targetTab = existingTab;
    let nextTabs = state.tabs;
    if (!targetTab) {
      targetTab = {
        tabId: `tab-${moduleKey}`,
        moduleKey,
        label: resolvedLabel,
        group: resolvedGroup,
        side: resolvedSide,
        viewId: resolvedViewId,
        tableName: resolvedTableName,
        isDirty: false,
        prefill: options?.prefill || null,
      };
      nextTabs = [...state.tabs, targetTab];
    } else if (options?.prefill) {
      nextTabs = state.tabs.map((t) =>
        t.tabId === targetTab!.tabId ? { ...t, prefill: options.prefill } : t
      );
    }

    return {
      ...state,
      tabs: nextTabs,
      splitTabId:
        targetTab.tabId === state.activeTabId ? state.splitTabId : targetTab.tabId,
    };
  }

  if (existingTab) {
    const nextTabs = state.tabs.map((t) =>
      t.tabId === existingTab.tabId
        ? {
            ...t,
            label: resolvedLabel,
            prefill: options?.prefill !== undefined ? options.prefill : t.prefill,
          }
        : t
    );
    return {
      ...state,
      tabs: nextTabs,
      activeTabId: existingTab.tabId,
    };
  }

  const newTab: WorkspaceTabItem = {
    tabId: `tab-${moduleKey}`,
    moduleKey,
    label: resolvedLabel,
    group: resolvedGroup,
    side: resolvedSide,
    viewId: resolvedViewId,
    tableName: resolvedTableName,
    isDirty: false,
    prefill: options?.prefill || null,
  };

  if (mode === 'CURRENT_TAB' && state.tabs.length > 0) {
    const activeTab = state.tabs.find((t) => t.tabId === state.activeTabId);
    // If active tab has unsaved changes, open in a new tab instead of overwriting work
    if (activeTab && !activeTab.isDirty) {
      const nextTabs = state.tabs.map((t) =>
        t.tabId === state.activeTabId ? newTab : t
      );
      return {
        ...state,
        tabs: nextTabs,
        activeTabId: newTab.tabId,
        splitTabId:
          state.splitTabId === state.activeTabId ? null : state.splitTabId,
      };
    }
  }

  return {
    ...state,
    tabs: [...state.tabs, newTab],
    activeTabId: newTab.tabId,
  };
}

/**
 * Attempts to close a tab. If the tab is dirty and force=false, returns requiresConfirmation: true
 * without closing the tab.
 */
export function closeWorkspaceTab(
  state: WorkspaceState,
  tabIdToClose: string,
  force = false
): {
  nextState: WorkspaceState;
  requiresConfirmation: boolean;
  closedTab?: WorkspaceTabItem;
} {
  const target = state.tabs.find((t) => t.tabId === tabIdToClose);
  if (!target) {
    return { nextState: state, requiresConfirmation: false };
  }

  if (target.isDirty && !force) {
    return {
      nextState: state,
      requiresConfirmation: true,
      closedTab: target,
    };
  }

  const remaining = state.tabs.filter((t) => t.tabId !== tabIdToClose);
  if (remaining.length === 0) {
    const fallback = createInitialWorkspaceState('find-product');
    return {
      nextState: {
        ...state,
        tabs: fallback.tabs,
        activeTabId: fallback.activeTabId,
        splitTabId: null,
      },
      requiresConfirmation: false,
      closedTab: target,
    };
  }

  const nextActiveId =
    state.activeTabId === tabIdToClose
      ? remaining[remaining.length - 1].tabId
      : state.activeTabId;
  const nextSplitId =
    state.splitTabId === tabIdToClose || state.splitTabId === nextActiveId
      ? null
      : state.splitTabId;

  return {
    nextState: {
      ...state,
      tabs: remaining,
      activeTabId: nextActiveId,
      splitTabId: nextSplitId,
    },
    requiresConfirmation: false,
    closedTab: target,
  };
}

export function closeOtherWorkspaceTabs(
  state: WorkspaceState,
  keepTabId: string
): WorkspaceState {
  const kept = state.tabs.filter((t) => t.tabId === keepTabId || t.isDirty);
  if (kept.length === 0) return state;
  return {
    ...state,
    tabs: kept,
    activeTabId: keepTabId,
    splitTabId: null,
  };
}

export function setTabDirtyState(
  state: WorkspaceState,
  moduleKey: string,
  isDirty: boolean
): WorkspaceState {
  let changed = false;
  const nextTabs = state.tabs.map((t) => {
    if (t.moduleKey === moduleKey && Boolean(t.isDirty) !== isDirty) {
      changed = true;
      return { ...t, isDirty };
    }
    return t;
  });
  return changed ? { ...state, tabs: nextTabs } : state;
}

export function togglePinnedModule(
  state: WorkspaceState,
  moduleKey: string
): WorkspaceState {
  const exists = state.pinnedModules.includes(moduleKey);
  const nextPinned = exists
    ? state.pinnedModules.filter((m) => m !== moduleKey)
    : [...state.pinnedModules, moduleKey];
  return {
    ...state,
    pinnedModules: nextPinned,
  };
}

/**
 * Evaluates whether an overlay should dismiss given an interaction event.
 * Enforces Section 2 rules:
 * - POPOVER: dismisses on outside click or Escape.
 * - CONFIRM_DIALOG: never dismisses on outside click or Escape.
 * - EDITOR_PANEL: never dismisses on outside click; on Escape or explicit close, requires confirmation if dirty.
 */
export function evaluateOverlayDismissal(
  category: OverlayDismissalCategory,
  trigger: 'OUTSIDE_CLICK' | 'ESCAPE_KEY' | 'CLOSE_BUTTON',
  isDirty = false
): {
  shouldCloseImmediately: boolean;
  shouldPromptUnsaved: boolean;
} {
  if (category === 'POPOVER') {
    return { shouldCloseImmediately: true, shouldPromptUnsaved: false };
  }

  if (category === 'CONFIRM_DIALOG') {
    if (trigger === 'OUTSIDE_CLICK' || trigger === 'ESCAPE_KEY') {
      return { shouldCloseImmediately: false, shouldPromptUnsaved: false };
    }
    return { shouldCloseImmediately: true, shouldPromptUnsaved: false };
  }

  if (category === 'EDITOR_PANEL' || category === 'TRANSACTION_FORM') {
    if (trigger === 'OUTSIDE_CLICK') {
      return { shouldCloseImmediately: false, shouldPromptUnsaved: false };
    }
    if (isDirty) {
      return { shouldCloseImmediately: false, shouldPromptUnsaved: true };
    }
    return { shouldCloseImmediately: true, shouldPromptUnsaved: false };
  }

  return { shouldCloseImmediately: true, shouldPromptUnsaved: false };
}
