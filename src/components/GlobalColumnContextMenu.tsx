import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import {
  Settings,
  Type,
  Database,
  FlaskConical,
  ListFilter,
  Link2,
  Sparkles,
  CheckSquare,
  ArrowLeft,
  ArrowRight,
  EyeOff,
  Eye,
  X,
  Check,
  AlertCircle,
  Lock,
  Unlock,
  Maximize2,
  Sliders,
  ShieldAlert,
  WrapText,
} from 'lucide-react';
import { useErpData } from '../lib/supabase';
import {
  AppColumnConfigRecord,
  ColumnDataType,
} from '../lib/platformMetadata';
import {
  resolveColumnDisplayLabel,
  updateColumnInMetadata,
  reorderColumnInMetadata,
} from '../lib/metadataEngine';
import {
  validateFormulaSyntax,
  evaluateFormula,
  SUPPORTED_FORMULA_FUNCTIONS,
} from '../lib/formulaEngine';
import { evaluateOverlayDismissal } from '../lib/workspaceEngine';

interface ContextMenuTarget {
  x: number;
  y: number;
  tableName: string;
  columnName: string;
  viewId?: string;
}

export type ModalMode =
  | null
  | 'FULL_CONFIG'
  | 'DISPLAY_NAME'
  | 'DATA_TYPE'
  | 'FORMULA'
  | 'DROPDOWN'
  | 'REFERENCE'
  | 'DEFAULT_VALUE'
  | 'VISIBILITY_EDITABILITY'
  | 'DB_MAPPING';

export interface DestructiveConfirmationRequest {
  title: string;
  message: string;
  consequences?: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
}

interface ColumnContextMenuContextValue {
  isDesignMode: boolean;
  setIsDesignMode: React.Dispatch<React.SetStateAction<boolean>>;
  openColumnContextMenu: (
    e: React.MouseEvent,
    tableName: string,
    columnName: string,
    viewId?: string
  ) => void;
  openColumnEditorDirect: (
    tableName: string,
    columnName: string,
    mode?: ModalMode,
    viewId?: string
  ) => void;
  requestDestructiveConfirmation: (req: DestructiveConfirmationRequest) => void;
  openInStudioHandler?: (tableName: string, viewId?: string, columnName?: string) => void;
}

const ColumnContextMenuContext = createContext<ColumnContextMenuContextValue>({
  isDesignMode: false,
  setIsDesignMode: () => {},
  openColumnContextMenu: () => {},
  openColumnEditorDirect: () => {},
  requestDestructiveConfirmation: () => {},
});

export function useColumnContextMenu() {
  return useContext(ColumnContextMenuContext);
}

const DATA_TYPE_OPTIONS: Array<{ value: ColumnDataType; label: string }> = [
  { value: 'Text', label: 'Text' },
  { value: 'LongText', label: 'LongText' },
  { value: 'Integer', label: 'Number (Integer)' },
  { value: 'Decimal', label: 'Decimal' },
  { value: 'Enum', label: 'Enum (Dropdown)' },
  { value: 'Ref', label: 'Ref (Table Reference)' },
  { value: 'Date', label: 'Date' },
  { value: 'Time', label: 'Time' },
  { value: 'Timestamp', label: 'DateTime / Timestamp' },
  { value: 'Boolean', label: 'Yes/No (Boolean)' },
  { value: 'Currency', label: 'Price / Currency' },
  { value: 'Percentage', label: 'Percentage' },
  { value: 'Email', label: 'Email' },
  { value: 'Phone', label: 'Phone' },
  { value: 'UUID', label: 'UniqueID (UUID)' },
];

export const GlobalColumnContextMenuProvider: React.FC<{
  children: React.ReactNode;
  onOpenInStudio?: (tableName: string, viewId?: string, columnName?: string) => void;
}> = ({ children, onOpenInStudio }) => {
  const {
    platformMeta,
    savePlatformMetadata,
    currentUser,
    liveTablesMap,
  } = useErpData();

  const [isDesignMode, setIsDesignMode] = useState(false);
  const [menuTarget, setMenuTarget] = useState<ContextMenuTarget | null>(null);
  const [modalTarget, setModalTarget] = useState<{
    tableName: string;
    columnName: string;
    viewId?: string;
  } | null>(null);
  const [modalMode, setModalMode] = useState<ModalMode>(null);

  // Track whether the open editor has unsaved changes (Section 2C: EDITOR_PANEL dismissal rule)
  const [isEditorDirty, setIsEditorDirty] = useState(false);
  const [showUnsavedPrompt, setShowUnsavedPrompt] = useState(false);

  // Destructive Confirmation Dialog State (Section 2B: CONFIRM_DIALOG dismissal rule)
  const [destructiveConfirm, setDestructiveConfirm] =
    useState<DestructiveConfirmationRequest | null>(null);

  // Draft state for modal editing
  const [displayLabelDraft, setDisplayLabelDraft] = useState('');
  const [dataTypeDraft, setDataTypeDraft] = useState<ColumnDataType>('Text');
  const [formulaDraft, setFormulaDraft] = useState('');
  const [defaultValDraft, setDefaultValDraft] = useState('');
  const [enumOptionsDraft, setEnumOptionsDraft] = useState('');
  const [validIfDraft, setValidIfDraft] = useState('');
  const [inputModeDraft, setInputModeDraft] = useState<
    'Auto' | 'Buttons' | 'Stack' | 'Dropdown'
  >('Dropdown');
  const [refTableDraft, setRefTableDraft] = useState('');
  const [refKeyColDraft, setRefKeyColDraft] = useState('');
  const [refLabelColDraft, setRefLabelColDraft] = useState('');
  const [isRequiredDraft, setIsRequiredDraft] = useState(false);
  const [isVisibleDraft, setIsVisibleDraft] = useState(true);
  const [isEditableDraft, setIsEditableDraft] = useState(true);
  const [showIfDraft, setShowIfDraft] = useState('');
  const [editableIfDraft, setEditableIfDraft] = useState('');
  const [requiredIfDraft, setRequiredIfDraft] = useState('');
  const [widthDraft, setWidthDraft] = useState<'sm' | 'md' | 'lg' | 'auto'>('md');
  const [isFrozenDraft, setIsFrozenDraft] = useState(false);
  const [wrapTextDraft, setWrapTextDraft] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);

  const contextMenuRef = useRef<HTMLDivElement | null>(null);

  const isAuthorizedAdmin =
    currentUser.role === 'SUPERADMIN' || currentUser.role === 'ADMIN';

  const triggerToast = useCallback((msg: string) => {
    setToastText(msg);
    setTimeout(() => {
      setToastText((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const resolveOrBuildColumn = useCallback(
    (tableName: string, columnName: string): AppColumnConfigRecord => {
      const lowerTable = tableName.toLowerCase();
      const lowerCol = columnName.toLowerCase();
      const found = platformMeta.app_column_configs.find(
        (c) =>
          c.table_name.toLowerCase() === lowerTable &&
          c.column_name.toLowerCase() === lowerCol
      );
      if (found) return found;

      const label = resolveColumnDisplayLabel(
        tableName,
        columnName,
        platformMeta.app_column_configs
      );
      return {
        column_id: `${tableName}.${columnName}`,
        table_name: tableName,
        column_name: columnName,
        display_label: label,
        data_type:
          lowerCol.includes('qty') || lowerCol.includes('balance')
            ? 'Decimal'
            : 'Text',
        column_kind: 'PHYSICAL',
        width: 'md',
        alignment: 'left',
        is_key: false,
        is_label: false,
        is_required: false,
        is_visible: true,
        is_editable: true,
        is_searchable: true,
        is_sortable: true,
        is_sensitive: false,
        default_value: '',
        enum_options: [],
        input_mode: 'Auto',
        allow_other_values: false,
        auto_complete_other: false,
        valid_if: '',
        invalid_error_message: '',
        show_if: '',
        required_if: '',
        editable_if: '',
        formula: '',
        display_order: 99,
      };
    },
    [platformMeta.app_column_configs]
  );

  const populateModalDrafts = useCallback(
    (tableName: string, columnName: string, viewId?: string, mode: ModalMode = 'FULL_CONFIG') => {
      const col = resolveOrBuildColumn(tableName, columnName);
      setModalTarget({ tableName, columnName, viewId });
      setDisplayLabelDraft(
        resolveColumnDisplayLabel(
          tableName,
          columnName,
          platformMeta.app_column_configs
        )
      );
      setDataTypeDraft(col.data_type);
      setFormulaDraft(col.formula || '');
      setDefaultValDraft(col.default_value || '');
      setEnumOptionsDraft((col.enum_options || []).join(', '));
      setValidIfDraft(col.valid_if || '');
      setInputModeDraft(col.input_mode || 'Dropdown');
      setRefTableDraft(
        col.ref_table ||
          platformMeta.app_table_configs[0]?.table_name ||
          'product_master'
      );
      setRefKeyColDraft(col.ref_column || 'Product Code');
      setRefLabelColDraft(col.ref_label_column || 'Description');
      setIsRequiredDraft(Boolean(col.is_required));
      setIsVisibleDraft(col.is_visible !== false);
      setIsEditableDraft(col.is_editable !== false);
      setShowIfDraft(col.show_if || '');
      setEditableIfDraft(col.editable_if || '');
      setRequiredIfDraft(col.required_if || '');
      setWidthDraft(col.width || 'md');
      setIsFrozenDraft(Boolean(col.is_frozen));
      setWrapTextDraft(Boolean(col.wrap_text));
      setIsEditorDirty(false);
      setShowUnsavedPrompt(false);
      setModalMode(mode);
      setMenuTarget(null);
    },
    [resolveOrBuildColumn, platformMeta.app_column_configs, platformMeta.app_table_configs]
  );

  const openColumnContextMenu = useCallback(
    (
      e: React.MouseEvent,
      tableName: string,
      columnName: string,
      viewId?: string
    ) => {
      if (!isAuthorizedAdmin) return;
      e.preventDefault();
      e.stopPropagation();
      const x = Math.min(e.clientX, window.innerWidth - 275);
      const y = Math.min(e.clientY, window.innerHeight - 480);
      setMenuTarget({ x: Math.max(8, x), y: Math.max(8, y), tableName, columnName, viewId });
    },
    [isAuthorizedAdmin]
  );

  const openColumnEditorDirect = useCallback(
    (
      tableName: string,
      columnName: string,
      mode: ModalMode = 'FULL_CONFIG',
      viewId?: string
    ) => {
      if (!isAuthorizedAdmin) return;
      populateModalDrafts(tableName, columnName, viewId, mode);
    },
    [isAuthorizedAdmin, populateModalDrafts]
  );

  const requestDestructiveConfirmation = useCallback(
    (req: DestructiveConfirmationRequest) => {
      setDestructiveConfirm(req);
    },
    []
  );

  // Global right-click + Design Mode click + Escape + outside-click listeners
  useEffect(() => {
    const handleGlobalContextMenu = (e: MouseEvent) => {
      if (!isAuthorizedAdmin) return;
      const targetEl = (e.target as HTMLElement | null)?.closest?.(
        '[data-erp-table][data-erp-column]'
      ) as HTMLElement | null;
      if (!targetEl) return;
      const tableName = targetEl.getAttribute('data-erp-table');
      const columnName = targetEl.getAttribute('data-erp-column');
      const viewId = targetEl.getAttribute('data-erp-view') || undefined;
      if (!tableName || !columnName) return;

      e.preventDefault();
      e.stopPropagation();
      const x = Math.min(e.clientX, window.innerWidth - 275);
      const y = Math.min(e.clientY, window.innerHeight - 480);
      setMenuTarget({ x: Math.max(8, x), y: Math.max(8, y), tableName, columnName, viewId });
    };

    const handleDesignModeClick = (e: MouseEvent) => {
      if (!isAuthorizedAdmin || !isDesignMode) return;
      // Do not intercept clicks inside open modals or context menus
      if ((e.target as HTMLElement | null)?.closest?.('[data-erp-overlay="true"]')) {
        return;
      }
      const targetEl = (e.target as HTMLElement | null)?.closest?.(
        '[data-erp-table][data-erp-column]'
      ) as HTMLElement | null;
      if (!targetEl) return;
      const tableName = targetEl.getAttribute('data-erp-table');
      const columnName = targetEl.getAttribute('data-erp-column');
      const viewId = targetEl.getAttribute('data-erp-view') || undefined;
      if (!tableName || !columnName) return;

      e.preventDefault();
      e.stopPropagation();
      populateModalDrafts(tableName, columnName, viewId, 'FULL_CONFIG');
    };

    const handlePointerDownOutside = (e: MouseEvent) => {
      if (
        menuTarget &&
        contextMenuRef.current &&
        !contextMenuRef.current.contains(e.target as Node)
      ) {
        setMenuTarget(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // 1. If small context menu popover is open, close it immediately
        if (menuTarget) {
          setMenuTarget(null);
          return;
        }
        // 2. If destructive confirmation dialog is open, DO NOT dismiss on Escape (Section 2B)
        if (destructiveConfirm) {
          return;
        }
        // 3. If Editor modal is open, apply EDITOR_PANEL rule (Section 2C)
        if (modalMode) {
          const decision = evaluateOverlayDismissal(
            'EDITOR_PANEL',
            'ESCAPE_KEY',
            isEditorDirty
          );
          if (decision.shouldCloseImmediately) {
            setModalMode(null);
            setModalTarget(null);
          } else if (decision.shouldPromptUnsaved) {
            setShowUnsavedPrompt(true);
          }
        }
      }
    };

    window.addEventListener('contextmenu', handleGlobalContextMenu);
    window.addEventListener('click', handleDesignModeClick, true);
    window.addEventListener('pointerdown', handlePointerDownOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('contextmenu', handleGlobalContextMenu);
      window.removeEventListener('click', handleDesignModeClick, true);
      window.removeEventListener('pointerdown', handlePointerDownOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    isAuthorizedAdmin,
    isDesignMode,
    menuTarget,
    modalMode,
    isEditorDirty,
    destructiveConfirm,
    populateModalDrafts,
  ]);

  const activeColConfig = useMemo(() => {
    const active = modalTarget || menuTarget;
    if (!active) return null;
    return resolveOrBuildColumn(active.tableName, active.columnName);
  }, [modalTarget, menuTarget, resolveOrBuildColumn]);

  const openModalWithMode = (mode: ModalMode) => {
    if (!menuTarget) return;
    populateModalDrafts(
      menuTarget.tableName,
      menuTarget.columnName,
      menuTarget.viewId,
      mode
    );
  };

  const handleRequestCloseEditor = () => {
    const decision = evaluateOverlayDismissal(
      'EDITOR_PANEL',
      'CLOSE_BUTTON',
      isEditorDirty
    );
    if (decision.shouldCloseImmediately) {
      setModalMode(null);
      setModalTarget(null);
      setShowUnsavedPrompt(false);
    } else if (decision.shouldPromptUnsaved) {
      setShowUnsavedPrompt(true);
    }
  };

  const handleToggleRequiredImmediate = () => {
    if (!menuTarget) return;
    const col = resolveOrBuildColumn(menuTarget.tableName, menuTarget.columnName);
    const nextReq = !col.is_required;
    const nextBundle = updateColumnInMetadata(
      platformMeta,
      menuTarget.tableName,
      menuTarget.columnName,
      { is_required: nextReq }
    );
    savePlatformMetadata(nextBundle);
    triggerToast(
      `${col.display_label}: ${nextReq ? 'Set as Required' : 'Set as Optional'}`
    );
    setMenuTarget(null);
  };

  const handleToggleFreezeImmediate = () => {
    if (!menuTarget) return;
    const col = resolveOrBuildColumn(menuTarget.tableName, menuTarget.columnName);
    const nextFrozen = !col.is_frozen;
    const nextBundle = updateColumnInMetadata(
      platformMeta,
      menuTarget.tableName,
      menuTarget.columnName,
      { is_frozen: nextFrozen }
    );
    savePlatformMetadata(nextBundle);
    triggerToast(
      `${col.display_label}: ${nextFrozen ? 'Frozen to left' : 'Unfrozen'}`
    );
    setMenuTarget(null);
  };

  const handleToggleWrapImmediate = () => {
    if (!menuTarget) return;
    const col = resolveOrBuildColumn(menuTarget.tableName, menuTarget.columnName);
    const nextWrap = !col.wrap_text;
    const nextBundle = updateColumnInMetadata(
      platformMeta,
      menuTarget.tableName,
      menuTarget.columnName,
      { wrap_text: nextWrap }
    );
    savePlatformMetadata(nextBundle);
    triggerToast(
      `${col.display_label}: ${nextWrap ? 'Text Wrap enabled' : 'Truncate enabled'}`
    );
    setMenuTarget(null);
  };

  const handleResizeImmediate = (nextWidth: 'sm' | 'md' | 'lg' | 'auto') => {
    if (!menuTarget) return;
    const col = resolveOrBuildColumn(menuTarget.tableName, menuTarget.columnName);
    let nextBundle = updateColumnInMetadata(
      platformMeta,
      menuTarget.tableName,
      menuTarget.columnName,
      { width: nextWidth }
    );
    if (menuTarget.viewId) {
      nextBundle = {
        ...nextBundle,
        app_view_configs: nextBundle.app_view_configs.map((v) =>
          v.view_id === menuTarget.viewId
            ? {
                ...v,
                column_widths: {
                  ...(v.column_widths || {}),
                  [menuTarget.columnName]: nextWidth,
                },
              }
            : v
        ),
      };
    }
    savePlatformMetadata(nextBundle);
    triggerToast(
      `${col.display_label}: Width set to ${nextWidth.toUpperCase()}`
    );
    setMenuTarget(null);
  };

  const handleMoveColumn = (direction: 'left' | 'right') => {
    if (!menuTarget) return;
    const nextBundle = reorderColumnInMetadata(
      platformMeta,
      menuTarget.tableName,
      menuTarget.columnName,
      direction,
      menuTarget.viewId
    );
    savePlatformMetadata(nextBundle);
    triggerToast(
      `Moved ${menuTarget.columnName} ${direction === 'left' ? 'left/up' : 'right/down'}`
    );
    setMenuTarget(null);
  };

  const handleHideColumn = () => {
    if (!menuTarget) return;
    const col = resolveOrBuildColumn(menuTarget.tableName, menuTarget.columnName);
    const nextVis = col.is_visible === false ? true : false;
    let nextBundle = updateColumnInMetadata(
      platformMeta,
      menuTarget.tableName,
      menuTarget.columnName,
      { is_visible: nextVis }
    );
    if (menuTarget.viewId) {
      nextBundle = {
        ...nextBundle,
        app_view_configs: nextBundle.app_view_configs.map((v) => {
          if (v.view_id !== menuTarget.viewId) return v;
          const curHidden = v.hidden_columns || [];
          const nextHidden = nextVis
            ? curHidden.filter((c) => c.toLowerCase() !== menuTarget.columnName.toLowerCase())
            : Array.from(new Set([...curHidden, menuTarget.columnName]));
          return { ...v, hidden_columns: nextHidden };
        }),
      };
    }
    savePlatformMetadata(nextBundle);
    triggerToast(
      `${nextVis ? 'Shown' : 'Hidden'} column ${col.display_label}`
    );
    setMenuTarget(null);
  };

  const commitSaveModal = () => {
    if (!modalTarget || !modalMode) return;

    const patch: Partial<AppColumnConfigRecord> = {};

    if (modalMode === 'DISPLAY_NAME') {
      patch.display_label = displayLabelDraft.trim() || modalTarget.columnName;
    } else if (modalMode === 'DATA_TYPE') {
      patch.data_type = dataTypeDraft;
    } else if (modalMode === 'FORMULA') {
      patch.formula = formulaDraft.trim();
      if (patch.formula) {
        patch.column_kind = 'CALCULATED';
      }
    } else if (modalMode === 'DEFAULT_VALUE') {
      patch.default_value = defaultValDraft.trim();
    } else if (modalMode === 'DROPDOWN') {
      patch.data_type = 'Enum';
      patch.enum_options = enumOptionsDraft
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      patch.valid_if = validIfDraft.trim();
      patch.input_mode = inputModeDraft;
    } else if (modalMode === 'REFERENCE') {
      patch.data_type = 'Ref';
      patch.ref_table = refTableDraft;
      patch.ref_column = refKeyColDraft.trim();
      patch.ref_label_column = refLabelColDraft.trim();
    } else if (modalMode === 'VISIBILITY_EDITABILITY') {
      patch.is_visible = isVisibleDraft;
      patch.is_editable = isEditableDraft;
      patch.is_required = isRequiredDraft;
      patch.show_if = showIfDraft.trim();
      patch.editable_if = editableIfDraft.trim();
      patch.required_if = requiredIfDraft.trim();
      patch.valid_if = validIfDraft.trim();
    } else if (modalMode === 'FULL_CONFIG') {
      patch.display_label = displayLabelDraft.trim() || modalTarget.columnName;
      patch.data_type = dataTypeDraft;
      patch.formula = formulaDraft.trim();
      patch.default_value = defaultValDraft.trim();
      patch.is_required = isRequiredDraft;
      patch.is_visible = isVisibleDraft;
      patch.is_editable = isEditableDraft;
      patch.show_if = showIfDraft.trim();
      patch.editable_if = editableIfDraft.trim();
      patch.required_if = requiredIfDraft.trim();
      patch.valid_if = validIfDraft.trim();
      patch.width = widthDraft;
      patch.is_frozen = isFrozenDraft;
      patch.wrap_text = wrapTextDraft;
      if (dataTypeDraft === 'Enum') {
        patch.enum_options = enumOptionsDraft
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        patch.input_mode = inputModeDraft;
      }
      if (dataTypeDraft === 'Ref') {
        patch.ref_table = refTableDraft;
        patch.ref_column = refKeyColDraft.trim();
        patch.ref_label_column = refLabelColDraft.trim();
      }
    }

    const nextBundle = updateColumnInMetadata(
      platformMeta,
      modalTarget.tableName,
      modalTarget.columnName,
      patch
    );
    savePlatformMetadata(nextBundle);
    triggerToast(
      `Activated ${patch.display_label || modalTarget.columnName} (${modalTarget.tableName})`
    );
    setIsEditorDirty(false);
    setShowUnsavedPrompt(false);
    setModalMode(null);
    setModalTarget(null);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    commitSaveModal();
  };

  // Columns of selected Ref target table for easy picking
  const refTargetColumns = useMemo(() => {
    if (!refTableDraft) return [];
    const cols = platformMeta.app_column_configs
      .filter((c) => c.table_name.toLowerCase() === refTableDraft.toLowerCase())
      .map((c) => c.column_name);
    if (cols.length > 0) return cols;
    const liveKey = Object.keys(liveTablesMap).find(
      (k) => k.toLowerCase() === refTableDraft.toLowerCase()
    );
    const sampleRow = liveKey ? liveTablesMap[liveKey]?.[0] : undefined;
    return sampleRow ? Object.keys(sampleRow) : [];
  }, [refTableDraft, platformMeta.app_column_configs, liveTablesMap]);

  // Formula validation & live preview
  const formulaValidation = useMemo(() => {
    if (!formulaDraft.trim()) return { valid: true, error: undefined };
    return validateFormulaSyntax(formulaDraft);
  }, [formulaDraft]);

  const formulaSamplePreview = useMemo(() => {
    if (!formulaDraft.trim() || !modalTarget) return null;
    const liveKey = Object.keys(liveTablesMap).find(
      (k) => k.toLowerCase() === modalTarget.tableName.toLowerCase()
    );
    const sampleRow = (liveKey ? liveTablesMap[liveKey]?.[0] : {}) || {};
    return evaluateFormula(formulaDraft, {
      record: sampleRow,
      allTablesData: liveTablesMap,
    });
  }, [formulaDraft, modalTarget, liveTablesMap]);

  return (
    <ColumnContextMenuContext.Provider
      value={{
        isDesignMode,
        setIsDesignMode,
        openColumnContextMenu,
        openColumnEditorDirect,
        requestDestructiveConfirmation,
        openInStudioHandler: onOpenInStudio,
      }}
    >
      <div className={isDesignMode ? 'erp-design-mode-active' : ''}>
        {children}
      </div>

      {/* Floating Right-Click Context Menu (POPOVER dismissal policy: non-modal, no backdrop) */}
      {menuTarget && activeColConfig && (
        <div
          ref={contextMenuRef}
          data-erp-overlay="true"
          data-testid="column-context-menu"
          className="fixed z-[120] w-68 bg-white rounded-xl border border-slate-200 shadow-2xl py-1.5 text-xs text-slate-700 select-none"
          style={{ left: menuTarget.x, top: menuTarget.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-2 border-b border-slate-100 bg-slate-50/80">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900 truncate">
                {resolveColumnDisplayLabel(
                  menuTarget.tableName,
                  menuTarget.columnName,
                  platformMeta.app_column_configs
                )}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-mono text-[10px] font-semibold">
                {activeColConfig.data_type}
              </span>
            </div>
            <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
              DB: {menuTarget.tableName}.[{menuTarget.columnName}]
            </div>
          </div>

          <div className="py-1 max-h-[340px] overflow-y-auto">
            <button
              type="button"
              onClick={() => openModalWithMode('FULL_CONFIG')}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-blue-50 hover:text-blue-700 font-medium transition-colors cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-blue-600" />
              Configure Column
            </button>
            <button
              type="button"
              onClick={() => openModalWithMode('DISPLAY_NAME')}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Type className="w-3.5 h-3.5 text-slate-500" />
              Change Display Name
            </button>
            <button
              type="button"
              onClick={() => openModalWithMode('DATA_TYPE')}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 text-slate-500" />
              Change Field Type
            </button>
            <button
              type="button"
              onClick={() => openModalWithMode('FORMULA')}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5 text-indigo-600" />
              Configure Formula
            </button>
            <button
              type="button"
              onClick={() => openModalWithMode('DROPDOWN')}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <ListFilter className="w-3.5 h-3.5 text-emerald-600" />
              Configure Dropdown
            </button>
            <button
              type="button"
              onClick={() => openModalWithMode('REFERENCE')}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5 text-amber-600" />
              Configure Reference
            </button>
            <button
              type="button"
              onClick={() => openModalWithMode('DEFAULT_VALUE')}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-purple-600" />
              Set Default Value
            </button>
            <button
              type="button"
              onClick={() => openModalWithMode('VISIBILITY_EDITABILITY')}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-slate-500" />
              Visibility, Editable & Validation
            </button>
            <button
              type="button"
              onClick={handleToggleRequiredImmediate}
              className="w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <CheckSquare className="w-3.5 h-3.5 text-slate-500" />
                Set Required / Optional
              </span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  activeColConfig.is_required
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {activeColConfig.is_required ? 'REQUIRED' : 'OPTIONAL'}
              </span>
            </button>

            {/* Resize Column Quick Selector */}
            <div className="px-3 py-1.5 flex items-center justify-between border-t border-slate-100 mt-1">
              <span className="flex items-center gap-2 text-slate-600 text-[11px]">
                <Maximize2 className="w-3.5 h-3.5 text-slate-400" />
                Resize Width
              </span>
              <div className="flex items-center gap-1">
                {(['sm', 'md', 'lg', 'auto'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => handleResizeImmediate(w)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase cursor-pointer ${
                      (activeColConfig.width || 'md') === w
                        ? 'bg-blue-600 text-white font-bold'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleFreezeImmediate}
              className="w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                {activeColConfig.is_frozen ? (
                  <Unlock className="w-3.5 h-3.5 text-blue-600" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                )}
                {activeColConfig.is_frozen ? 'Unfreeze Column' : 'Freeze Column'}
              </span>
              {activeColConfig.is_frozen && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">
                  FROZEN
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleWrapImmediate}
              className="w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <WrapText className="w-3.5 h-3.5 text-slate-500" />
                {activeColConfig.wrap_text ? 'Truncate Text' : 'Wrap Text'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openModalWithMode('DB_MAPPING')}
              className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 text-slate-500" />
              View Database Mapping
            </button>

            {onOpenInStudio && (
              <button
                type="button"
                onClick={() => {
                  const t = menuTarget;
                  setMenuTarget(null);
                  onOpenInStudio(t.tableName, t.viewId, t.columnName);
                }}
                className="w-full px-3 py-1.5 text-left flex items-center gap-2.5 hover:bg-blue-50 text-blue-700 font-semibold transition-colors cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-blue-600" />
                Open in AppSheet Studio
              </button>
            )}
          </div>

          <div className="border-t border-slate-100 pt-1 mt-0.5 flex items-center justify-between px-2">
            <button
              type="button"
              onClick={() => handleMoveColumn('left')}
              className="px-2 py-1 rounded hover:bg-slate-100 text-slate-600 flex items-center gap-1 text-[11px] cursor-pointer"
              title="Move Column Left / Up"
            >
              <ArrowLeft className="w-3 h-3" /> Move Left
            </button>
            <button
              type="button"
              onClick={() => handleMoveColumn('right')}
              className="px-2 py-1 rounded hover:bg-slate-100 text-slate-600 flex items-center gap-1 text-[11px] cursor-pointer"
              title="Move Column Right / Down"
            >
              Move Right <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={handleHideColumn}
              className="px-2 py-1 rounded hover:bg-rose-50 text-rose-600 flex items-center gap-1 text-[11px] cursor-pointer"
              title="Hide Column"
            >
              <EyeOff className="w-3 h-3" /> Hide
            </button>
          </div>
        </div>
      )}

      {/* Column Configuration Editor Panel (Section 2C: EDITOR_PANEL dismissal policy - never discards unsaved work on outside click) */}
      {modalMode && modalTarget && (
        <div
          data-erp-overlay="true"
          data-testid="column-editor-modal"
          className="fixed inset-0 z-[130] bg-slate-900/35 flex items-center justify-center p-4"
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    {modalMode === 'DISPLAY_NAME' && 'Change Display Name'}
                    {modalMode === 'DATA_TYPE' && 'Change Column Data Type'}
                    {modalMode === 'FORMULA' && 'Edit Column Formula'}
                    {modalMode === 'DROPDOWN' && 'Configure Dropdown / Enum Options'}
                    {modalMode === 'REFERENCE' && 'Configure Table Reference (Ref)'}
                    {modalMode === 'DEFAULT_VALUE' && 'Set Initial / Default Value'}
                    {modalMode === 'VISIBILITY_EDITABILITY' &&
                      'Visibility, Editable & Validation Rules'}
                    {modalMode === 'DB_MAPPING' && 'Physical Database Mapping'}
                    {modalMode === 'FULL_CONFIG' && 'Configure Column Properties'}
                  </h3>
                  {isEditorDirty && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                      Unsaved
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                  Physical DB Mapping: {modalTarget.tableName}.[{modalTarget.columnName}]
                </p>
              </div>
              <button
                type="button"
                onClick={handleRequestCloseEditor}
                aria-label="Close modal"
                data-testid="close-column-editor-btn"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {showUnsavedPrompt && (
              <div
                data-testid="editor-unsaved-prompt"
                className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="font-semibold text-amber-900">
                  You have unsaved configuration changes.
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowUnsavedPrompt(false)}
                    className="px-2.5 py-1 rounded border border-amber-300 bg-white text-slate-700 font-medium cursor-pointer"
                  >
                    Continue Editing
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowUnsavedPrompt(false);
                      setIsEditorDirty(false);
                      setModalMode(null);
                      setModalTarget(null);
                    }}
                    className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={commitSaveModal}
                    className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold cursor-pointer"
                  >
                    Save & Activate
                  </button>
                </div>
              </div>
            )}

            <form
              onSubmit={handleSaveModal}
              onChange={() => setIsEditorDirty(true)}
              className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs"
            >
              {modalMode === 'DB_MAPPING' && activeColConfig && (
                <div className="space-y-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Physical Table:</span>
                    <span className="font-mono font-bold text-slate-900">
                      public.&quot;{modalTarget.tableName}&quot;
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Physical Column:</span>
                    <span className="font-mono font-bold text-slate-900">
                      &quot;{modalTarget.columnName}&quot;
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Display Label:</span>
                    <span className="font-semibold text-blue-700">
                      {displayLabelDraft}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Column Kind:</span>
                    <span className="font-mono text-slate-800">
                      {activeColConfig.column_kind}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Bound View ID:</span>
                    <span className="font-mono text-slate-800">
                      {modalTarget.viewId || 'Table Default'}
                    </span>
                  </div>
                </div>
              )}

              {(modalMode === 'DISPLAY_NAME' || modalMode === 'FULL_CONFIG') && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Friendly Display Label
                  </label>
                  <input
                    type="text"
                    value={displayLabelDraft}
                    onChange={(e) => {
                      setDisplayLabelDraft(e.target.value);
                      setIsEditorDirty(true);
                    }}
                    placeholder="e.g. Product Code, Brand, Output Qty"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                    autoFocus={modalMode === 'DISPLAY_NAME'}
                  />
                </div>
              )}

              {(modalMode === 'DATA_TYPE' || modalMode === 'FULL_CONFIG') && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Column Data Type
                    </label>
                    <select
                      value={dataTypeDraft}
                      onChange={(e) => {
                        setDataTypeDraft(e.target.value as ColumnDataType);
                        setIsEditorDirty(true);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-medium"
                    >
                      {DATA_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Column Width
                    </label>
                    <select
                      value={widthDraft}
                      onChange={(e) => {
                        setWidthDraft(e.target.value as 'sm' | 'md' | 'lg' | 'auto');
                        setIsEditorDirty(true);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-medium"
                    >
                      <option value="sm">Compact (SM)</option>
                      <option value="md">Standard (MD)</option>
                      <option value="lg">Wide (LG)</option>
                      <option value="auto">Auto Fit</option>
                    </select>
                  </div>
                </div>
              )}

              {(modalMode === 'FORMULA' || modalMode === 'FULL_CONFIG') && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block font-semibold text-slate-700">
                      App Formula Expression
                    </label>
                    <span className="text-[10px] font-mono text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                      Safe Expression Engine
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={formulaDraft}
                    onChange={(e) => {
                      setFormulaDraft(e.target.value);
                      setIsEditorDirty(true);
                    }}
                    placeholder='e.g. [QTY_IN_STOCK] - [Dispatch_QTY] or CONCATENATE([Product Code], " - ", [Brand])'
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 font-mono text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <div className="flex flex-wrap gap-1">
                    {SUPPORTED_FORMULA_FUNCTIONS.slice(0, 8).map((fn) => (
                      <button
                        key={fn.name}
                        type="button"
                        onClick={() => {
                          setFormulaDraft((prev) => `${prev}${prev ? ' ' : ''}${fn.name}()`);
                          setIsEditorDirty(true);
                        }}
                        className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-mono text-[10px] cursor-pointer"
                      >
                        {fn.name}
                      </button>
                    ))}
                  </div>
                  {formulaDraft.trim() && (
                    <div
                      className={`p-2.5 rounded-lg border text-[11px] font-mono ${
                        formulaValidation.valid
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-800'
                      }`}
                    >
                      {formulaValidation.valid ? (
                        <div className="flex items-center justify-between">
                          <span>Syntax Valid</span>
                          <span>
                            Live Preview:{' '}
                            <strong>
                              {String(formulaSamplePreview?.value ?? '—')}
                            </strong>
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{formulaValidation.error}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {(modalMode === 'DEFAULT_VALUE' || modalMode === 'FULL_CONFIG') && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Initial / Default Value
                  </label>
                  <input
                    type="text"
                    value={defaultValDraft}
                    onChange={(e) => {
                      setDefaultValDraft(e.target.value);
                      setIsEditorDirty(true);
                    }}
                    placeholder='e.g. TODAY(), "HOTPACK", 100'
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900"
                  />
                </div>
              )}

              {(modalMode === 'DROPDOWN' ||
                (modalMode === 'FULL_CONFIG' && dataTypeDraft === 'Enum')) && (
                <div className="space-y-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Static Dropdown Values (Comma-Separated)
                    </label>
                    <input
                      type="text"
                      value={enumOptionsDraft}
                      onChange={(e) => {
                        setEnumOptionsDraft(e.target.value);
                        setIsEditorDirty(true);
                      }}
                      placeholder="e.g. RUNNING, COMPLETED, HOLD"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Dynamic Table / Valid_If Expression
                    </label>
                    <input
                      type="text"
                      value={validIfDraft}
                      onChange={(e) => {
                        setValidIfDraft(e.target.value);
                        setIsEditorDirty(true);
                      }}
                      placeholder="e.g. wms[BIN] or RACK_MASTER[RACK ID]"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Input Control Style
                    </label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['Dropdown', 'Buttons', 'Stack', 'Auto'] as const).map(
                        (mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => {
                              setInputModeDraft(mode);
                              setIsEditorDirty(true);
                            }}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                              inputModeDraft === mode
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white text-slate-700 border-slate-200'
                            }`}
                          >
                            {mode}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>
              )}

              {(modalMode === 'REFERENCE' ||
                (modalMode === 'FULL_CONFIG' && dataTypeDraft === 'Ref')) && (
                <div className="space-y-3 p-3 rounded-xl bg-amber-50/50 border border-amber-200">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Referenced Table (Source Table)
                    </label>
                    <select
                      value={refTableDraft}
                      onChange={(e) => {
                        setRefTableDraft(e.target.value);
                        setIsEditorDirty(true);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900"
                    >
                      {platformMeta.app_table_configs.map((t) => (
                        <option key={t.table_name} value={t.table_name}>
                          {t.table_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Key Column
                      </label>
                      <select
                        value={refKeyColDraft}
                        onChange={(e) => {
                          setRefKeyColDraft(e.target.value);
                          setIsEditorDirty(true);
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900"
                      >
                        {refTargetColumns.map((colName) => (
                          <option key={colName} value={colName}>
                            {colName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Label Column
                      </label>
                      <select
                        value={refLabelColDraft}
                        onChange={(e) => {
                          setRefLabelColDraft(e.target.value);
                          setIsEditorDirty(true);
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-900"
                      >
                        {refTargetColumns.map((colName) => (
                          <option key={colName} value={colName}>
                            {colName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {(modalMode === 'VISIBILITY_EDITABILITY' || modalMode === 'FULL_CONFIG') && (
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="grid grid-cols-3 gap-2">
                    <label className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isVisibleDraft}
                        onChange={(e) => {
                          setIsVisibleDraft(e.target.checked);
                          setIsEditorDirty(true);
                        }}
                      />
                      <span className="font-semibold text-slate-700">Show</span>
                    </label>
                    <label className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isEditableDraft}
                        onChange={(e) => {
                          setIsEditableDraft(e.target.checked);
                          setIsEditorDirty(true);
                        }}
                      />
                      <span className="font-semibold text-slate-700">Editable</span>
                    </label>
                    <label className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isRequiredDraft}
                        onChange={(e) => {
                          setIsRequiredDraft(e.target.checked);
                          setIsEditorDirty(true);
                        }}
                      />
                      <span className="font-semibold text-slate-700">Required</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Show_If Condition
                      </label>
                      <input
                        type="text"
                        value={showIfDraft}
                        onChange={(e) => {
                          setShowIfDraft(e.target.value);
                          setIsEditorDirty(true);
                        }}
                        placeholder="e.g. ISNOTBLANK([Product Code])"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Editable_If Condition
                      </label>
                      <input
                        type="text"
                        value={editableIfDraft}
                        onChange={(e) => {
                          setEditableIfDraft(e.target.value);
                          setIsEditorDirty(true);
                        }}
                        placeholder='e.g. [Status] <> "COMPLETED"'
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-[11px]"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleRequestCloseEditor}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                {modalMode !== 'DB_MAPPING' && (
                  <button
                    type="submit"
                    data-testid="save-activate-column-btn"
                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Save & Activate
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Destructive Action Confirmation Dialog (Section 2B: CONFIRM_DIALOG policy - never closes on outside click or Escape) */}
      {destructiveConfirm && (
        <div
          data-erp-overlay="true"
          data-testid="destructive-confirm-dialog"
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-[150] bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-3.5 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-rose-50 text-rose-600 shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  {destructiveConfirm.title}
                </h3>
                <p className="text-slate-600 leading-relaxed">
                  {destructiveConfirm.message}
                </p>
                {destructiveConfirm.consequences && (
                  <div className="p-2 rounded bg-rose-50 border border-rose-200 text-rose-800 font-medium text-[11px] mt-2">
                    {destructiveConfirm.consequences}
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                data-testid="destructive-cancel-btn"
                onClick={() => setDestructiveConfirm(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="destructive-confirm-btn"
                onClick={async () => {
                  const fn = destructiveConfirm.onConfirm;
                  setDestructiveConfirm(null);
                  await fn();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
              >
                {destructiveConfirm.confirmLabel || 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Toast */}
      {toastText && (
        <div className="fixed bottom-4 right-4 z-[140] bg-slate-900 text-white px-3.5 py-2 rounded-lg shadow-xl text-xs font-medium flex items-center gap-2">
          <Check className="w-3.5 h-3.5 text-emerald-400" />
          <span>{toastText}</span>
        </div>
      )}
    </ColumnContextMenuContext.Provider>
  );
};
