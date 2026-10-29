import React, { useMemo, useState } from 'react';
import {
  Trash2,
  Check,
  X,
  AlertCircle,
  MoreVertical,
  GripVertical,
  Eye,
  Sliders,
  Lock,
  Search,
  Plus,
} from 'lucide-react';
import { useErpData } from '../lib/supabase';
import { DepartmentSide } from '../types/database';
import {
  resolveColumnDisplayLabel,
  reorderColumnsByDrag,
  updateColumnInMetadata,
} from '../lib/metadataEngine';
import { evaluateFormula } from '../lib/formulaEngine';
import { extractPrimaryKeyValue, resolveTableEntry } from '../lib/realtimeSyncEngine';
import { useColumnContextMenu } from './GlobalColumnContextMenu';
import { AppDataType, AppColumnConfigRecord } from '../lib/platformMetadata';

export interface SyncedColumnDef {
  key: string;
  label: string;
  align: 'left' | 'center' | 'right';
  isNumeric?: boolean;
  formula?: string;
  width?: 'sm' | 'md' | 'lg' | 'auto';
  isFrozen?: boolean;
  wrapText?: boolean;
}

interface SyncedTableProps {
  tableName: string;
  dashboardId?: string;
  viewId?: string;
  title?: string;
  rows: Array<Record<string, unknown>>;
  rowKey?: (row: Record<string, unknown>, idx: number) => string;
  side?: DepartmentSide;
  onDeleteRow?: (id: string, row: Record<string, unknown>) => void;
  emptyMessage?: string;
  maxRows?: number;
  showAllColumns?: boolean;
  extraColumns?: Array<{
    header: string;
    align?: 'left' | 'center' | 'right';
    render: (row: Record<string, unknown>) => React.ReactNode;
  }>;
}

const WIDTH_CLASS_MAP: Record<string, string> = {
  sm: 'w-20 min-w-[72px] max-w-[120px]',
  md: 'min-w-[92px] max-w-[200px]',
  lg: 'min-w-[180px] max-w-[340px]',
  auto: 'w-auto',
};

function isQuantitativeColumn(colName: string, dataType?: AppDataType): boolean {
  const lower = colName.toLowerCase().trim();
  if (
    lower.includes('job') ||
    lower.includes('id') ||
    lower.includes('doc_no') ||
    lower.includes('batch') ||
    lower.includes('barcode') ||
    lower.includes('po_no') ||
    lower.includes('box_from') ||
    lower.includes('box_to') ||
    lower.includes('pallet')
  ) {
    return false;
  }
  return (
    lower.includes('qty') ||
    lower.includes('balance') ||
    lower === 'packing' ||
    dataType === 'Decimal' ||
    dataType === 'Integer' ||
    dataType === 'Currency'
  );
}

export const SyncedTable: React.FC<SyncedTableProps> = ({
  tableName,
  dashboardId,
  viewId,
  title,
  rows,
  rowKey,
  side,
  onDeleteRow,
  emptyMessage = 'No records found.',
  maxRows = 50,
  showAllColumns = false,
  extraColumns,
}) => {
  const {
    platformMeta,
    savePlatformMetadata,
    productMaster,
    gfg,
    liveTablesMap,
    getPermissionsForSide,
    currentUser,
    updateRecord,
    tableSyncRegistry,
  } = useErpData();
  const perms = getPermissionsForSide(side);
  const {
    isDesignMode,
    openColumnContextMenu,
    requestDestructiveConfirmation,
    openInStudioHandler,
  } = useColumnContextMenu();

  const isAuthorizedAdmin =
    currentUser.role === 'SUPERADMIN' || currentUser.role === 'ADMIN';

  const [editingCell, setEditingCell] = useState<{
    rowId: string;
    colKey: string;
    value: string;
    expectedVersion?: number;
  } | null>(null);
  const [tableNotice, setTableNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [draggedColKey, setDraggedColKey] = useState<string | null>(null);
  const [dragOverColKey, setDragOverColKey] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isAddColOpen, setIsAddColOpen] = useState<boolean>(false);
  const [newColName, setNewColName] = useState<string>('');
  const [newColType, setNewColType] = useState<AppDataType>('Text');
  const [newColFormula, setNewColFormula] = useState<string>('');

  const tableEntry = useMemo(
    () => resolveTableEntry(tableName, tableSyncRegistry),
    [tableName, tableSyncRegistry]
  );

  const prodMap = useMemo(() => {
    const map = new Map<string, (typeof productMaster)[number]>();
    for (const p of productMaster) {
      if (p['Product Code']) map.set(p['Product Code'].toUpperCase(), p);
      if (p.PRODUCT_CODE) map.set(p.PRODUCT_CODE.toUpperCase(), p);
    }
    return map;
  }, [productMaster]);

  const gfgMap = useMemo(() => {
    const map = new Map<string, (typeof gfg)[number]>();
    for (const item of gfg) {
      if (item.GFG_UID) map.set(item.GFG_UID, item);
    }
    return map;
  }, [gfg]);

  const matchedView = useMemo(() => {
    if (viewId) {
      const byId = platformMeta.app_view_configs.find((v) => v.view_id === viewId);
      if (byId) return byId;
    }
    if (dashboardId) {
      const normDash = dashboardId.replace(/-/g, '_').toLowerCase();
      const byDash = platformMeta.app_view_configs.find(
        (v) =>
          v.target_dashboard_id &&
          v.target_dashboard_id.replace(/-/g, '_').toLowerCase() === normDash
      );
      if (byDash) return byDash;
    }
    return platformMeta.app_view_configs.find(
      (v) => v.table_name.toLowerCase() === tableName.toLowerCase()
    );
  }, [platformMeta.app_view_configs, viewId, dashboardId, tableName]);

  const hiddenColumnsList = useMemo(() => {
    const tableCols = platformMeta.app_column_configs.filter(
      (c) =>
        c.table_name.toLowerCase() === tableName.toLowerCase() &&
        c.column_name !== '_RowNumber'
    );
    const viewHidden = new Set(
      (matchedView?.hidden_columns || []).map((c) => c.toLowerCase())
    );
    return tableCols.filter((c) =>
      isDesignMode
        ? c.is_visible === false || viewHidden.has(c.column_name.toLowerCase())
        : viewHidden.has(c.column_name.toLowerCase())
    );
  }, [platformMeta.app_column_configs, matchedView, tableName, isDesignMode]);

  const columns: SyncedColumnDef[] = useMemo(() => {
    const tableCols = platformMeta.app_column_configs
      .filter((c) => c.table_name.toLowerCase() === tableName.toLowerCase())
      .sort((a, b) => a.display_order - b.display_order);

    const colMap = new Map(tableCols.map((c) => [c.column_name.toLowerCase(), c]));
    const viewHidden = new Set(
      (matchedView?.hidden_columns || []).map((c) => c.toLowerCase())
    );

    if (!showAllColumns && matchedView && matchedView.visible_columns.length > 0) {
      // Also include any user-created CALCULATED columns added to this table that aren't hidden or internal ref labels
      const extraCalculatedCols = tableCols
        .filter(
          (c) =>
            c.column_kind === 'CALCULATED' &&
            !c.is_label &&
            c.column_name.toUpperCase() !== 'LABEL' &&
            c.is_visible !== false &&
            !viewHidden.has(c.column_name.toLowerCase()) &&
            !matchedView.visible_columns.some(
              (vc) => vc.toLowerCase() === c.column_name.toLowerCase()
            )
        )
        .map((c) => c.column_name);

      const candidateCols = [...matchedView.visible_columns, ...extraCalculatedCols];

      const resolved = candidateCols
        .filter((colName) => {
          if (viewHidden.has(colName.toLowerCase())) return false;
          const schemaCol = colMap.get(colName.toLowerCase());
          return schemaCol ? schemaCol.is_visible !== false : true;
        })
        .map((colName): SyncedColumnDef => {
          const schemaCol = colMap.get(colName.toLowerCase());
          const label = resolveColumnDisplayLabel(
            tableName,
            colName,
            platformMeta.app_column_configs
          );
          const isNumeric = isQuantitativeColumn(colName, schemaCol?.data_type);
          const viewWidth = matchedView.column_widths?.[colName];
          return {
            key: colName,
            label,
            align: isNumeric ? 'right' : 'left',
            isNumeric,
            formula: schemaCol?.formula,
            width: viewWidth || schemaCol?.width || 'md',
            isFrozen: Boolean(schemaCol?.is_frozen),
            wrapText: Boolean(schemaCol?.wrap_text),
          };
        });

      if (resolved.length > 0) {
        return resolved;
      }
    }

    if (tableCols.length > 0) {
      const schemaResolved = tableCols
        .filter(
          (c) =>
            c.column_name !== '_RowNumber' &&
            c.is_visible !== false &&
            c.column_name.toUpperCase() !== 'LABEL'
        )
        .map((schemaCol): SyncedColumnDef => {
          const colName = schemaCol.column_name;
          const isNumeric = isQuantitativeColumn(colName, schemaCol.data_type);
          return {
            key: colName,
            label: resolveColumnDisplayLabel(
              tableName,
              colName,
              platformMeta.app_column_configs
            ),
            align: isNumeric ? 'right' : 'left',
            isNumeric,
            formula: schemaCol.formula,
            width: schemaCol.width || 'md',
            isFrozen: Boolean(schemaCol.is_frozen),
            wrapText: Boolean(schemaCol.wrap_text),
          };
        });

      if (schemaResolved.length > 0) {
        return schemaResolved;
      }
    }

    const fallbackKeys = ['Product Code', 'Brand', 'Description', 'Unit', 'Qty'];
    return fallbackKeys
      .filter((colName) => {
        if (viewHidden.has(colName.toLowerCase())) return false;
        const schemaCol = colMap.get(colName.toLowerCase());
        return schemaCol ? schemaCol.is_visible !== false : true;
      })
      .map((colName) => {
        const schemaCol = colMap.get(colName.toLowerCase());
        const isNumeric =
          colName === 'Qty' ||
          schemaCol?.data_type === 'Decimal' ||
          schemaCol?.data_type === 'Integer';
        return {
          key: colName,
          label: resolveColumnDisplayLabel(
            tableName,
            colName,
            platformMeta.app_column_configs
          ),
          align: isNumeric ? 'right' : 'left',
          isNumeric,
          formula: schemaCol?.formula,
          width: schemaCol?.width || 'md',
          isFrozen: Boolean(schemaCol?.is_frozen),
          wrapText: Boolean(schemaCol?.wrap_text),
        };
      });
  }, [platformMeta.app_column_configs, matchedView, tableName, showAllColumns]);

  const handleRestoreHiddenColumn = (colName: string) => {
    let nextBundle = updateColumnInMetadata(platformMeta, tableName, colName, {
      is_visible: true,
    });
    if (matchedView) {
      nextBundle = {
        ...nextBundle,
        app_view_configs: nextBundle.app_view_configs.map((v) =>
          v.view_id === matchedView.view_id
            ? {
                ...v,
                hidden_columns: (v.hidden_columns || []).filter(
                  (c) => c.toLowerCase() !== colName.toLowerCase()
                ),
                visible_columns: v.visible_columns.some(
                  (c) => c.toLowerCase() === colName.toLowerCase()
                )
                  ? v.visible_columns
                  : [...v.visible_columns, colName],
              }
            : v
        ),
      };
    }
    savePlatformMetadata(nextBundle);
  };

  const handleColumnDrop = (targetColKey: string) => {
    if (!draggedColKey || draggedColKey === targetColKey) {
      setDraggedColKey(null);
      setDragOverColKey(null);
      return;
    }
    const nextBundle = reorderColumnsByDrag(
      platformMeta,
      tableName,
      draggedColKey,
      targetColKey,
      matchedView?.view_id
    );
    savePlatformMetadata(nextBundle);
    setDraggedColKey(null);
    setDragOverColKey(null);
  };

  const resolveCellValue = (
    row: Record<string, unknown>,
    col: SyncedColumnDef
  ): string | number => {
    const colKey = col.key;
    const lower = colKey.toLowerCase();

    if (col.formula && col.formula.trim() !== '') {
      const evalRes = evaluateFormula(col.formula, {
        record: row,
        allTablesData: liveTablesMap,
      });
      if (evalRes.error === null && evalRes.value !== null && evalRes.value !== '') {
        return typeof evalRes.value === 'number'
          ? evalRes.value
          : String(evalRes.value);
      }
    }

    if (row[colKey] !== undefined && row[colKey] !== null && row[colKey] !== '') {
      return col.isNumeric ? Number(row[colKey]) || 0 : String(row[colKey]);
    }

    const gfgRef = row.GFG_UID ? gfgMap.get(String(row.GFG_UID)) : undefined;

    const rawCode = String(
      row['Product Code'] ??
        row.PRODUCT_CODE ??
        row['PRODUCT CODE'] ??
        row.RM_Product_Code ??
        row.part_no ??
        gfgRef?.['Product Code'] ??
        ''
    ).trim();

    const prod = rawCode ? prodMap.get(rawCode.toUpperCase()) : undefined;

    if (
      lower === 'product code' ||
      lower === 'product_code' ||
      lower === 'rm_product_code'
    ) {
      return rawCode || '—';
    }

    if (
      lower === 'brand' ||
      lower === 'rm supplier' ||
      lower === 'paper supplier' ||
      lower === 'suppl'
    ) {
      const val =
        row.Brand ??
        row['RM Supplier'] ??
        row['PAPER SUPPLIER'] ??
        row.suppl ??
        gfgRef?.Brand ??
        prod?.Brand ??
        prod?.suppl ??
        'HOTPACK';
      return String(val || 'HOTPACK');
    }

    if (
      lower === 'description' ||
      lower === 'product description' ||
      lower === 'des'
    ) {
      const val =
        row.Description ??
        row['PRODUCT DESCRIPTION'] ??
        row.des ??
        gfgRef?.Description ??
        prod?.Description ??
        prod?.des ??
        '—';
      return String(val || '—');
    }

    if (lower === 'unit') {
      const val =
        row.Unit ??
        row.UNIT ??
        row.unit ??
        gfgRef?.UNIT ??
        prod?.UNIT ??
        prod?.unit ??
        'CTN';
      return String(val || 'CTN');
    }

    if (
      lower === 'qty' ||
      lower === 'balance_qty' ||
      lower === 'balance' ||
      lower === 'transfer_qty' ||
      lower === 'qty_in_stock' ||
      lower === 'packing'
    ) {
      const fallback =
        row.Balance_QTY ??
        row.BALANCE ??
        row.Qty ??
        row.QTY ??
        row.Transfer_QTY ??
        row.QTY_IN_STOCK ??
        row.RM_Consumed_Qty ??
        row.PACKING ??
        0;
      return Number(fallback) || 0;
    }

    const matchingKey = Object.keys(row).find((k) => k.toLowerCase() === lower);
    if (matchingKey && row[matchingKey] !== undefined && row[matchingKey] !== null) {
      return String(row[matchingKey]);
    }
    return '—';
  };

  const handleSaveInlineEdit = async () => {
    if (!editingCell) return;
    const { rowId, colKey, value, expectedVersion } = editingCell;
    const targetCol = columns.find((c) => c.key === colKey);
    const parsedVal: string | number = targetCol?.isNumeric ? Number(value) : value;

    const patch: Record<string, unknown> = { [colKey]: parsedVal };
    if (colKey.toLowerCase() === 'description') {
      patch.Description = parsedVal;
      patch.des = parsedVal;
    } else if (colKey.toLowerCase() === 'qty') {
      patch.Qty = parsedVal;
      patch.QTY = parsedVal;
      patch.Balance_QTY = parsedVal;
      patch.QTY_IN_STOCK = parsedVal;
    }

    const res = await updateRecord(tableName, rowId, patch, expectedVersion);
    setEditingCell(null);
    if (!res.ok) {
      setTableNotice({
        type: 'err',
        text: res.conflict
          ? `Concurrency conflict: ${res.error}`
          : res.error || 'Failed to update record.',
      });
      setTimeout(() => setTableNotice(null), 4000);
    }
  };

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      columns.some((col) => {
        const val = String(resolveCellValue(row, col) ?? '').toLowerCase();
        return val.includes(q);
      })
    );
  }, [rows, searchQuery, columns]);

  const displayRows = filteredRows.slice(0, maxRows);
  const canDelete = Boolean(perms.canDelete && onDeleteRow);
  const resolvedTitle = title ?? matchedView?.view_name;

  const handleQuickCreateColumn = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newColName.trim();
    if (!cleanName) return;

    const existing = platformMeta.app_column_configs.find(
      (c) =>
        c.table_name.toLowerCase() === tableName.toLowerCase() &&
        c.column_name.toLowerCase() === cleanName.toLowerCase()
    );
    if (existing) {
      setTableNotice({
        type: 'err',
        text: `Column "${cleanName}" already exists in ${tableName}.`,
      });
      return;
    }

    const tableCols = platformMeta.app_column_configs.filter(
      (c) => c.table_name.toLowerCase() === tableName.toLowerCase()
    );
    const nextOrder =
      tableCols.reduce((max, c) => Math.max(max, c.display_order || 0), 0) + 1;
    const isCalculated = Boolean(newColFormula.trim());

    const createdCol: AppColumnConfigRecord = {
      id: `COL-${tableName}-${cleanName}-${Date.now()}`,
      table_name: tableName,
      column_name: cleanName,
      display_label: cleanName.replace(/_/g, ' '),
      data_type: newColType,
      column_kind: isCalculated ? 'CALCULATED' : 'PHYSICAL',
      width: 'md',
      alignment: ['Integer', 'Decimal', 'Currency', 'Percentage'].includes(
        newColType
      )
        ? 'right'
        : 'left',
      is_key: false,
      is_label: false,
      is_required: false,
      is_visible: true,
      is_editable: !isCalculated,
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
      formula: newColFormula.trim(),
      display_order: nextOrder,
    };

    const nextViewConfigs = platformMeta.app_view_configs.map((v) => {
      if (v.table_name.toLowerCase() !== tableName.toLowerCase()) return v;
      if (
        v.visible_columns.some(
          (vc) => vc.toLowerCase() === cleanName.toLowerCase()
        )
      ) {
        return v;
      }
      return {
        ...v,
        visible_columns: [...v.visible_columns, cleanName],
      };
    });

    savePlatformMetadata({
      ...platformMeta,
      updated_at: new Date().toISOString(),
      app_column_configs: [...platformMeta.app_column_configs, createdCol],
      app_view_configs: nextViewConfigs,
    });

    setNewColName('');
    setNewColFormula('');
    setIsAddColOpen(false);
    setTableNotice({
      type: 'ok',
      text: `Added column "${cleanName}" to ${tableName} and synced across views & forms.`,
    });
    setTimeout(() => setTableNotice(null), 3500);
  };

  return (
    <div
      data-testid={`synced-table-${tableName}`}
      className={`bg-white rounded-xl border shadow-xs overflow-hidden flex flex-col max-h-full min-h-0 ${
        isDesignMode
          ? 'border-blue-400 ring-2 ring-blue-100'
          : 'border-slate-200/80'
      }`}
    >
      <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-white">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 truncate">
            {resolvedTitle || tableName}
          </h3>
          {isDesignMode && (
            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-mono text-[10px] font-semibold">
              {tableName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Live Column-Aware Search Input */}
          <div className="relative">
            <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter columns..."
              aria-label={`Search ${resolvedTitle || tableName}`}
              data-testid={`table-search-${tableName}`}
              className="w-32 sm:w-44 pl-6 pr-2 py-1 text-[11px] bg-slate-50 border border-slate-200 rounded focus:bg-white focus:border-blue-500 focus:outline-none text-slate-800"
            />
          </div>

          {isAuthorizedAdmin && hiddenColumnsList.length > 0 && (
            <div className="flex items-center gap-1">
              {hiddenColumnsList.slice(0, 3).map((hc) => (
                <button
                  key={hc.column_name}
                  type="button"
                  onClick={() => handleRestoreHiddenColumn(hc.column_name)}
                  title={`Show hidden column ${hc.display_label}`}
                  className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-700 text-[10px] font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Eye className="w-2.5 h-2.5" />
                  <span>+{hc.display_label}</span>
                </button>
              ))}
            </div>
          )}

          {isAuthorizedAdmin && (
            <button
              type="button"
              onClick={() => setIsAddColOpen((prev) => !prev)}
              title={`Add a new column to ${tableName}`}
              data-testid={`quick-add-col-btn-${tableName}`}
              className="px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-700 text-[11px] font-medium text-slate-600 flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3 text-blue-600" />
              <span className="hidden sm:inline">+ Col</span>
            </button>
          )}

          {isAuthorizedAdmin && openInStudioHandler && (
            <button
              type="button"
              onClick={() => openInStudioHandler(tableName, matchedView?.view_id)}
              title="Configure this view & table in AppSheet Studio"
              data-testid={`configure-view-btn-${tableName}`}
              className="px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-700 text-[11px] font-medium text-slate-600 flex items-center gap-1 cursor-pointer"
            >
              <Sliders className="w-3 h-3" />
              <span className="hidden sm:inline">Configure</span>
            </button>
          )}

          <span className="text-[11px] font-mono text-slate-400">
            {filteredRows.length} {filteredRows.length === 1 ? 'record' : 'records'}
          </span>
        </div>
      </div>

      {isAddColOpen && isAuthorizedAdmin && (
        <form
          onSubmit={handleQuickCreateColumn}
          data-testid={`quick-add-col-form-${tableName}`}
          className="px-4 py-2.5 border-b border-blue-100 bg-blue-50/40 flex flex-wrap items-center gap-2 text-xs shrink-0"
        >
          <span className="font-semibold text-blue-900">
            New Column ({tableName}):
          </span>
          <input
            type="text"
            value={newColName}
            onChange={(e) => setNewColName(e.target.value)}
            placeholder="Column Name (e.g. Shift_Lead)"
            data-testid={`quick-add-col-name-${tableName}`}
            required
            className="px-2.5 py-1 rounded border border-slate-300 bg-white font-mono text-xs w-44"
          />
          <select
            value={newColType}
            onChange={(e) => setNewColType(e.target.value as AppDataType)}
            className="px-2 py-1 rounded border border-slate-300 bg-white text-xs"
          >
            {(
              [
                'Text',
                'Decimal',
                'Integer',
                'Enum',
                'Ref',
                'Date',
                'Boolean',
                'Currency',
              ] as AppDataType[]
            ).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={newColFormula}
            onChange={(e) => setNewColFormula(e.target.value)}
            placeholder="Optional =Formula (e.g. [Qty] * 2)"
            className="px-2.5 py-1 rounded border border-slate-300 bg-white font-mono text-xs w-48"
          />
          <button
            type="submit"
            data-testid={`quick-add-col-save-${tableName}`}
            className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
          >
            Add Column
          </button>
          <button
            type="button"
            onClick={() => setIsAddColOpen(false)}
            className="px-2 py-1 rounded text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            Cancel
          </button>
        </form>
      )}

      {tableNotice && (
        <div
          className={`px-4 py-2 border-b text-xs flex items-center justify-between ${
            tableNotice.type === 'err'
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-blue-50 border-blue-200 text-blue-900'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{tableNotice.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setTableNotice(null)}
            className="text-[11px] underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-auto max-h-[calc(100vh-230px)]">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_0_#e2e8f0]">
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {columns.map((col) => {
                const widthCls = WIDTH_CLASS_MAP[col.width || 'md'] || WIDTH_CLASS_MAP.md;
                const isDragTarget = dragOverColKey === col.key;
                return (
                  <th
                    key={col.key}
                    data-testid={`col-header-${tableName}-${col.key}`}
                    data-erp-table={tableName}
                    data-erp-column={col.key}
                    data-erp-view={matchedView?.view_id}
                    draggable={isAuthorizedAdmin}
                    onDragStart={(e) => {
                      if (!isAuthorizedAdmin) return;
                      setDraggedColKey(col.key);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', col.key);
                    }}
                    onDragOver={(e) => {
                      if (!isAuthorizedAdmin || !draggedColKey) return;
                      e.preventDefault();
                      if (dragOverColKey !== col.key) {
                        setDragOverColKey(col.key);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverColKey === col.key) {
                        setDragOverColKey(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleColumnDrop(col.key);
                    }}
                    title={
                      isAuthorizedAdmin
                        ? 'Drag to reorder • Right-click or click ⋮ to configure column'
                        : col.label
                    }
                    className={`group py-2.5 px-3.5 bg-slate-50 select-none transition-colors ${widthCls} ${
                      col.isFrozen ? 'sticky left-0 z-20 bg-slate-100 shadow-[1px_0_0_0_#e2e8f0]' : ''
                    } ${
                      isDragTarget
                        ? 'bg-blue-100/80 ring-2 ring-inset ring-blue-500'
                        : isDesignMode
                          ? 'hover:bg-blue-50/80 cursor-pointer'
                          : 'hover:bg-slate-100 cursor-context-menu'
                    } ${
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                          ? 'text-center'
                          : 'text-left'
                    }`}
                  >
                    <div
                      className={`flex items-center gap-1 ${
                        col.align === 'right'
                          ? 'justify-end'
                          : col.align === 'center'
                            ? 'justify-center'
                            : 'justify-between'
                      }`}
                    >
                      <span className="flex items-center gap-1 truncate">
                        {isAuthorizedAdmin && (
                          <GripVertical className="w-3 h-3 text-slate-300 opacity-0 group-hover:opacity-100 shrink-0 cursor-grab" />
                        )}
                        {col.isFrozen && <Lock className="w-2.5 h-2.5 text-blue-600 shrink-0" />}
                        <span className="truncate">{col.label}</span>
                      </span>

                      {isAuthorizedAdmin && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openColumnContextMenu(
                              e,
                              tableName,
                              col.key,
                              matchedView?.view_id
                            );
                          }}
                          aria-label={`Configure column ${col.label}`}
                          className={`p-0.5 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700 shrink-0 cursor-pointer ${
                            isDesignMode
                              ? 'opacity-100 text-blue-600'
                              : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          <MoreVertical className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </th>
                );
              })}
              {extraColumns?.map((extra, idx) => (
                <th
                  key={`extra-${idx}`}
                  className={`py-2.5 px-4 bg-slate-50 ${
                    extra.align === 'right'
                      ? 'text-right'
                      : extra.align === 'center'
                        ? 'text-center'
                        : 'text-left'
                  }`}
                >
                  {extra.header}
                </th>
              ))}
              {canDelete && <th className="py-2.5 px-3 bg-slate-50 text-right w-10"></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {displayRows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + (extraColumns?.length || 0) + (canDelete ? 1 : 0)}
                  className="py-8 text-center text-slate-400"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              displayRows.map((row, idx) => {
                const pkVal = extractPrimaryKeyValue(row, tableEntry.primaryKey);
                const key = rowKey ? rowKey(row, idx) : pkVal || String(idx);
                return (
                  <tr key={`${key}__${idx}`} className="hover:bg-slate-50/80 transition-colors">
                    {columns.map((col) => {
                      const val = resolveCellValue(row, col);
                      const lowerKey = col.key.toLowerCase();
                      const isCode =
                        lowerKey === 'product code' || lowerKey === 'product_code';
                      const isBrand = lowerKey === 'brand' || lowerKey === 'suppl';
                      const isUnit = lowerKey === 'unit';
                      const isEditingThis =
                        editingCell?.rowId === (pkVal || key) &&
                        editingCell?.colKey === col.key;
                      const widthCls = WIDTH_CLASS_MAP[col.width || 'md'] || WIDTH_CLASS_MAP.md;

                      return (
                        <td
                          key={col.key}
                          data-erp-table={tableName}
                          data-erp-column={col.key}
                          data-erp-view={matchedView?.view_id}
                          onDoubleClick={() => {
                            if (!perms.canEdit || col.formula) return;
                            setEditingCell({
                              rowId: pkVal || key,
                              colKey: col.key,
                              value: String(val === '—' ? '' : val),
                              expectedVersion:
                                row._version !== undefined ? Number(row._version) : undefined,
                            });
                          }}
                          title={
                            perms.canEdit && !col.formula
                              ? 'Double-click to edit • Right-click to configure column'
                              : undefined
                          }
                          className={`py-2.5 px-3.5 ${widthCls} ${
                            col.isFrozen
                              ? 'sticky left-0 z-10 bg-white shadow-[1px_0_0_0_#f1f5f9]'
                              : ''
                          } ${
                            col.align === 'right'
                              ? 'text-right font-mono font-bold text-slate-900'
                              : col.align === 'center'
                                ? 'text-center'
                                : 'text-left'
                          } ${
                            isCode
                              ? 'font-mono font-bold text-slate-900'
                              : isBrand
                                ? 'font-semibold text-slate-700'
                                : isUnit
                                  ? 'font-mono text-slate-600'
                                  : col.wrapText
                                    ? 'text-slate-600 whitespace-normal break-words'
                                    : 'text-slate-600 truncate'
                          }`}
                        >
                          {isEditingThis ? (
                            <span
                              className="inline-flex items-center gap-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type={col.isNumeric ? 'number' : 'text'}
                                value={editingCell.value}
                                autoFocus
                                onChange={(e) =>
                                  setEditingCell((prev) =>
                                    prev ? { ...prev, value: e.target.value } : null
                                  )
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    void handleSaveInlineEdit();
                                  } else if (e.key === 'Escape') {
                                    setEditingCell(null);
                                  }
                                }}
                                className="w-28 px-1.5 py-0.5 text-xs bg-white border border-blue-500 rounded font-mono text-slate-900"
                              />
                              <button
                                type="button"
                                onClick={() => void handleSaveInlineEdit()}
                                className="p-0.5 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer"
                                title="Save"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCell(null)}
                                className="p-0.5 text-slate-400 hover:bg-slate-100 rounded cursor-pointer"
                                title="Cancel"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          ) : (
                            val
                          )}
                        </td>
                      );
                    })}
                    {extraColumns?.map((extra, extraIdx) => (
                      <td
                        key={`extra-cell-${extraIdx}`}
                        className={`py-2.5 px-4 ${
                          extra.align === 'right'
                            ? 'text-right'
                            : extra.align === 'center'
                              ? 'text-center'
                              : 'text-left'
                        }`}
                      >
                        {extra.render(row)}
                      </td>
                    ))}
                    {canDelete && (
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            requestDestructiveConfirmation({
                              title: `Delete Record (${key})`,
                              message: `Are you sure you want to permanently delete record "${key}" from ${tableName}?`,
                              consequences:
                                'This action will remove the record from the database and synchronize across all connected views.',
                              confirmLabel: 'Delete Record',
                              onConfirm: () => {
                                onDeleteRow?.(key, row);
                              },
                            });
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Delete row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
          {displayRows.length > 0 && columns.some((c) => c.isNumeric) && (
            <tfoot className="bg-slate-50/90 border-t border-slate-200 text-[11px] font-bold text-slate-700">
              <tr>
                {columns.map((col, cIdx) => {
                  if (cIdx === 0 && !col.isNumeric) {
                    return (
                      <td
                        key={`foot-${col.key}`}
                        className="py-2 px-3.5 uppercase tracking-wider text-slate-500"
                      >
                        Total ({displayRows.length})
                      </td>
                    );
                  }
                  if (col.isNumeric) {
                    const sum = displayRows.reduce((acc, row) => {
                      const raw = resolveCellValue(row, col);
                      const num = Number(String(raw).replace(/,/g, ''));
                      return acc + (Number.isFinite(num) ? num : 0);
                    }, 0);
                    return (
                      <td
                        key={`foot-${col.key}`}
                        data-testid={`table-total-${tableName}-${col.key}`}
                        className="py-2 px-3.5 text-right font-mono text-slate-900"
                      >
                        {Math.round(sum * 100) / 100}
                      </td>
                    );
                  }
                  return <td key={`foot-${col.key}`} className="py-2 px-3.5" />;
                })}
                {extraColumns?.map((_, eIdx) => (
                  <td key={`foot-extra-${eIdx}`} className="py-2 px-4" />
                ))}
                {canDelete && <td className="py-2 px-3" />}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};
