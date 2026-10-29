import React, { useMemo, useState } from 'react';
import {
  Database,
  Search,
  Plus,
  Table2,
  Columns3,
  CheckCircle2,
  Key,
  Tag,
  Calculator,
  Link2,
} from 'lucide-react';
import { useErpData } from '../lib/supabase';
import { SyncedTable } from './SyncedTable';
import { evaluateFormula } from '../lib/formulaEngine';
import {
  resolveDropdownOptionsForColumn,
  resolveColumnDisplayLabel,
} from '../lib/metadataEngine';
import {
  ErpFieldLabel,
  ErpModuleHeaderConfigButton,
} from './ErpMetadataFields';

export const DatabaseExplorerModule: React.FC = () => {
  const {
    platformMeta,
    savePlatformMetadata,
    liveTablesMap,
    insertDynamicTableRow,
    deleteRecord,
    currentUser,
  } = useErpData();

  const isAuthorizedAdmin =
    currentUser.role === 'SUPERADMIN' || currentUser.role === 'ADMIN';

  const [tableSearch, setTableSearch] = useState('');
  const [selectedTableName, setSelectedTableName] = useState<string>('product_master');
  const [activeTab, setActiveTab] = useState<'DATA' | 'ADD_RECORD' | 'SCHEMA'>('DATA');
  const [showAllDbColumns, setShowAllDbColumns] = useState<boolean>(true);
  const [formValues, setFormValues] = useState<Record<string, any>>({});
  const [saveBanner, setSaveBanner] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const sortedTables = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return [...platformMeta.app_table_configs]
      .filter((t) => {
        if (!q) return true;
        return (
          t.table_name.toLowerCase().includes(q) ||
          (t.display_name || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.table_name.localeCompare(b.table_name));
  }, [platformMeta.app_table_configs, tableSearch]);

  const activeTableConfig = useMemo(
    () =>
      platformMeta.app_table_configs.find(
        (t) => t.table_name.toLowerCase() === selectedTableName.toLowerCase()
      ) || platformMeta.app_table_configs[0],
    [platformMeta.app_table_configs, selectedTableName]
  );

  const effectiveTableName = activeTableConfig?.table_name || selectedTableName;

  const tableColumns = useMemo(
    () =>
      platformMeta.app_column_configs
        .filter(
          (c) =>
            c.table_name.toLowerCase() === effectiveTableName.toLowerCase() &&
            c.column_name !== '_RowNumber'
        )
        .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0)),
    [platformMeta.app_column_configs, effectiveTableName]
  );

  const tableRows = useMemo(() => {
    const exact = liveTablesMap[effectiveTableName];
    if (Array.isArray(exact)) return exact;
    const matchKey = Object.keys(liveTablesMap).find(
      (k) => k.toLowerCase() === effectiveTableName.toLowerCase()
    );
    return matchKey ? liveTablesMap[matchKey] || [] : [];
  }, [liveTablesMap, effectiveTableName]);

  const primaryKeyCol = useMemo(() => {
    const keyCol = tableColumns.find((c) => c.is_key);
    return (
      keyCol?.column_name ||
      activeTableConfig?.primary_key ||
      tableColumns[0]?.column_name ||
      'id'
    );
  }, [tableColumns, activeTableConfig]);

  const handleSelectTable = (tblName: string) => {
    setSelectedTableName(tblName);
    setFormValues({});
    setSaveBanner(null);
  };

  const handleToggleColumnVisibility = (columnName: string) => {
    const nextCols = platformMeta.app_column_configs.map((c) => {
      if (
        c.table_name.toLowerCase() === effectiveTableName.toLowerCase() &&
        c.column_name.toLowerCase() === columnName.toLowerCase()
      ) {
        return { ...c, is_visible: c.is_visible === false ? true : false };
      }
      return c;
    });
    savePlatformMetadata({
      ...platformMeta,
      app_column_configs: nextCols,
    });
  };

  const handleCreateRecordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveBanner(null);

    const payload: Record<string, any> = { ...formValues };
    // Populate default values or key if missing
    for (const col of tableColumns) {
      if (
        (payload[col.column_name] === undefined || payload[col.column_name] === '') &&
        col.default_value
      ) {
        const evaluated = evaluateFormula(col.default_value, {
          record: payload,
          allTablesData: liveTablesMap,
        });
        payload[col.column_name] =
          evaluated.value !== null && evaluated.value !== undefined
            ? evaluated.value
            : col.default_value;
      }
      if (col.column_kind === 'CALCULATED' && col.formula) {
        const evaluated = evaluateFormula(col.formula, {
          record: payload,
          allTablesData: liveTablesMap,
        });
        if (evaluated.value !== null && evaluated.value !== undefined) {
          payload[col.column_name] = evaluated.value;
        }
      }
    }

    if (!payload[primaryKeyCol]) {
      payload[primaryKeyCol] = `${effectiveTableName.slice(0, 3).toUpperCase()}-${Date.now()
        .toString()
        .slice(-5)}`;
    }

    await insertDynamicTableRow(effectiveTableName, payload);
    setFormValues({});
    setSaveBanner({
      type: 'ok',
      text: `Saved new record in ${effectiveTableName} (${primaryKeyCol}: ${payload[primaryKeyCol]}).`,
    });
    setActiveTab('DATA');
  };

  return (
    <div
      data-testid="database-explorer-module"
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100vh-84px)] overflow-hidden"
    >
      {/* Left Rail: All Connected Database Tables */}
      <div className="lg:col-span-3 h-full min-h-0 bg-white rounded-xl border border-slate-200/80 shadow-xs flex flex-col overflow-hidden">
        <div className="p-3 border-b border-slate-200 space-y-2 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-blue-600" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Database Tables ({sortedTables.length})
              </h2>
            </div>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              data-testid="db-explorer-table-search"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder="Filter tables..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 p-1.5 space-y-0.5">
          {sortedTables.map((tbl) => {
            const isSelected =
              tbl.table_name.toLowerCase() === effectiveTableName.toLowerCase();
            const rowsForTbl =
              liveTablesMap[tbl.table_name] ||
              liveTablesMap[
                Object.keys(liveTablesMap).find(
                  (k) => k.toLowerCase() === tbl.table_name.toLowerCase()
                ) || ''
              ] ||
              [];
            const colCount = platformMeta.app_column_configs.filter(
              (c) =>
                c.table_name.toLowerCase() === tbl.table_name.toLowerCase() &&
                c.column_name !== '_RowNumber'
            ).length;

            return (
              <button
                key={tbl.table_name}
                type="button"
                data-testid={`db-explorer-table-item-${tbl.table_name}`}
                onClick={() => handleSelectTable(tbl.table_name)}
                className={`w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'hover:bg-slate-100 text-slate-700'
                }`}
              >
                <div className="min-w-0 pr-2">
                  <div className="font-mono text-xs font-semibold truncate">
                    {tbl.table_name}
                  </div>
                  <div
                    className={`text-[10px] truncate ${
                      isSelected ? 'text-blue-100' : 'text-slate-400'
                    }`}
                  >
                    {colCount} cols • PK: {tbl.primary_key}
                  </div>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 ${
                    isSelected
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {rowsForTbl.length}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Pane: Table Data Grid, Dynamic Record Form, and Column Schema */}
      <div className="lg:col-span-9 h-full min-h-0 flex flex-col gap-3 overflow-hidden">
        {/* Table Control Header */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold font-mono text-slate-900">
                  {effectiveTableName}
                </h2>
                <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-mono font-semibold">
                  {tableRows.length} rows
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-mono font-semibold">
                  {tableColumns.length} columns
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-3">
                <span>
                  Primary Key:{' '}
                  <strong className="font-mono text-slate-700">
                    {primaryKeyCol}
                  </strong>
                </span>
                {activeTableConfig?.label_column && (
                  <span>
                    Label Column:{' '}
                    <strong className="font-mono text-slate-700">
                      {activeTableConfig.label_column}
                    </strong>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {activeTab === 'DATA' && (
              <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAllDbColumns}
                  onChange={(e) => setShowAllDbColumns(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>
                  All Database Columns (
                  {tableColumns.filter((c) => c.is_visible !== false).length})
                </span>
              </label>
            )}

            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              <button
                type="button"
                data-testid="db-explorer-tab-data"
                onClick={() => setActiveTab('DATA')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  activeTab === 'DATA'
                    ? 'bg-white text-blue-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                Records
              </button>
              <button
                type="button"
                data-testid="db-explorer-tab-add"
                onClick={() => setActiveTab('ADD_RECORD')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  activeTab === 'ADD_RECORD'
                    ? 'bg-white text-blue-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                Add Row
              </button>
              <button
                type="button"
                data-testid="db-explorer-tab-schema"
                onClick={() => setActiveTab('SCHEMA')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  activeTab === 'SCHEMA'
                    ? 'bg-white text-blue-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Columns3 className="w-3.5 h-3.5" />
                Columns ({tableColumns.length})
              </button>
            </div>

            <ErpModuleHeaderConfigButton
              tableName={effectiveTableName}
              label="Open in Studio"
            />
          </div>
        </div>

        {saveBanner && (
          <div
            className={`px-3.5 py-2 rounded-xl border flex items-center justify-between text-xs font-medium shrink-0 ${
              saveBanner.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{saveBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setSaveBanner(null)}
              className="text-[11px] underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Tab 1: Live Synced Data Table */}
        {activeTab === 'DATA' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <SyncedTable
              tableName={effectiveTableName}
              title={`${effectiveTableName} (${
                activeTableConfig?.display_name || effectiveTableName
              })`}
              rows={tableRows as Array<Record<string, unknown>>}
              rowKey={(r, idx) =>
                String(
                  r[primaryKeyCol] ??
                    r.id ??
                    r.ID ??
                    r.UID ??
                    r.row_id ??
                    `${effectiveTableName}-${idx}`
                )
              }
              showAllColumns={showAllDbColumns}
              onDeleteRow={(id) => deleteRecord(effectiveTableName, id)}
              emptyMessage={`No records in ${effectiveTableName}. Click "Add Row" to insert a record.`}
            />
          </div>
        )}

        {/* Tab 2: Schema-Driven Add Record Form */}
        {activeTab === 'ADD_RECORD' && (
          <div className="flex-1 min-h-0 bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-y-auto p-5">
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="border-b border-slate-200 pb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Insert Record into {effectiveTableName}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Fields are generated directly from database column definitions (`app_column_configs`).
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleCreateRecordSubmit}
                data-testid={`db-explorer-add-form-${effectiveTableName}`}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {tableColumns
                    .filter((c) => c.is_visible !== false)
                    .map((col) => {
                      const isCalc =
                        col.column_kind === 'CALCULATED' && Boolean(col.formula);
                      const calcPreview = isCalc
                        ? evaluateFormula(col.formula || '', {
                            record: formValues,
                            allTablesData: liveTablesMap,
                          }).value
                        : null;

                      const dropdownOpts = resolveDropdownOptionsForColumn(
                        col,
                        liveTablesMap,
                        platformMeta.app_table_configs
                      );

                      const val = formValues[col.column_name] ?? '';

                      return (
                        <div
                          key={col.column_id}
                          data-erp-table={effectiveTableName}
                          data-erp-column={col.column_name}
                          className="space-y-1"
                        >
                          <ErpFieldLabel
                            tableName={effectiveTableName}
                            columnName={col.column_name}
                            fallbackLabel={col.display_label || col.column_name}
                            required={col.is_required}
                            suffix={col.is_key ? 'PK' : col.data_type}
                          />

                          {isCalc ? (
                            <input
                              type="text"
                              readOnly
                              value={
                                calcPreview !== null && calcPreview !== undefined
                                  ? String(calcPreview)
                                  : ''
                              }
                              placeholder={`=${col.formula}`}
                              className="w-full px-3 py-2 text-xs font-mono bg-purple-50/60 border border-purple-200 rounded-lg text-purple-900"
                            />
                          ) : dropdownOpts.length > 0 ? (
                            <select
                              data-testid={`db-explorer-input-${effectiveTableName}-${col.column_name}`}
                              value={String(val)}
                              onChange={(e) =>
                                setFormValues((prev) => ({
                                  ...prev,
                                  [col.column_name]: e.target.value,
                                }))
                              }
                              required={col.is_required}
                              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                            >
                              <option value="">
                                -- Select {col.display_label || col.column_name} --
                              </option>
                              {dropdownOpts.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          ) : col.data_type === 'Boolean' ? (
                            <label className="flex items-center gap-2 py-1.5 text-xs text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                data-testid={`db-explorer-input-${effectiveTableName}-${col.column_name}`}
                                checked={Boolean(val)}
                                onChange={(e) =>
                                  setFormValues((prev) => ({
                                    ...prev,
                                    [col.column_name]: e.target.checked,
                                  }))
                                }
                                className="rounded border-slate-300 text-blue-600"
                              />
                              <span>{col.display_label || col.column_name}</span>
                            </label>
                          ) : (
                            <input
                              data-testid={`db-explorer-input-${effectiveTableName}-${col.column_name}`}
                              type={
                                col.data_type === 'Decimal' ||
                                col.data_type === 'Integer' ||
                                col.data_type === 'Currency' ||
                                col.data_type === 'Percentage'
                                  ? 'number'
                                  : col.data_type === 'Date'
                                    ? 'date'
                                    : 'text'
                              }
                              step="any"
                              value={String(val)}
                              placeholder={
                                col.is_key
                                  ? 'Auto-generated if left blank'
                                  : `Enter ${col.column_name}...`
                              }
                              required={col.is_required && !col.is_key}
                              onChange={(e) =>
                                setFormValues((prev) => ({
                                  ...prev,
                                  [col.column_name]:
                                    col.data_type === 'Decimal' ||
                                    col.data_type === 'Integer' ||
                                    col.data_type === 'Currency' ||
                                    col.data_type === 'Percentage'
                                      ? e.target.value === ''
                                        ? ''
                                        : Number(e.target.value)
                                      : e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono text-slate-900"
                            />
                          )}
                        </div>
                      );
                    })}
                </div>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('DATA')}
                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    data-testid={`db-explorer-submit-row-${effectiveTableName}`}
                    className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Save to {effectiveTableName}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Tab 3: Column Schema & Metadata Inspector */}
        {activeTab === 'SCHEMA' && (
          <div className="flex-1 min-h-0 bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="py-2.5 px-3">Column Name (DB)</th>
                  <th className="py-2.5 px-3">Display Label</th>
                  <th className="py-2.5 px-3">Data Type</th>
                  <th className="py-2.5 px-3">Kind / Formula / Ref</th>
                  <th className="py-2.5 px-3 text-center">Visible</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tableColumns.map((col) => (
                  <tr
                    key={col.column_id}
                    data-erp-table={effectiveTableName}
                    data-erp-column={col.column_name}
                    className="hover:bg-slate-50/90"
                  >
                    <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                      <div className="flex items-center gap-1.5">
                        <span>{col.column_name}</span>
                        {col.is_key && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[9px] font-bold inline-flex items-center gap-0.5">
                            <Key className="w-2.5 h-2.5" />
                            PK
                          </span>
                        )}
                        {col.is_label && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[9px] font-bold inline-flex items-center gap-0.5">
                            <Tag className="w-2.5 h-2.5" />
                            LABEL
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-slate-700 font-medium">
                      {col.display_label || col.column_name}
                    </td>
                    <td className="py-2 px-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px]">
                        {col.data_type}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] text-slate-600">
                      {col.column_kind === 'CALCULATED' && col.formula ? (
                        <span className="inline-flex items-center gap-1 text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                          <Calculator className="w-3 h-3" />={col.formula}
                        </span>
                      ) : col.ref_table ? (
                        <span className="inline-flex items-center gap-1 text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          <Link2 className="w-3 h-3" />
                          Ref → {col.ref_table}
                        </span>
                      ) : col.enum_options && col.enum_options.length > 0 ? (
                        <span className="text-slate-600">
                          Enum ({col.enum_options.slice(0, 4).join(', ')}
                          {col.enum_options.length > 4 ? '...' : ''})
                        </span>
                      ) : (
                        <span className="text-slate-400">PHYSICAL</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={col.is_visible !== false}
                        disabled={!isAuthorizedAdmin}
                        onChange={() =>
                          handleToggleColumnVisibility(col.column_name)
                        }
                        className="rounded border-slate-300 text-blue-600 cursor-pointer"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
