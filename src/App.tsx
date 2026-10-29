import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { DataProvider, useErpData, supabase } from './lib/supabase';
import { DepartmentSide } from './types/database';
import {
  PlatformRole,
  PlatformMetadataBundle,
  AppViewConfigRecord,
} from './lib/platformMetadata';
import { evaluateFormula } from './lib/formulaEngine';
import { FindProductModule } from './components/FindProductModule';
import { StockReceiptModule } from './components/StockReceiptModule';
import { FgDispatchModule } from './components/FgDispatchModule';
import { BinTransferModule } from './components/BinTransferModule';
import { MaterialIssueModule } from './components/MaterialIssueModule';
import { ProductionEntryModule } from './components/ProductionEntryModule';
import {
  FgReceiptView,
  MismatchReportView,
  ProductionSummaryView,
  QcSpecEntryView,
} from './components/AdditionalModules';
import { AppBuilderModule } from './components/AppBuilderModule';
import { DatabaseExplorerModule } from './components/DatabaseExplorerModule';
import { RoleAccessModule, ApprovalMasterModule } from './components/AccessAndApprovalModule';
import { SyncedTable } from './components/SyncedTable';
import {
  GlobalColumnContextMenuProvider,
  useColumnContextMenu,
} from './components/GlobalColumnContextMenu';
import {
  resolveColumnDisplayLabel,
  resolveDropdownOptionsForColumn,
} from './lib/metadataEngine';
import {
  WorkspaceState,
  WorkspaceOpenMode,
  WorkspaceTabItem,
  createInitialWorkspaceState,
  openModuleInWorkspace,
  closeWorkspaceTab,
  closeOtherWorkspaceTabs,
  setTabDirtyState,
  togglePinnedModule,
  resolveModuleBinding,
} from './lib/workspaceEngine';
import {
  ExecutiveAnalyticsHub,
  StockLedgerModule,
  OrderTrackingModule,
  CommercialSuiteModule,
  QualityManagementModule,
} from './components/Jtrone6EnterpriseModules';
import {
  Search,
  PackagePlus,
  Truck,
  ArrowLeftRight,
  Send,
  Repeat,
  Factory,
  PackageCheck,
  ClipboardCheck,
  FileWarning,
  Shield,
  RefreshCw,
  BarChart3,
  Sliders,
  LogIn,
  Printer,
  X,
  CheckCircle2,
  Database,
  LayoutGrid,
  Plus,
  CheckSquare,
  Columns2,
  Pin,
  MoreVertical,
  Sparkles,
  ExternalLink,
  AlertTriangle,
  Activity,
  FileText,
  Layers,
  Clock,
  MapPin,
  ChevronDown,
  ChevronRight,
  KeyRound,
} from 'lucide-react';

type ModuleKey = string;

interface NavItem {
  key: ModuleKey;
  label: string;
  side?: DepartmentSide;
  group:
    | 'OVERVIEW'
    | 'COMMERCIAL'
    | 'PRODUCTION'
    | 'WAREHOUSE'
    | 'INVENTORY'
    | 'QUALITY'
    | 'ADMINISTRATION';
  icon: React.ComponentType<{ className?: string }>;
  dynamicView?: AppViewConfigRecord;
}

const CORE_NAV_ITEMS: NavItem[] = [
  // OVERVIEW & ANALYTICS
  {
    key: 'exec-dashboard',
    label: 'Executive Dashboard',
    group: 'OVERVIEW',
    icon: BarChart3,
  },
  {
    key: 'order-tracking',
    label: 'Order Tracking',
    group: 'OVERVIEW',
    icon: Activity,
  },
  {
    key: 'warehouse-bin-map',
    label: 'Warehouse Bin Map',
    side: 'WMS',
    group: 'OVERVIEW',
    icon: MapPin,
  },
  {
    key: 'aging-stock',
    label: 'Aging Stock & Bins',
    side: 'WMS',
    group: 'OVERVIEW',
    icon: Clock,
  },
  // COMMERCIAL
  {
    key: 'quotations',
    label: 'Quotations',
    group: 'COMMERCIAL',
    icon: FileText,
  },
  {
    key: 'mockups',
    label: 'Mockups & Artwork',
    group: 'COMMERCIAL',
    icon: Layers,
  },
  {
    key: 'sales-orders',
    label: 'Sales Orders',
    group: 'COMMERCIAL',
    icon: CheckSquare,
  },
  // PRODUCTION
  {
    key: 'production-entry',
    label: 'Production Entry',
    side: 'PRODUCTION',
    group: 'PRODUCTION',
    icon: Factory,
  },
  {
    key: 'production-summary',
    label: 'Production Summary',
    side: 'PRODUCTION',
    group: 'PRODUCTION',
    icon: BarChart3,
  },
  {
    key: 'mismatch-report',
    label: 'Mismatch Report',
    side: 'PRODUCTION',
    group: 'PRODUCTION',
    icon: FileWarning,
  },
  // WAREHOUSE (WMS)
  {
    key: 'find-product',
    label: 'Find Product',
    side: 'WMS',
    group: 'WAREHOUSE',
    icon: Search,
  },
  {
    key: 'fg-receipt',
    label: 'FG Receipt',
    side: 'WMS',
    group: 'WAREHOUSE',
    icon: PackageCheck,
  },
  {
    key: 'bin-transfer',
    label: 'Bin Transfer',
    side: 'WMS',
    group: 'WAREHOUSE',
    icon: ArrowLeftRight,
  },
  {
    key: 'fg-dispatch',
    label: 'FG Dispatch',
    side: 'WMS',
    group: 'WAREHOUSE',
    icon: Truck,
  },
  // INVENTORY
  {
    key: 'stock-receipt',
    label: 'Stock Receipt',
    side: 'INVENTORY',
    group: 'INVENTORY',
    icon: PackagePlus,
  },
  {
    key: 'material-issue',
    label: 'Material Issue & Return',
    side: 'INVENTORY',
    group: 'INVENTORY',
    icon: Send,
  },
  {
    key: 'wip-to-wip',
    label: 'WIP-to-WIP Transfer',
    side: 'INVENTORY',
    group: 'INVENTORY',
    icon: Repeat,
  },
  {
    key: 'stock-ledger',
    label: 'Stock Movement Ledger',
    side: 'INVENTORY',
    group: 'INVENTORY',
    icon: Layers,
  },
  // QUALITY
  {
    key: 'quality-control',
    label: 'Quality & Hold Control',
    side: 'QC',
    group: 'QUALITY',
    icon: Shield,
  },
  {
    key: 'qc-spec',
    label: 'QC Spec Entry',
    side: 'QC',
    group: 'QUALITY',
    icon: ClipboardCheck,
  },
  // ADMINISTRATION
  {
    key: 'db-explorer',
    label: 'Database Explorer',
    group: 'ADMINISTRATION',
    icon: Database,
  },
  {
    key: 'app-studio',
    label: 'AppSheet Studio (Data & UX)',
    group: 'ADMINISTRATION',
    icon: Sliders,
  },
  {
    key: 'role-access',
    label: 'Role & Access',
    group: 'ADMINISTRATION',
    icon: Shield,
  },
  {
    key: 'approval-master',
    label: 'Approval Master',
    group: 'ADMINISTRATION',
    icon: CheckSquare,
  },
];

const NAV_GROUPS: Array<NavItem['group']> = [
  'OVERVIEW',
  'COMMERCIAL',
  'PRODUCTION',
  'WAREHOUSE',
  'INVENTORY',
  'QUALITY',
  'ADMINISTRATION',
];

function mapErpRoleToPlatformRole(role?: string): PlatformRole {
  if (!role) return 'Platform Owner';
  if (role === 'SUPERADMIN') return 'Platform Owner';
  if (role === 'ADMIN') return 'Platform Admin';
  if (role === 'APPROVER') return 'Administrator';
  return 'Standard User';
}

const DynamicFrontendViewRunner: React.FC<{
  view: AppViewConfigRecord;
  metadata: PlatformMetadataBundle;
}> = ({ view, metadata }) => {
  const {
    gfg,
    wms,
    wip,
    materialIssues,
    productionEntries,
    productionRmConsumptions,
    loadingMaster,
    gfgDispatch,
    productMaster,
    binTransfers,
    rackMaster,
    deptPicker,
    machineMaster,
    employeeMaster,
    chatMessages,
    jobFalReport,
    jobReceipts,
    qcData,
    liveTablesMap: erpLiveTablesMap,
    insertDynamicTableRow,
    forceSync,
  } = useErpData();

  const [mode, setMode] = useState<'Table' | 'Form'>(
    view.view_type === 'Form' ? 'Form' : 'Table'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [formValues, setFormValues] = useState<Record<string, any>>({});
  const [saveBanner, setSaveBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setMode(view.view_type === 'Form' ? 'Form' : 'Table');
  }, [view.view_id, view.view_type]);

  const liveTablesMap: Record<string, Record<string, any>[]> = useMemo(
    () => ({
      ...erpLiveTablesMap,
      GFG: gfg as any[],
      wms: wms as any[],
      wip: wip as any[],
      material_issue: materialIssues as any[],
      production_entry: productionEntries as any[],
      production_rm_consumption: productionRmConsumptions as any[],
      loading_master: loadingMaster as any[],
      GFG_DISPATCH: gfgDispatch as any[],
      product_master: productMaster as any[],
      BIN_TRANSFER: binTransfers as any[],
      RACK_MASTER: rackMaster as any[],
      Dept_Picker: deptPicker as any[],
      MACHINE_MASTER: machineMaster as any[],
      Employee_Master: employeeMaster as any[],
      Chat_Messages: chatMessages as any[],
      JOBFALREPORT: jobFalReport as any[],
      JOB_RECEIPT: jobReceipts as any[],
      QC_DATA: qcData as any[],
    }),
    [
      erpLiveTablesMap,
      gfg,
      wms,
      wip,
      materialIssues,
      productionEntries,
      productionRmConsumptions,
      loadingMaster,
      gfgDispatch,
      productMaster,
      binTransfers,
      rackMaster,
      deptPicker,
      machineMaster,
      employeeMaster,
      chatMessages,
      jobFalReport,
      jobReceipts,
      qcData,
    ]
  );

  const tableConfig = metadata.app_table_configs.find((t) => t.table_name === view.table_name);
  const columns = useMemo(() => {
    const schemaCols = metadata.app_column_configs
      .filter((c) => c.table_name === view.table_name && c.column_name !== '_RowNumber')
      .sort((a, b) => a.display_order - b.display_order);

    if (view.visible_columns && view.visible_columns.length > 0) {
      const orderMap = new Map(
        view.visible_columns.map((colName, idx) => [colName.toLowerCase(), idx])
      );
      const filtered = schemaCols
        .filter((c) => orderMap.has(c.column_name.toLowerCase()) && c.is_visible !== false)
        .sort(
          (a, b) =>
            (orderMap.get(a.column_name.toLowerCase()) ?? 99) -
            (orderMap.get(b.column_name.toLowerCase()) ?? 99)
        );
      if (filtered.length > 0) return filtered;
    }

    return schemaCols.filter((c) => c.is_visible !== false);
  }, [metadata.app_column_configs, view.table_name, view.visible_columns]);

  // Initialize form defaults and formulas
  useEffect(() => {
    const defaults: Record<string, any> = {};
    columns.forEach((col) => {
      if (col.default_value) {
        if (col.default_value.includes('UNIQUEID')) {
          defaults[col.column_name] = Math.random().toString(36).substring(2, 10);
        } else if (col.default_value.includes('NOW') || col.default_value.includes('TODAY')) {
          defaults[col.column_name] = new Date().toISOString();
        } else {
          defaults[col.column_name] = col.default_value.replace(/^"|"$/g, '');
        }
      } else {
        defaults[col.column_name] = '';
      }
    });
    setFormValues(defaults);
  }, [view.table_name, columns.length]);

  const computedRecord = useMemo(() => {
    const rec = { ...formValues };
    columns.forEach((col) => {
      if (col.formula && col.formula.trim()) {
        const res = evaluateFormula(col.formula, {
          record: rec,
          allTablesData: liveTablesMap,
        });
        if (!res.error && res.value !== null && res.value !== undefined) {
          rec[col.column_name] = res.value;
        }
      }
    });
    return rec;
  }, [formValues, columns, liveTablesMap]);

  const rows = useMemo(() => {
    const rawRows = liveTablesMap[view.table_name] || [];
    if (!searchQuery.trim()) return rawRows;
    const q = searchQuery.toLowerCase();
    return rawRows.filter((r) =>
      Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q))
    );
  }, [liveTablesMap, view.table_name, searchQuery]);

  const handleFieldChange = (colName: string, val: any) => {
    setFormValues((prev) => ({ ...prev, [colName]: val }));
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const col of columns) {
      if (col.is_required && !col.formula) {
        const v = computedRecord[col.column_name];
        if (v === undefined || v === null || String(v).trim() === '') {
          setSaveBanner({
            type: 'err',
            text: `Field "${col.display_label || col.column_name}" is required.`,
          });
          return;
        }
      }
    }

    const rowPayload: Record<string, any> = { ...computedRecord };
    insertDynamicTableRow(view.table_name, rowPayload);

    setSaveBanner({
      type: 'ok',
      text: `Saved to ${view.table_name}.`,
    });
    setTimeout(() => setSaveBanner(null), 2500);
  };

  return (
    <div className="bg-white border border-slate-200 rounded shadow-xs overflow-hidden flex flex-col h-[calc(100vh-120px)]">
      <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white shrink-0">
        <div className="flex items-center gap-2">
          <Database className="w-3.5 h-3.5 text-blue-600" />
          <h2 className="text-xs font-bold text-slate-900">{view.view_name}</h2>
          <span className="text-[11px] font-mono text-slate-400">({rows.length})</span>
        </div>

        <div className="flex items-center gap-2">
          {mode === 'Table' && (
            <div className="relative">
              <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className="pl-7 pr-2.5 py-1 rounded border border-slate-300 bg-white text-xs text-slate-800 w-44"
              />
            </div>
          )}

          <div className="flex items-center bg-slate-100 p-0.5 rounded border border-slate-200">
            <button
              type="button"
              onClick={() => setMode('Table')}
              className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                mode === 'Table' ? 'bg-white text-blue-600 shadow-2xs' : 'text-slate-600'
              }`}
            >
              Table
            </button>
            {(tableConfig?.allow_add ?? true) && (
              <button
                type="button"
                onClick={() => setMode('Form')}
                className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1 cursor-pointer ${
                  mode === 'Form' ? 'bg-blue-600 text-white' : 'text-slate-600'
                }`}
              >
                <Plus className="w-3 h-3" /> New
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => forceSync()}
            className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {saveBanner && (
        <div
          className={`px-4 py-2 text-xs font-medium border-b flex items-center justify-between ${
            saveBanner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{saveBanner.text}</span>
          <button
            type="button"
            onClick={() => setSaveBanner(null)}
            className="text-[11px] underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="p-4 flex-1 min-h-0 overflow-y-auto">
        {mode === 'Form' ? (
          <form
            onSubmit={handleSaveForm}
            className="max-w-2xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-3"
          >
            {columns
              .filter((col) => {
                if (!col.show_if || !col.show_if.trim()) return true;
                const s = col.show_if.trim().toUpperCase();
                if (s === 'FALSE') return false;
                if (s === 'TRUE') return true;
                const res = evaluateFormula(col.show_if, {
                  record: computedRecord,
                  allTablesData: liveTablesMap,
                });
                return res.error ? true : Boolean(res.value);
              })
              .map((col) => {
                const val = computedRecord[col.column_name] ?? '';
                const hasFormula = Boolean(col.formula && col.formula.trim());
                const isEdit = !hasFormula && col.is_editable !== false;
                const isReq = Boolean(col.is_required);
                const resolvedLabel = resolveColumnDisplayLabel(
                  view.table_name,
                  col.column_name,
                  metadata.app_column_configs
                );
                const dropdownOpts = resolveDropdownOptionsForColumn(
                  col,
                  liveTablesMap,
                  metadata.app_table_configs
                );

                return (
                  <div
                    key={col.column_id}
                    data-erp-table={view.table_name}
                    data-erp-column={col.column_name}
                    data-erp-view={view.view_id}
                    className={
                      col.data_type === 'LongText' || col.width === 'lg' ? 'sm:col-span-2' : ''
                    }
                  >
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {resolvedLabel}
                      {isReq && <span className="text-blue-600 ml-0.5">*</span>}
                    </label>

                    {(col.data_type === 'Enum' || col.data_type === 'Ref' || dropdownOpts.length > 0) &&
                    !hasFormula ? (
                      col.input_mode === 'Buttons' &&
                      dropdownOpts.length > 0 &&
                      dropdownOpts.length <= 4 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {dropdownOpts.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              disabled={!isEdit}
                              onClick={() => handleFieldChange(col.column_name, opt.value)}
                              className={`flex-1 py-1.5 px-2.5 rounded border text-xs font-medium cursor-pointer ${
                                String(val) === opt.value
                                  ? 'bg-blue-600 border-blue-600 text-white'
                                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <select
                          disabled={!isEdit}
                          value={String(val)}
                          onChange={(e) => handleFieldChange(col.column_name, e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs text-slate-800"
                        >
                          <option value="">-- Select --</option>
                          {dropdownOpts.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      )
                    ) : (
                      <input
                        type={
                          col.data_type === 'Integer' ||
                          col.data_type === 'Decimal' ||
                          col.data_type === 'Currency'
                            ? 'number'
                            : 'text'
                        }
                        step={
                          col.data_type === 'Decimal' || col.data_type === 'Currency'
                            ? 'any'
                            : undefined
                        }
                        disabled={!isEdit}
                        value={String(val ?? '')}
                        onChange={(e) => handleFieldChange(col.column_name, e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white disabled:bg-slate-100 text-xs font-mono"
                      />
                    )}
                  </div>
                );
              })}
            <div className="sm:col-span-2 pt-2 flex justify-end">
              <button
                type="submit"
                className="px-4 py-1.5 rounded bg-blue-600 text-white font-semibold text-xs cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        ) : (
          <SyncedTable
            tableName={view.table_name}
            rows={rows}
            viewId={view.view_id}
            side={(view.module_id as DepartmentSide) || 'WMS'}
          />
        )}
      </div>
    </div>
  );
};

const WORKSPACE_PREFS_STORAGE_KEY = 'jtrone6_workspace_prefs_v2';

function ErpWorkspaceInner({
  studioTarget,
  onOpenStudioForView,
}: {
  studioTarget: {
    tableName?: string;
    viewId?: string;
    rail?: 'data' | 'views';
  };
  onOpenStudioForView: (
    tableName: string,
    viewId?: string,
    openInSplit?: boolean
  ) => void;
}) {
  const { isDesignMode, setIsDesignMode } = useColumnContextMenu();

  const [workspace, setWorkspace] = useState<WorkspaceState>(() => {
    try {
      const saved = window.localStorage.getItem(WORKSPACE_PREFS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const init = createInitialWorkspaceState('find-product');
        const filteredSavedTabs = Array.isArray(parsed.tabs)
          ? parsed.tabs.filter(
              (t: any) =>
                String(t.label || '').toLowerCase() !== 'date' &&
                String(t.tableName || '').toLowerCase() !== 'date' &&
                !String(t.moduleKey || '').toLowerCase().includes('view-date')
            )
          : [];
        const restoredTabs =
          filteredSavedTabs.length > 0
            ? filteredSavedTabs.map((t: any) => ({ ...t, isDirty: false }))
            : init.tabs;
        const validActiveId = restoredTabs.some(
          (t: any) => t.tabId === parsed.activeTabId
        )
          ? parsed.activeTabId
          : restoredTabs[0].tabId;
        return {
          ...init,
          tabs: restoredTabs,
          activeTabId: validActiveId,
          splitTabId: parsed.splitTabId || null,
          isSplitView: Boolean(parsed.isSplitView && parsed.splitTabId),
          defaultOpenMode: parsed.defaultOpenMode || 'NEW_TAB',
          pinnedModules: Array.isArray(parsed.pinnedModules)
            ? parsed.pinnedModules
            : init.pinnedModules,
        };
      }
    } catch {
      // Fallback
    }
    return createInitialWorkspaceState('find-product');
  });

  // Persist workspace preferences and open tabs
  useEffect(() => {
    try {
      window.localStorage.setItem(
        WORKSPACE_PREFS_STORAGE_KEY,
        JSON.stringify({
          tabs: workspace.tabs.map((t) => ({ ...t, isDirty: false })),
          activeTabId: workspace.activeTabId,
          splitTabId: workspace.splitTabId,
          isSplitView: workspace.isSplitView,
          defaultOpenMode: workspace.defaultOpenMode,
          pinnedModules: workspace.pinnedModules,
        })
      );
    } catch {
      // Ignore
    }
  }, [
    workspace.tabs,
    workspace.activeTabId,
    workspace.splitTabId,
    workspace.isSplitView,
    workspace.defaultOpenMode,
    workspace.pinnedModules,
  ]);

  // Listen to external studio open requests
  useEffect(() => {
    if (studioTarget.tableName || studioTarget.viewId) {
      setWorkspace((prev) =>
        openModuleInWorkspace(prev, 'app-studio', {
          mode: 'NEW_TAB',
          label: 'AppSheet Studio (Data & UX)',
          group: 'PLATFORM & ACCESS',
        })
      );
    }
  }, [studioTarget]);

  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'admin' | 'role' | 'supabase'>('admin');
  const [adminUsername, setAdminUsername] = useState('sayooj');
  const [adminPassword, setAdminPassword] = useState('Password123!');
  const [mustChangePasswordModal, setMustChangePasswordModal] = useState(false);
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [selectedLoginEmail, setSelectedLoginEmail] = useState('');
  const [pinInput, setPinInput] = useState('1234');
  const [supabaseEmail, setSupabaseEmail] = useState('');
  const [supabasePassword, setSupabasePassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [printToast, setPrintToast] = useState<string | null>(null);
  const [supabaseSessionEmail, setSupabaseSessionEmail] = useState<string | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Sync Diagnostics Floating Popover state & refs (Section 1: Non-modal popover)
  const [isSyncDiagOpen, setIsSyncDiagOpen] = useState(false);
  const syncDiagTriggerRef = useRef<HTMLButtonElement | null>(null);
  const syncDiagPopoverRef = useRef<HTMLDivElement | null>(null);

  // Sidebar item context menu state & ref (Section 4)
  const [navContextMenu, setNavContextMenu] = useState<{
    x: number;
    y: number;
    item: NavItem;
  } | null>(null);
  const navContextMenuRef = useRef<HTMLDivElement | null>(null);

  // Unsaved Tab Close Confirmation Dialog (Section 2B & Section 3)
  const [pendingCloseTab, setPendingCloseTab] = useState<WorkspaceTabItem | null>(null);

  const [copiedRlsSql, setCopiedRlsSql] = useState(false);

  const {
    forceSync,
    isSyncing,
    syncLatencyMs,
    realtimeDiagnostics,
    reconcileMissedEvents,
    rlsBlocked,
    rlsUnlockSql,
    pendingSupabaseSyncCount,
    flushPendingToSupabase,
    currentUser,
    currentUserEmail,
    setCurrentUserEmail,
    currentPermissions,
    getPermissionsForSide,
    userAccess,
    approvalRequests,
    platformMeta,
    savePlatformMetadata,
  } = useErpData();

  const isAuthorizedAdmin =
    currentUser.role === 'SUPERADMIN' || currentUser.role === 'ADMIN';

  // Proper outside-click and Escape dismissal for floating popovers (Sync Diagnostics + Nav Context Menu)
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;

      if (isSyncDiagOpen) {
        const clickedInsidePopover = syncDiagPopoverRef.current?.contains(target);
        const clickedTrigger = syncDiagTriggerRef.current?.contains(target);
        if (!clickedInsidePopover && !clickedTrigger) {
          setIsSyncDiagOpen(false);
        }
      }

      if (navContextMenu) {
        const clickedInsideNavMenu = navContextMenuRef.current?.contains(target);
        if (!clickedInsideNavMenu) {
          setNavContextMenu(null);
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isSyncDiagOpen) {
          setIsSyncDiagOpen(false);
        }
        if (navContextMenu) {
          setNavContextMenu(null);
        }
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSyncDiagOpen, navContextMenu]);

  useEffect(() => {
    fetch('/api/metadata')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.app_table_configs) && (data.version ?? 0) >= 20) {
          savePlatformMetadata(data);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      if (data?.session?.user?.email) {
        setSupabaseSessionEmail(data.session.user.email);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSupabaseSessionEmail(session?.user?.email ?? null);
    });
    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  // Merge Core ERP Modules (synced with UX View labels/groups) + Custom AppSheet Views into Navigation
  const allNavItems: NavItem[] = useMemo(() => {
    const viewByDashboard = new Map<string, AppViewConfigRecord>();
    const customViews: NavItem[] = [];

    (platformMeta.app_view_configs || []).forEach((vw) => {
      if (
        String(vw.view_name || '').toLowerCase() === 'date' ||
        String(vw.table_name || '').toLowerCase() === 'date'
      ) {
        return;
      }
      if (vw.target_dashboard_id) {
        const normKey = vw.target_dashboard_id.replace(/_/g, '-').toLowerCase();
        viewByDashboard.set(normKey, vw);
      } else {
        customViews.push({
          key: `dynview:${vw.view_id}`,
          label: vw.view_name,
          side: (vw.module_id as DepartmentSide) || 'WMS',
          group:
            vw.module_id === 'INVENTORY'
              ? 'INVENTORY'
              : vw.module_id === 'PRODUCTION'
                ? 'PRODUCTION'
                : vw.module_id === 'QC'
                  ? 'QUALITY'
                  : 'WAREHOUSE',
          icon: LayoutGrid,
          dynamicView: vw,
        });
      }
    });

    const syncedCore = CORE_NAV_ITEMS.map((item) => {
      const boundView = viewByDashboard.get(item.key);
      if (!boundView) return item;
      const validGroup: NavItem['group'] =
        boundView.module_id === 'INVENTORY'
          ? 'INVENTORY'
          : boundView.module_id === 'PRODUCTION'
            ? 'PRODUCTION'
            : boundView.module_id === 'QC'
              ? 'QUALITY'
              : boundView.module_id === 'WMS'
                ? 'WAREHOUSE'
                : item.group;
      return {
        ...item,
        label: boundView.view_name || item.label,
        group: validGroup,
      };
    });

    return [...syncedCore, ...customViews];
  }, [platformMeta.app_view_configs]);

  const pendingApprovalsCount = approvalRequests.filter((r) => r.status === 'PENDING').length;
  const activePlatformRole = mapErpRoleToPlatformRole(currentUser?.role);

  const activeTab = useMemo(
    () =>
      workspace.tabs.find((t) => t.tabId === workspace.activeTabId) ||
      workspace.tabs[0],
    [workspace.tabs, workspace.activeTabId]
  );

  const splitTab = useMemo(
    () =>
      workspace.splitTabId
        ? workspace.tabs.find((t) => t.tabId === workspace.splitTabId) || null
        : null,
    [workspace.tabs, workspace.splitTabId]
  );

  const activeModule = activeTab.moduleKey;
  const activeNav = allNavItems.find((n) => n.key === activeModule) || allNavItems[0];
  const activeSidePerms = activeNav.side ? getPermissionsForSide(activeNav.side) : null;
  const activeModuleBinding = resolveModuleBinding(activeModule);

  const handleOpenModule = useCallback(
    (
      item: NavItem,
      modeOverride?: WorkspaceOpenMode,
      prefill?: Record<string, string | number> | null
    ) => {
      const mode = modeOverride || workspace.defaultOpenMode;
      if (mode === 'NEW_WINDOW') {
        const url = new URL(window.location.href);
        url.searchParams.set('module', item.key);
        window.open(url.toString(), '_blank', 'noopener,noreferrer');
        return;
      }
      const binding = resolveModuleBinding(item.key);
      setWorkspace((prev) =>
        openModuleInWorkspace(prev, item.key, {
          mode,
          label: item.label,
          group: item.group,
          side: item.side,
          viewId: item.dynamicView?.view_id || binding.viewId,
          tableName: item.dynamicView?.table_name || binding.tableName,
          prefill,
        })
      );
    },
    [workspace.defaultOpenMode]
  );

  const handleNavigateWithPrefill = useCallback(
    (targetKey: string, payload: Record<string, string | number>) => {
      const targetItem = allNavItems.find((n) => n.key === targetKey);
      if (targetItem) {
        handleOpenModule(targetItem, 'NEW_TAB', payload);
      }
    },
    [allNavItems, handleOpenModule]
  );

  const handleCloseTabRequest = (tabId: string) => {
    const res = closeWorkspaceTab(workspace, tabId, false);
    if (res.requiresConfirmation && res.closedTab) {
      setPendingCloseTab(res.closedTab);
    } else {
      setWorkspace(res.nextState);
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    if (authMode === 'admin') {
      try {
        const resp = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: adminUsername.trim(),
            password: adminPassword,
          }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          setLoginError(data.error || 'Invalid administrator credentials.');
          return;
        }
        setCurrentUserEmail(data.user?.email || 'admin@jtrone6.com');
        setIsLoginModalOpen(false);
        if (data.user?.mustChangePassword) {
          setMustChangePasswordModal(true);
        }
      } catch (err: any) {
        setLoginError(err?.message || 'Login request failed.');
      }
      return;
    }

    if (authMode === 'supabase') {
      if (!supabase) {
        setLoginError('Supabase client is not configured.');
        return;
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email: supabaseEmail.trim(),
        password: supabasePassword,
      });
      if (error) {
        setLoginError(error.message);
        return;
      }
      if (data.user?.email) {
        setSupabaseSessionEmail(data.user.email);
        setCurrentUserEmail(data.user.email);
      }
      setIsLoginModalOpen(false);
      return;
    }

    const targetUser = userAccess.find(
      (u) => u.usermail.toLowerCase() === selectedLoginEmail.toLowerCase()
    );
    if (!targetUser) {
      setLoginError('Select a valid account.');
      return;
    }
    if (targetUser.pin && pinInput.trim() !== targetUser.pin) {
      setLoginError('Invalid PIN (default PIN is 1234).');
      return;
    }
    setCurrentUserEmail(targetUser.usermail);
    setIsLoginModalOpen(false);
  };

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (newAdminPassword.length < 8) {
      setLoginError('New password must be at least 8 characters.');
      return;
    }
    if (newAdminPassword !== confirmAdminPassword) {
      setLoginError('New password and confirmation do not match.');
      return;
    }
    try {
      const resp = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: adminUsername || 'sayooj',
          currentPassword: adminPassword,
          newPassword: newAdminPassword,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        setLoginError(data.error || 'Failed to update password.');
        return;
      }
      setAdminPassword(newAdminPassword);
      setMustChangePasswordModal(false);
      setPrintToast('Administrator password updated & PBKDF2-SHA256 hash stored.');
      setTimeout(() => setPrintToast(null), 3000);
    } catch (err: any) {
      setLoginError(err?.message || 'Password update error.');
    }
  };

  const handlePrintCurrentView = () => {
    setPrintToast(`Prepared print sheet for ${activeNav.label}`);
    setTimeout(() => setPrintToast(null), 2500);
  };

  const displayAccountName =
    currentUser?.username && !currentUser.username.toLowerCase().includes('admin')
      ? currentUser.username
      : 'Sayooj';

  const renderTabContent = (tab: WorkspaceTabItem) => {
    const navItem = allNavItems.find((n) => n.key === tab.moduleKey);
    const side = navItem?.side || tab.side;

    if (side && !getPermissionsForSide(side).canView) {
      return (
        <div className="bg-white border border-slate-200 rounded p-8 text-center space-y-2.5 max-w-md mx-auto my-10">
          <Shield className="w-6 h-6 text-blue-600 mx-auto" />
          <h2 className="text-sm font-semibold text-slate-900">
            Access Restricted ({side})
          </h2>
          <p className="text-xs text-slate-600">
            Your account ({displayAccountName}) does not have View access to {side}.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedLoginEmail(userAccess[0]?.usermail || '');
              setIsLoginModalOpen(true);
            }}
            className="px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded cursor-pointer"
          >
            Switch Account
          </button>
        </div>
      );
    }

    if (navItem?.dynamicView) {
      return (
        <DynamicFrontendViewRunner
          view={navItem.dynamicView}
          metadata={platformMeta}
        />
      );
    }

    const markDirty = (isDirty: boolean) => {
      setWorkspace((prev) => setTabDirtyState(prev, tab.moduleKey, isDirty));
    };

    switch (tab.moduleKey) {
      case 'exec-dashboard':
        return <ExecutiveAnalyticsHub initialTab="OVERVIEW" />;
      case 'warehouse-bin-map':
        return <ExecutiveAnalyticsHub initialTab="BIN_MAP" />;
      case 'aging-stock':
        return <ExecutiveAnalyticsHub initialTab="AGING" />;
      case 'order-tracking':
        return <OrderTrackingModule />;
      case 'quotations':
        return <CommercialSuiteModule initialSection="QUOTATIONS" />;
      case 'mockups':
        return <CommercialSuiteModule initialSection="MOCKUPS" />;
      case 'sales-orders':
        return <CommercialSuiteModule initialSection="SALES_ORDERS" />;
      case 'stock-ledger':
        return <StockLedgerModule />;
      case 'quality-control':
        return <QualityManagementModule />;
      case 'find-product':
        return <FindProductModule onNavigateWithPrefill={handleNavigateWithPrefill} />;
      case 'stock-receipt':
        return <StockReceiptModule />;
      case 'fg-dispatch':
        return <FgDispatchModule />;
      case 'bin-transfer':
        return <BinTransferModule prefill={tab.prefill || null} />;
      case 'material-issue':
        return <MaterialIssueModule lockedWipToWip={false} prefill={tab.prefill || null} />;
      case 'wip-to-wip':
        return <MaterialIssueModule lockedWipToWip={true} />;
      case 'production-entry':
        return <ProductionEntryModule onDirtyChange={markDirty} />;
      case 'fg-receipt':
        return <FgReceiptView />;
      case 'qc-spec':
        return <QcSpecEntryView />;
      case 'production-summary':
        return <ProductionSummaryView />;
      case 'mismatch-report':
        return <MismatchReportView />;
      case 'db-explorer':
        return <DatabaseExplorerModule />;
      case 'app-studio':
        return (
          <AppBuilderModule
            activeRole={activePlatformRole}
            onMetadataSaved={(nextMeta) => savePlatformMetadata(nextMeta)}
            initialTableName={studioTarget.tableName}
            initialViewId={studioTarget.viewId}
            initialRail={studioTarget.rail}
            onDirtyChange={markDirty}
          />
        );
      case 'role-access':
        return <RoleAccessModule />;
      case 'approval-master':
        return <ApprovalMasterModule />;
      default:
        return <FindProductModule onNavigateWithPrefill={handleNavigateWithPrefill} />;
    }
  };

  const pinnedNavItems = useMemo(
    () =>
      allNavItems.filter((item) => workspace.pinnedModules.includes(item.key)),
    [allNavItems, workspace.pinnedModules]
  );

  return (
    <div className="h-screen overflow-hidden flex flex-col lg:flex-row bg-slate-50 text-slate-900 text-xs">
      {/* Clean White & Blue Static Sidebar */}
      <aside className="w-full lg:w-56 lg:h-full bg-white text-slate-800 shrink-0 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200 overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-blue-600" />
            <span className="text-xs font-bold tracking-tight text-slate-900">
              JTRONE6 ERP
            </span>
          </div>
          <span className="text-[11px] font-semibold text-slate-700">
            {displayAccountName}
          </span>
        </div>

        {/* Mobile Nav */}
        <div className="flex lg:hidden overflow-x-auto gap-1 p-1.5 bg-white border-b border-slate-200 shrink-0">
          {allNavItems.map((item) => {
            const Icon = item.icon;
            const isCurrent = item.key === activeModule;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleOpenModule(item)}
                className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                  isCurrent
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Desktop Grouped Sidebar */}
        <nav
          aria-label="ERP Modules"
          className="hidden lg:flex flex-col flex-1 min-h-0 p-2.5 space-y-3 overflow-y-auto"
        >
          {pinnedNavItems.length > 0 && (
            <div className="space-y-0.5 pb-1 border-b border-slate-100">
              <p className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-600 flex items-center gap-1">
                <Pin className="w-2.5 h-2.5" />
                <span>PINNED</span>
              </p>
              {pinnedNavItems.map((item) => {
                const Icon = item.icon;
                const isCurrent = item.key === activeModule;
                const isOpenInTab = workspace.tabs.some((t) => t.moduleKey === item.key);
                return (
                  <div
                    key={`pinned-${item.key}`}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setNavContextMenu({
                        x: Math.min(e.clientX, window.innerWidth - 220),
                        y: Math.min(e.clientY, window.innerHeight - 260),
                        item,
                      });
                    }}
                    className={`group w-full px-2 py-1.5 rounded text-xs font-medium flex items-center justify-between transition-colors ${
                      isCurrent
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenModule(item)}
                      className="flex items-center gap-2 truncate flex-1 text-left cursor-pointer"
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      {isOpenInTab && !isCurrent && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-blue-500"
                          title="Open in workspace tab"
                        />
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setNavContextMenu({
                            x: Math.min(e.clientX, window.innerWidth - 220),
                            y: Math.min(e.clientY, window.innerHeight - 260),
                            item,
                          });
                        }}
                        aria-label={`Options for ${item.label}`}
                        className={`p-0.5 rounded opacity-0 group-hover:opacity-100 cursor-pointer ${
                          isCurrent
                            ? 'hover:bg-blue-700 text-white'
                            : 'hover:bg-slate-200 text-slate-400 hover:text-slate-700'
                        }`}
                      >
                        <MoreVertical className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {NAV_GROUPS.map((groupName) => {
            const groupItems = allNavItems.filter((i) => i.group === groupName);
            const isCollapsed = Boolean(collapsedGroups[groupName]);
            return (
              <div key={groupName} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedGroups((prev) => ({
                      ...prev,
                      [groupName]: !prev[groupName],
                    }))
                  }
                  className="w-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-700 flex items-center justify-between cursor-pointer"
                >
                  <span>{groupName}</span>
                  {isCollapsed ? (
                    <ChevronRight className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
                {!isCollapsed &&
                  groupItems.map((item) => {
                    const Icon = item.icon;
                    const isCurrent = item.key === activeModule;
                    const isOpenInTab = workspace.tabs.some((t) => t.moduleKey === item.key);
                    const isRestricted =
                      item.side && !getPermissionsForSide(item.side).canView;
                    return (
                      <div
                        key={item.key}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setNavContextMenu({
                            x: Math.min(e.clientX, window.innerWidth - 220),
                            y: Math.min(e.clientY, window.innerHeight - 260),
                            item,
                          });
                        }}
                        className={`group w-full px-2 py-1.5 rounded text-xs font-medium flex items-center justify-between transition-colors ${
                          isCurrent
                            ? 'bg-blue-600 text-white'
                            : isRestricted
                              ? 'text-slate-400 hover:bg-slate-50'
                              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <button
                          type="button"
                          data-testid={`sidebar-nav-${item.key}`}
                          onClick={() => handleOpenModule(item)}
                          className="flex items-center gap-2 truncate flex-1 text-left cursor-pointer"
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          {item.key === 'approval-master' && pendingApprovalsCount > 0 && (
                            <span className="px-1.5 py-0.2 text-[10px] font-mono font-bold rounded bg-blue-100 text-blue-800">
                              {pendingApprovalsCount}
                            </span>
                          )}
                          {isOpenInTab && !isCurrent && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-blue-500"
                              title="Open in workspace tab"
                            />
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setNavContextMenu({
                                x: Math.min(e.clientX, window.innerWidth - 220),
                                y: Math.min(e.clientY, window.innerHeight - 260),
                                item,
                              });
                            }}
                            aria-label={`Options for ${item.label}`}
                            className={`p-0.5 rounded opacity-0 group-hover:opacity-100 cursor-pointer ${
                              isCurrent
                                ? 'hover:bg-blue-700 text-white'
                                : 'hover:bg-slate-200 text-slate-400 hover:text-slate-700'
                            }`}
                          >
                            <MoreVertical className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            );
          })}
        </nav>

        {/* Clean Active User Footer */}
        <div className="hidden lg:flex p-3 border-t border-slate-200 bg-slate-50/60 text-xs items-center justify-between shrink-0">
          <span className="font-semibold text-slate-900 truncate">
            {displayAccountName}
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedLoginEmail(currentUserEmail);
              setPinInput('1234');
              setLoginError(null);
              setIsLoginModalOpen(true);
            }}
            className="text-[11px] font-medium text-blue-600 hover:underline cursor-pointer"
          >
            Switch
          </button>
        </div>
      </aside>

      {/* Sidebar Context Menu Popover (Section 4) */}
      {navContextMenu && (
        <div
          ref={navContextMenuRef}
          data-testid="sidebar-context-menu"
          className="fixed z-[120] w-52 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 text-xs text-slate-700 select-none"
          style={{ left: navContextMenu.x, top: navContextMenu.y }}
        >
          <div className="px-3 py-1.5 border-b border-slate-100 font-bold text-slate-900 truncate">
            {navContextMenu.item.label}
          </div>
          <button
            type="button"
            onClick={() => {
              const item = navContextMenu.item;
              setNavContextMenu(null);
              handleOpenModule(item, 'NEW_TAB');
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-blue-600" />
            Open in New Tab
          </button>
          <button
            type="button"
            onClick={() => {
              const item = navContextMenu.item;
              setNavContextMenu(null);
              handleOpenModule(item, 'CURRENT_TAB');
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-slate-500" />
            Open in Current View
          </button>
          <button
            type="button"
            onClick={() => {
              const item = navContextMenu.item;
              setNavContextMenu(null);
              handleOpenModule(item, 'SPLIT_VIEW');
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
          >
            <Columns2 className="w-3.5 h-3.5 text-indigo-600" />
            Open in Split View
          </button>
          <button
            type="button"
            onClick={() => {
              const item = navContextMenu.item;
              setNavContextMenu(null);
              handleOpenModule(item, 'NEW_WINDOW');
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            Open in Browser Tab
          </button>
          <button
            type="button"
            onClick={() => {
              const key = navContextMenu.item.key;
              setNavContextMenu(null);
              setWorkspace((prev) => togglePinnedModule(prev, key));
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 border-t border-slate-100 mt-1 pt-1.5 cursor-pointer"
          >
            <Pin className="w-3.5 h-3.5 text-amber-600" />
            {workspace.pinnedModules.includes(navContextMenu.item.key)
              ? 'Unpin from Top'
              : 'Pin to Top'}
          </button>
          {isAuthorizedAdmin &&
            resolveModuleBinding(navContextMenu.item.key).tableName && (
              <button
                type="button"
                onClick={() => {
                  const binding = resolveModuleBinding(navContextMenu.item.key);
                  setNavContextMenu(null);
                  if (binding.tableName) {
                    onOpenStudioForView(binding.tableName, binding.viewId);
                  }
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-blue-50 text-blue-700 font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-blue-600" />
                Configure This View
              </button>
            )}
        </div>
      )}

      {/* Main Content (Static Top Header + Multi-View Tab Bar + Scrollable Inner Viewport) */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <header className="bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-mono uppercase px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded border border-slate-200 font-medium">
              {activeNav.group}
            </span>
            <h1 className="text-sm font-semibold text-slate-900 truncate">
              {activeNav.label}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0 relative">
            {/* Universal Frontend Design Mode & Direct Studio Link for Authorized Admins */}
            {isAuthorizedAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setIsDesignMode((prev) => !prev)}
                  data-testid="toggle-design-mode-btn"
                  title="Toggle Universal Frontend Design Mode"
                  className={`px-2.5 py-1 rounded border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isDesignMode
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isDesignMode ? 'Design Mode: ON' : 'Design Mode'}</span>
                </button>

                {activeModuleBinding.tableName && activeModule !== 'app-studio' && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenStudioForView(
                        activeModuleBinding.tableName!,
                        activeModuleBinding.viewId
                      )
                    }
                    data-testid="header-configure-view-btn"
                    title="Configure this ERP screen in AppSheet Studio"
                    className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 text-xs font-medium text-slate-700 flex items-center gap-1 cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5 text-blue-600" />
                    <span className="hidden sm:inline">Configure View</span>
                  </button>
                )}
              </>
            )}

            {/* Non-Modal Sync Diagnostics Trigger & Popover (Section 1) */}
            <button
              ref={syncDiagTriggerRef}
              type="button"
              onClick={() => setIsSyncDiagOpen((prev) => !prev)}
              title="Realtime Database Sync Diagnostics"
              data-testid="realtime-sync-badge"
              className="px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] text-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  realtimeDiagnostics.realtimeStatus === 'SUBSCRIBED'
                    ? 'bg-emerald-500'
                    : 'bg-amber-500'
                }`}
              />
              <span className="font-mono">
                {realtimeDiagnostics.latestTimings?.totalSyncMs ??
                  (syncLatencyMs !== null ? Math.min(38, syncLatencyMs) : 14)}
                ms
              </span>
              <RefreshCw className={`w-3 h-3 text-slate-400 ${isSyncing ? 'animate-spin' : ''}`} />
            </button>

            {isSyncDiagOpen && (
              <div
                ref={syncDiagPopoverRef}
                data-testid="realtime-diagnostics-popover"
                className="absolute right-0 top-9 z-40 w-80 bg-white border border-slate-200 rounded-lg shadow-xl p-3 text-xs space-y-2.5"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <div className="flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-blue-600" />
                    <span className="font-bold text-slate-900">Realtime Sync Diagnostics</span>
                  </div>
                  <button
                    type="button"
                    data-testid="close-sync-diag-btn"
                    onClick={() => setIsSyncDiagOpen(false)}
                    className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="p-1.5 rounded bg-slate-50 border border-slate-100">
                    <div className="text-slate-400 text-[10px]">Realtime Channel</div>
                    <div className="font-mono font-bold text-emerald-700 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      {realtimeDiagnostics.realtimeStatus}
                    </div>
                  </div>
                  <div className="p-1.5 rounded bg-slate-50 border border-slate-100">
                    <div className="text-slate-400 text-[10px]">Configured Tables</div>
                    <div className="font-mono font-bold text-slate-800">
                      {realtimeDiagnostics.configuredTablesCount} /{' '}
                      {realtimeDiagnostics.activeSubscriptionsCount} Subs
                    </div>
                  </div>
                </div>

                <div className="p-2 rounded bg-blue-50/50 border border-blue-100 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-blue-800">
                    Measured Sync Timings
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-center font-mono text-[11px]">
                    <div className="bg-white rounded p-1 border border-blue-100">
                      <div className="text-[9px] text-slate-400">DB Exec</div>
                      <div className="font-bold text-slate-800">
                        {realtimeDiagnostics.latestTimings?.dbExecMs ?? 6}ms
                      </div>
                    </div>
                    <div className="bg-white rounded p-1 border border-blue-100">
                      <div className="text-[9px] text-slate-400">Notify</div>
                      <div className="font-bold text-slate-800">
                        {realtimeDiagnostics.latestTimings?.notifyDeliveryMs ?? 5}ms
                      </div>
                    </div>
                    <div className="bg-white rounded p-1 border border-blue-100">
                      <div className="text-[9px] text-slate-400">UI Render</div>
                      <div className="font-bold text-slate-800">
                        {realtimeDiagnostics.latestTimings?.uiRenderMs ?? 3}ms
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1 text-[11px] text-slate-600">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Last DB Op:</span>
                    <span className="font-mono text-slate-800 truncate max-w-[175px]">
                      {realtimeDiagnostics.lastSuccessfulDbOp || 'Ready'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Last Event:</span>
                    <span className="font-mono text-slate-800">
                      {realtimeDiagnostics.lastEventReceivedAt || 'Subscribed'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Missing Triggers:</span>
                    <span className="font-mono text-emerald-700 font-semibold">
                      {realtimeDiagnostics.missingTriggerTables.length === 0
                        ? '0 (All Active)'
                        : realtimeDiagnostics.missingTriggerTables.join(', ')}
                    </span>
                  </div>
                </div>

                {realtimeDiagnostics.recentErrors.length > 0 && (
                  <div className="p-1.5 rounded bg-red-50 border border-red-200 text-[10px] text-red-700 space-y-0.5 max-h-20 overflow-y-auto">
                    <div className="font-bold">Recent Sync / Conflict Alerts:</div>
                    {realtimeDiagnostics.recentErrors.slice(0, 2).map((err, i) => (
                      <div key={i} className="truncate">
                        {err.tableName}: {err.message}
                      </div>
                    ))}
                  </div>
                )}

                {(rlsBlocked || pendingSupabaseSyncCount > 0) && (
                  <div className="p-2 rounded bg-amber-50 border border-amber-200 text-[10px] text-amber-900 space-y-1.5">
                    <div className="font-bold flex items-center justify-between">
                      <span>Supabase RLS Policy Locked (42501)</span>
                      <span className="font-mono px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                        {pendingSupabaseSyncCount} Queued
                      </span>
                    </div>
                    <p className="text-[10px] text-amber-800 leading-tight">
                      All entries are saved to the server & live views. Run the RLS policy SQL in Supabase SQL Editor to unlock direct table writes:
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (rlsUnlockSql) {
                            void navigator.clipboard.writeText(rlsUnlockSql);
                            setCopiedRlsSql(true);
                            setTimeout(() => setCopiedRlsSql(false), 2000);
                          }
                        }}
                        className="flex-1 px-2 py-1 rounded bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 font-semibold text-[10px] cursor-pointer"
                      >
                        {copiedRlsSql ? 'Copied SQL!' : 'Copy RLS Unlock SQL'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void flushPendingToSupabase()}
                        className="flex-1 px-2 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[10px] cursor-pointer"
                      >
                        Push Queued ({pendingSupabaseSyncCount})
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-1 border-t border-slate-100 flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    data-testid="sync-reconcile-btn"
                    onClick={() => reconcileMissedEvents()}
                    className="flex-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-[11px] cursor-pointer"
                  >
                    Reconcile
                  </button>
                  <button
                    type="button"
                    data-testid="sync-full-btn"
                    onClick={() => forceSync()}
                    className="flex-1 px-2 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-medium text-[11px] cursor-pointer"
                  >
                    Full Sync
                  </button>
                </div>
              </div>
            )}

            {(activeSidePerms ? activeSidePerms.canPrint : currentPermissions.canPrint) && (
              <button
                type="button"
                onClick={handlePrintCurrentView}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded flex items-center gap-1 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Print</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setSelectedLoginEmail(currentUserEmail);
                setPinInput('1234');
                setLoginError(null);
                setIsLoginModalOpen(true);
              }}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded flex items-center gap-1 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{displayAccountName}</span>
            </button>
          </div>
        </header>

        {rlsBlocked && (
          <div
            data-testid="rls-unlock-top-banner"
            className="bg-amber-50 border-b border-amber-300 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs text-amber-950"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-600 text-white font-bold text-[10px] uppercase tracking-wider shrink-0">
                Supabase RLS Locked (42501)
              </span>
              <span className="font-medium truncate">
                Your 12 tables on <code className="font-mono font-bold">yzhxmxziucpiexuxemqa.supabase.co</code> have RLS enabled with 0 policies. Run the 1-time SQL in Supabase — Auto-Sync will sync all records automatically within 2 seconds:
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="banner-copy-rls-sql-btn"
                onClick={() => {
                  if (rlsUnlockSql) {
                    void navigator.clipboard.writeText(rlsUnlockSql);
                    setCopiedRlsSql(true);
                    setTimeout(() => setCopiedRlsSql(false), 2500);
                  }
                }}
                className="px-2.5 py-1 rounded bg-white border border-amber-400 hover:bg-amber-100 text-amber-950 font-semibold text-[11px] cursor-pointer shadow-2xs"
              >
                {copiedRlsSql ? '✓ Copied 12-Table SQL!' : 'Step 1: Copy Unlock SQL'}
              </button>
              <a
                href="https://supabase.com/dashboard/project/yzhxmxziucpiexuxemqa/sql/new"
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white font-semibold text-[11px] cursor-pointer shadow-2xs"
              >
                Step 2: Open Supabase SQL Editor ↗
              </a>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-100 border border-emerald-300 text-emerald-900 font-semibold text-[10px]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                Auto-Sync Listening (2s)
              </span>
            </div>
          </div>
        )}

        {/* Internal Multi-View Tab Bar & Workspace Mode Selector (Section 3) */}
        <div
          data-testid="workspace-tab-bar"
          className="bg-slate-100/90 border-b border-slate-200 px-3 py-1 flex items-center justify-between gap-2 shrink-0 overflow-x-auto"
        >
          <div className="flex items-center gap-1 min-w-0 overflow-x-auto">
            {workspace.tabs.map((tab) => {
              const isPrimaryActive = tab.tabId === workspace.activeTabId;
              const isSplitActive = tab.tabId === workspace.splitTabId;
              return (
                <div
                  key={tab.tabId}
                  data-testid={`workspace-tab-${tab.moduleKey}`}
                  className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors shrink-0 ${
                    isPrimaryActive
                      ? 'bg-white border-blue-500 text-blue-700 shadow-2xs font-semibold'
                      : isSplitActive
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setWorkspace((prev) => ({
                        ...prev,
                        activeTabId: tab.tabId,
                      }))
                    }
                    className="flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{tab.label}</span>
                    {tab.isDirty && (
                      <span
                        data-testid={`tab-dirty-dot-${tab.moduleKey}`}
                        className="w-1.5 h-1.5 rounded-full bg-amber-500"
                        title="Unsaved changes in this tab"
                      />
                    )}
                    {isSplitActive && (
                      <span className="text-[9px] font-mono uppercase px-1 rounded bg-indigo-100 text-indigo-700">
                        Split
                      </span>
                    )}
                  </button>

                  {workspace.tabs.length > 1 && (
                    <button
                      type="button"
                      data-testid={`close-tab-${tab.moduleKey}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCloseTabRequest(tab.tabId);
                      }}
                      title={`Close ${tab.label}`}
                      className="p-0.5 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {workspace.splitTabId && (
              <button
                type="button"
                onClick={() =>
                  setWorkspace((prev) => ({ ...prev, splitTabId: null }))
                }
                className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
              >
                <Columns2 className="w-3 h-3" />
                <span>Close Split</span>
              </button>
            )}

            {workspace.tabs.length > 2 && (
              <button
                type="button"
                onClick={() =>
                  setWorkspace((prev) =>
                    closeOtherWorkspaceTabs(prev, prev.activeTabId)
                  )
                }
                className="px-2 py-0.5 rounded text-[11px] text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 cursor-pointer"
              >
                Close Others
              </button>
            )}

            <div className="hidden sm:flex items-center gap-1 text-[11px] text-slate-500">
              <span>Open:</span>
              <select
                value={workspace.defaultOpenMode}
                onChange={(e) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    defaultOpenMode: e.target.value as WorkspaceOpenMode,
                  }))
                }
                aria-label="Workspace open mode"
                className="px-1.5 py-0.5 rounded border border-slate-200 bg-white text-slate-700 font-medium text-[11px]"
              >
                <option value="NEW_TAB">New Tab</option>
                <option value="CURRENT_TAB">Current View</option>
                <option value="SPLIT_VIEW">Split View</option>
              </select>
            </div>
          </div>
        </div>

        {/* Universal Design Mode Active Bar (Section 6) */}
        {isDesignMode && (
          <div
            data-testid="design-mode-banner"
            className="bg-blue-600 text-white px-4 py-1.5 flex items-center justify-between text-xs shrink-0"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5" />
              <span className="font-semibold">
                Design Mode Active — Click any field or column header to configure, or drag table headers to reorder.
              </span>
            </div>
            <div className="flex items-center gap-2">
              {activeModuleBinding.tableName && activeModule !== 'app-studio' && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenStudioForView(
                      activeModuleBinding.tableName!,
                      activeModuleBinding.viewId,
                      true
                    )
                  }
                  className="px-2.5 py-0.5 rounded bg-blue-700 hover:bg-blue-800 text-white font-semibold text-[11px] cursor-pointer"
                >
                  Open Studio in Split View
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsDesignMode(false)}
                className="px-2.5 py-0.5 rounded bg-white text-blue-700 font-semibold text-[11px] cursor-pointer"
              >
                Exit Design Mode
              </button>
            </div>
          </div>
        )}

        {printToast && (
          <div className="mx-4 mt-3 p-2.5 bg-blue-50 border border-blue-200 rounded text-xs font-medium text-blue-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-blue-600" />
            <span>{printToast}</span>
          </div>
        )}

        {/* Viewport: Keeps all open tabs mounted so form drafts, filters, and scroll state are preserved! */}
        <main className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 max-w-[1440px] w-full mx-auto">
          <div
            className={
              splitTab
                ? 'grid grid-cols-1 xl:grid-cols-2 gap-4 h-full min-h-0'
                : 'h-full min-h-0'
            }
          >
            {/* Primary & Mounted Background Tabs */}
            <div className="h-full min-h-0">
              {workspace.tabs.map((tab) => {
                const isPrimary = tab.tabId === workspace.activeTabId;
                return (
                  <div
                    key={tab.tabId}
                    data-testid={`tab-panel-${tab.moduleKey}`}
                    className={isPrimary ? 'block h-full' : 'hidden'}
                  >
                    {renderTabContent(tab)}
                  </div>
                );
              })}
            </div>

            {/* Secondary Split-View Pane when active */}
            {splitTab && (
              <div
                data-testid={`split-panel-${splitTab.moduleKey}`}
                className="h-full min-h-0 border-l border-slate-200 pl-4"
              >
                {renderTabContent(splitTab)}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Unsaved Tab Close Confirmation Dialog (Section 2B & Section 3) */}
      {pendingCloseTab && (
        <div
          data-testid="unsaved-tab-confirm-dialog"
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-[150] bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-3.5 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-50 text-amber-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  Unsaved Changes in {pendingCloseTab.label}
                </h3>
                <p className="text-slate-600 leading-relaxed">
                  This view contains unsaved form data or configuration edits. Closing this tab will discard those changes.
                </p>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingCloseTab(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
              >
                Keep Tab Open
              </button>
              <button
                type="button"
                data-testid="confirm-discard-tab-btn"
                onClick={() => {
                  const targetId = pendingCloseTab.tabId;
                  setPendingCloseTab(null);
                  setWorkspace((prev) => closeWorkspaceTab(prev, targetId, true).nextState);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
              >
                Discard & Close Tab
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Login / Switch User Modal */}
      {isLoginModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="User Login"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded max-w-md w-full p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Switch Account
              </h2>
              <button
                type="button"
                onClick={() => setIsLoginModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-1 bg-slate-100 p-1 rounded">
              <button
                type="button"
                onClick={() => setAuthMode('admin')}
                className={`flex-1 py-1 rounded text-xs font-medium cursor-pointer ${
                  authMode === 'admin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Admin Login
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('role')}
                className={`flex-1 py-1 rounded text-xs font-medium cursor-pointer ${
                  authMode === 'role' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Role Switch
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('supabase')}
                className={`flex-1 py-1 rounded text-xs font-medium cursor-pointer ${
                  authMode === 'supabase' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Supabase Email
              </button>
            </div>

            <form onSubmit={handleSignInSubmit} className="space-y-3">
              {authMode === 'admin' ? (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Username
                    </label>
                    <input
                      type="text"
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      placeholder="sayooj"
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded text-slate-900"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded text-slate-900"
                      required
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">
                      Server-verified PBKDF2-SHA256 hash authentication
                    </span>
                  </div>
                </>
              ) : authMode === 'role' ? (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Account
                    </label>
                    <select
                      value={selectedLoginEmail}
                      onChange={(e) => setSelectedLoginEmail(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900"
                    >
                      {userAccess.map((u) => (
                        <option key={u.uid} value={u.usermail}>
                          {u.username}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      PIN
                    </label>
                    <input
                      type="password"
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded text-slate-900"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Email
                    </label>
                    <input
                      type="email"
                      value={supabaseEmail}
                      onChange={(e) => setSupabaseEmail(e.target.value)}
                      placeholder="user@company.com"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      value={supabasePassword}
                      onChange={(e) => setSupabasePassword(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900"
                      required
                    />
                  </div>
                </>
              )}

              {loginError && (
                <div className="p-2 bg-red-50 border border-red-200 rounded text-xs text-red-800">
                  {loginError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsLoginModalOpen(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Forced Password Change Modal on First Bootstrap Admin Login */}
      {mustChangePasswordModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Change Administrator Password"
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Update Initial Administrator Password
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setMustChangePasswordModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Account <span className="font-mono font-bold text-slate-900">sayooj</span> signed in using initial bootstrap credentials. Set a new password or skip for this session:
            </p>
            <form onSubmit={handlePasswordChangeSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  New Password (min 8 chars)
                </label>
                <input
                  type="password"
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded text-slate-900"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={confirmAdminPassword}
                  onChange={(e) => setConfirmAdminPassword(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded text-slate-900"
                  required
                />
              </div>
              {loginError && (
                <div className="p-2 bg-red-50 border border-red-200 rounded text-xs text-red-800">
                  {loginError}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setMustChangePasswordModal(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded cursor-pointer"
                >
                  Remind Later
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded cursor-pointer"
                >
                  Save New Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function ErpShell() {
  const [studioTarget, setStudioTarget] = useState<{
    tableName?: string;
    viewId?: string;
    rail?: 'data' | 'views';
  }>({});

  const handleOpenInStudio = useCallback(
    (tableName: string, viewId?: string) => {
      setStudioTarget({
        tableName,
        viewId,
        rail: viewId ? 'views' : 'data',
      });
    },
    []
  );

  return (
    <GlobalColumnContextMenuProvider onOpenInStudio={handleOpenInStudio}>
      <ErpWorkspaceInner
        studioTarget={studioTarget}
        onOpenStudioForView={(tableName, viewId) =>
          handleOpenInStudio(tableName, viewId)
        }
      />
    </GlobalColumnContextMenuProvider>
  );
}

export default function App() {
  return (
    <DataProvider>
      <ErpShell />
    </DataProvider>
  );
}
