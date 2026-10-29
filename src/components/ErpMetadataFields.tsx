import React, { useMemo } from 'react';
import { MoreVertical, Sliders, FlaskConical } from 'lucide-react';
import { useErpData } from '../lib/supabase';
import {
  resolveColumnDisplayLabel,
  resolveDropdownOptionsForColumn,
} from '../lib/metadataEngine';
import { evaluateFormula } from '../lib/formulaEngine';
import { useColumnContextMenu } from './GlobalColumnContextMenu';
import { AppColumnConfigRecord } from '../lib/platformMetadata';

export function useTableMetadata(tableName: string, viewId?: string) {
  const {
    platformMeta,
    currentUser,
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
  } = useErpData();

  const isAuthorizedAdmin =
    currentUser.role === 'SUPERADMIN' || currentUser.role === 'ADMIN';

  const { isDesignMode, openColumnContextMenu, openInStudioHandler } =
    useColumnContextMenu();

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

  const tableColumns = useMemo(
    () =>
      platformMeta.app_column_configs
        .filter(
          (c) =>
            c.table_name.toLowerCase() === tableName.toLowerCase() &&
            c.column_name !== '_RowNumber'
        )
        .sort((a, b) => a.display_order - b.display_order),
    [platformMeta.app_column_configs, tableName]
  );

  const getColConfig = (colName: string): AppColumnConfigRecord | undefined =>
    tableColumns.find(
      (c) => c.column_name.toLowerCase() === colName.toLowerCase()
    );

  const getColLabel = (colName: string, fallback?: string): string => {
    const resolved = resolveColumnDisplayLabel(
      tableName,
      colName,
      platformMeta.app_column_configs
    );
    return resolved || fallback || colName.replace(/_/g, ' ');
  };

  const isColVisible = (
    colName: string,
    recordContext: Record<string, any> = {}
  ): boolean => {
    const cfg = getColConfig(colName);
    if (!cfg) return true;
    if (cfg.is_visible === false) return false;
    if (cfg.show_if && cfg.show_if.trim()) {
      const res = evaluateFormula(cfg.show_if, {
        record: recordContext,
        allTablesData: liveTablesMap,
      });
      if (!res.error) return Boolean(res.value);
    }
    return true;
  };

  const isColRequired = (colName: string, fallback = false): boolean => {
    const cfg = getColConfig(colName);
    return cfg ? Boolean(cfg.is_required) : fallback;
  };

  const getColOptions = (
    colName: string,
    fallbackOptions: string[] = []
  ): string[] => {
    const cfg = getColConfig(colName);
    if (cfg) {
      const opts = resolveDropdownOptionsForColumn(
        cfg,
        liveTablesMap,
        platformMeta.app_table_configs
      );
      if (opts.length > 0) {
        return Array.from(new Set(opts.map((o) => o.value)));
      }
    }
    return Array.from(new Set(fallbackOptions));
  };

  const getColOptionObjects = (
    colName: string,
    fallbackOptions: Array<{ value: string; label: string }> = []
  ): Array<{ value: string; label: string }> => {
    const cfg = getColConfig(colName);
    if (cfg) {
      const opts = resolveDropdownOptionsForColumn(
        cfg,
        liveTablesMap,
        platformMeta.app_table_configs
      );
      if (opts.length > 0) {
        return opts;
      }
    }
    return fallbackOptions;
  };

  const designFieldClass = isDesignMode
    ? 'ring-1 ring-blue-300 bg-blue-50/20 rounded-lg p-1.5 -m-1.5 transition-all cursor-pointer'
    : '';

  return {
    tableColumns,
    liveTablesMap,
    isAuthorizedAdmin,
    isDesignMode,
    designFieldClass,
    getColConfig,
    getColLabel,
    isColVisible,
    isColRequired,
    getColOptions,
    getColOptionObjects,
    openColumnContextMenu,
    openInStudioHandler,
    viewId,
  };
}

export const ErpFieldLabel: React.FC<{
  tableName: string;
  columnName: string;
  fallbackLabel?: string;
  required?: boolean;
  suffix?: string;
  viewId?: string;
}> = ({ tableName, columnName, fallbackLabel, required, suffix, viewId }) => {
  const {
    getColLabel,
    isColRequired,
    isAuthorizedAdmin,
    isDesignMode,
    openColumnContextMenu,
  } = useTableMetadata(tableName, viewId);

  const label = getColLabel(columnName, fallbackLabel);
  const isReq = required !== undefined ? required : isColRequired(columnName);

  return (
    <div className="flex items-center justify-between gap-1 mb-1">
      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 truncate">
        {label} {suffix ? `(${suffix})` : ''} {isReq ? '*' : ''}
      </label>
      <div className="flex items-center gap-1 shrink-0">
        {isDesignMode && (
          <span className="text-[9px] font-mono px-1 py-0.2 bg-blue-100 text-blue-700 rounded">
            [{columnName}]
          </span>
        )}
        {isAuthorizedAdmin && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openColumnContextMenu(e, tableName, columnName, viewId);
            }}
            className="p-0.5 text-slate-400 hover:text-blue-600 rounded cursor-pointer"
            title={`Configure ${label} (${tableName}.${columnName})`}
          >
            <MoreVertical className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );
};

export const ErpModuleHeaderConfigButton: React.FC<{
  tableName: string;
  viewId?: string;
  label?: string;
}> = ({ tableName, viewId, label = 'Configure' }) => {
  const { isAuthorizedAdmin, openInStudioHandler } = useTableMetadata(
    tableName,
    viewId
  );
  if (!isAuthorizedAdmin || !openInStudioHandler) return null;
  return (
    <button
      type="button"
      onClick={() => openInStudioHandler(tableName, viewId)}
      className="px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-700 text-[11px] font-medium text-slate-600 flex items-center gap-1 cursor-pointer"
      title={`Configure ${tableName} schema & view in AppSheet Studio`}
    >
      <Sliders className="w-3 h-3 text-blue-600" />
      <span>{label}</span>
    </button>
  );
};

export const ErpExtraColumnsFormSection: React.FC<{
  tableName: string;
  knownColumns: string[];
  values: Record<string, any>;
  onChange: (colName: string, val: any) => void;
  recordContext?: Record<string, any>;
  viewId?: string;
}> = ({
  tableName,
  knownColumns,
  values,
  onChange,
  recordContext = {},
  viewId,
}) => {
  const {
    tableColumns,
    liveTablesMap,
    designFieldClass,
    getColOptionObjects,
  } = useTableMetadata(tableName, viewId);

  const knownLower = useMemo(
    () => new Set(knownColumns.map((c) => c.toLowerCase())),
    [knownColumns]
  );

  const extraColumns = useMemo(
    () =>
      tableColumns.filter(
        (c) =>
          !knownLower.has(c.column_name.toLowerCase()) &&
          !c.is_key &&
          c.is_visible !== false &&
          c.column_name.toUpperCase() !== 'LABEL' &&
          c.column_name.toUpperCase() !== 'DISPATCH_LABEL'
      ),
    [tableColumns, knownLower]
  );

  if (extraColumns.length === 0) return null;

  const combinedRecord = { ...recordContext, ...values };

  return (
    <div className="pt-2 border-t border-slate-200/80 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {extraColumns.map((col) => {
          const isFormula =
            col.column_kind === 'CALCULATED' ||
            Boolean(col.formula && col.formula.trim());
          const val = isFormula
            ? evaluateFormula(col.formula, {
                record: combinedRecord,
                allTablesData: liveTablesMap,
              }).value
            : (values[col.column_name] ?? '');

          const dropdownOpts =
            col.data_type === 'Enum' ||
            col.data_type === 'Ref' ||
            (col.enum_options && col.enum_options.length > 0) ||
            Boolean(col.valid_if)
              ? getColOptionObjects(col.column_name)
              : [];

          return (
            <div
              key={col.column_name}
              data-erp-table={tableName}
              data-erp-column={col.column_name}
              data-erp-view={viewId}
              className={designFieldClass}
            >
              <ErpFieldLabel
                tableName={tableName}
                columnName={col.column_name}
                viewId={viewId}
              />
              {isFormula ? (
                <div
                  data-testid={`extra-col-input-${tableName}-${col.column_name}`}
                  className="w-full px-3 py-2 text-xs bg-indigo-50/50 border border-indigo-200 rounded-lg font-mono text-indigo-900 flex items-center justify-between"
                >
                  <span className="truncate">
                    {val !== null && val !== undefined && val !== ''
                      ? String(val)
                      : '—'}
                  </span>
                  <span className="text-[10px] text-indigo-600 flex items-center gap-0.5 shrink-0">
                    <FlaskConical className="w-3 h-3" /> =Formula
                  </span>
                </div>
              ) : dropdownOpts.length > 0 ? (
                <select
                  data-testid={`extra-col-input-${tableName}-${col.column_name}`}
                  value={String(val)}
                  onChange={(e) => onChange(col.column_name, e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono text-slate-900"
                >
                  <option value="">-- Select {col.display_label} --</option>
                  {dropdownOpts.map((o, idx) => (
                    <option key={`${o.value}-${idx}`} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : col.data_type === 'Boolean' ? (
                <label className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid={`extra-col-input-${tableName}-${col.column_name}`}
                    checked={Boolean(val)}
                    onChange={(e) => onChange(col.column_name, e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>{col.display_label}</span>
                </label>
              ) : (
                <input
                  data-testid={`extra-col-input-${tableName}-${col.column_name}`}
                  type={
                    ['Integer', 'Decimal', 'Currency', 'Percentage'].includes(
                      col.data_type
                    )
                      ? 'number'
                      : col.data_type === 'Date'
                        ? 'date'
                        : 'text'
                  }
                  value={String(val)}
                  onChange={(e) => onChange(col.column_name, e.target.value)}
                  placeholder={col.display_label}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono text-slate-900"
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
