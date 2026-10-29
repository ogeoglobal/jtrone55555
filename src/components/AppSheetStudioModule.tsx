import React, { useMemo, useState } from 'react';
import { useErpData } from '../lib/supabase';
import {
  AppSheetColumnSchema,
  AppSheetColumnType,
  AppSheetInputMode,
  AppSheetViewConfig,
  AppSheetViewType,
  DepartmentSide,
} from '../types/database';
import {
  Database,
  Layout,
  Pencil,
  Plus,
  Smartphone,
  Tablet,
  Monitor,
  Check,
  X,
  FlaskConical,
  Trash2,
} from 'lucide-react';

export const AppSheetStudioModule: React.FC = () => {
  const {
    appSheetTables,
    appSheetViews,
    updateColumnSchema,
    addColumnToTable,
    upsertAppSheetView,
    deleteAppSheetView,
    currentUserEmail,
    setCurrentUserEmail,
    userAccess,
    insertDynamicTableRow,
  } = useErpData();

  const [studioTab, setStudioTab] = useState<'DATA' | 'VIEWS'>('DATA');
  const [selectedTableName, setSelectedTableName] =
    useState<string>('material_issue');
  const [selectedViewId, setSelectedViewId] = useState<string>(
    () => appSheetViews[0]?.viewId || 'view-material-issue'
  );
  const [editingColumn, setEditingColumn] =
    useState<AppSheetColumnSchema | null>(null);
  const [newEnumVal, setNewEnumVal] = useState('');
  const [previewDevice, setPreviewDevice] = useState<
    'MOBILE' | 'TABLET' | 'DESKTOP'
  >('MOBILE');

  // New Column Modal state
  const [isAddingColumn, setIsAddingColumn] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [newColType, setNewColType] = useState<AppSheetColumnType>('Text');

  // New View creation state
  const [isCreatingView, setIsCreatingView] = useState(false);
  const [draftViewName, setDraftViewName] = useState('');
  const [draftViewTable, setDraftViewTable] = useState('material_issue');
  const [draftViewType, setDraftViewType] = useState<AppSheetViewType>('form');
  const [draftViewSide, setDraftViewSide] =
    useState<DepartmentSide>('INVENTORY');

  // Live Preview Form state
  const [previewFormValues, setPreviewFormValues] = useState<
    Record<string, string>
  >({
    Userstamp: 'PREM',
    Transaction_Type: 'ISSUE',
  });
  const [previewSavedToast, setPreviewSavedToast] = useState<string | null>(
    null
  );

  const activeTable = useMemo(
    () =>
      appSheetTables.find((t) => t.tableName === selectedTableName) ||
      appSheetTables[0],
    [appSheetTables, selectedTableName]
  );

  const activeView = useMemo(
    () =>
      appSheetViews.find((v) => v.viewId === selectedViewId) ||
      appSheetViews.find((v) => v.sourceTable === selectedTableName) ||
      appSheetViews[0],
    [appSheetViews, selectedViewId, selectedTableName]
  );

  const previewTable = useMemo(
    () =>
      appSheetTables.find((t) => t.tableName === activeView?.sourceTable) ||
      activeTable,
    [appSheetTables, activeView, activeTable]
  );

  const handleSaveColumnModal = () => {
    if (!editingColumn || !activeTable) return;
    updateColumnSchema(
      activeTable.tableName,
      editingColumn.name,
      editingColumn
    );
    setEditingColumn(null);
  };

  const handleCreateColumn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim() || !activeTable) return;
    addColumnToTable(activeTable.tableName, {
      name: newColName.trim(),
      type: newColType,
      show: true,
      editable: true,
      require: false,
      inputMode: 'Auto',
    });
    setNewColName('');
    setIsAddingColumn(false);
  };

  const handleCreateView = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftViewName.trim()) return;
    const tbl =
      appSheetTables.find((t) => t.tableName === draftViewTable) ||
      appSheetTables[0];
    const newView: AppSheetViewConfig = {
      viewId: `view-${Date.now().toString(36)}`,
      viewName: draftViewName.trim(),
      sourceTable: tbl.tableName,
      viewType: draftViewType,
      position: draftViewSide,
      visibleColumns: tbl.columns.filter((c) => c.show).map((c) => c.name),
      autoSave: false,
      autoReopen: false,
    };
    upsertAppSheetView(newView);
    setSelectedViewId(newView.viewId);
    setSelectedTableName(tbl.tableName);
    setDraftViewName('');
    setIsCreatingView(false);
  };

  const toggleColumnInActiveView = (colName: string) => {
    if (!activeView) return;
    const exists = activeView.visibleColumns.includes(colName);
    const updatedCols = exists
      ? activeView.visibleColumns.filter((c) => c !== colName)
      : [...activeView.visibleColumns, colName];
    upsertAppSheetView({
      ...activeView,
      visibleColumns: updatedCols,
    });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col xl:flex-row min-h-[760px]">
      {/* 1. LEFT EXPLORER PANE (Data Tables & UX Views) */}
      <div className="w-full xl:w-60 bg-slate-50 border-b xl:border-b-0 xl:border-r border-slate-200 flex flex-col shrink-0">
        <div className="p-3 border-b border-slate-200 grid grid-cols-2 gap-1 bg-slate-100">
          <button
            type="button"
            onClick={() => setStudioTab('DATA')}
            className={`py-1.5 px-3 text-xs font-semibold rounded flex items-center justify-center gap-1.5 cursor-pointer ${
              studioTab === 'DATA'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>Data</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioTab('VIEWS')}
            className={`py-1.5 px-3 text-xs font-semibold rounded flex items-center justify-center gap-1.5 cursor-pointer ${
              studioTab === 'VIEWS'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layout className="w-3.5 h-3.5" />
            <span>Views</span>
          </button>
        </div>

        {studioTab === 'DATA' ? (
          <div className="p-2.5 space-y-1 flex-1 overflow-y-auto">
            <div className="px-2 py-1 flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase">
                Tables ({appSheetTables.length})
              </span>
            </div>
            {appSheetTables.map((tbl) => {
              const isSelected = tbl.tableName === activeTable?.tableName;
              return (
                <button
                  key={tbl.tableName}
                  type="button"
                  onClick={() => setSelectedTableName(tbl.tableName)}
                  className={`w-full px-2.5 py-2 rounded-lg text-xs font-mono flex items-center justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50 text-blue-700 font-bold'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Database className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tbl.tableName}</span>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {tbl.columns.length}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="p-2.5 space-y-1.5 flex-1 overflow-y-auto">
            <div className="px-2 py-1 flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase">
                UX Views ({appSheetViews.length})
              </span>
              <button
                type="button"
                onClick={() => setIsCreatingView(true)}
                className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> New
              </button>
            </div>
            {appSheetViews.map((v) => {
              const isSelected = v.viewId === activeView?.viewId;
              return (
                <button
                  key={v.viewId}
                  type="button"
                  onClick={() => {
                    setSelectedViewId(v.viewId);
                    setSelectedTableName(v.sourceTable);
                  }}
                  className={`w-full px-2.5 py-2 rounded-lg text-xs flex items-center justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50 text-blue-700 font-bold'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-left truncate">
                    <div className="truncate">{v.viewName}</div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {v.sourceTable} · {v.viewType}
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500">
                    {v.position}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. CENTER SCHEMA / VIEW DESIGNER WORKSPACE */}
      <div className="flex-1 flex flex-col min-w-0 border-b xl:border-b-0 xl:border-r border-slate-200">
        {studioTab === 'DATA' && activeTable ? (
          <div className="flex-1 flex flex-col">
            {/* Table Header Bar */}
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Table: {activeTable.tableName}
                </h2>
                <div className="flex items-center gap-4 text-xs text-slate-500 mt-0.5">
                  <span>
                    Source:{' '}
                    <strong className="text-slate-800 font-mono">
                      {activeTable.sourcePath}
                    </strong>
                  </span>
                  <span>
                    Data Source:{' '}
                    <strong className="text-slate-800 font-mono">
                      {activeTable.dataSource}
                    </strong>
                  </span>
                  <span>
                    Update Mode:{' '}
                    <strong className="text-slate-800 font-mono">
                      {activeTable.updateMode}
                    </strong>
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsAddingColumn(true)}
                className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Column</span>
              </button>
            </div>

            {isAddingColumn && (
              <form
                onSubmit={handleCreateColumn}
                className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-end gap-3"
              >
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Column Name
                  </label>
                  <input
                    type="text"
                    value={newColName}
                    onChange={(e) => setNewColName(e.target.value)}
                    placeholder="e.g. Supervisor_Notes"
                    className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Type
                  </label>
                  <select
                    value={newColType}
                    onChange={(e) =>
                      setNewColType(e.target.value as AppSheetColumnType)
                    }
                    className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
                  >
                    {[
                      'Text',
                      'LongText',
                      'Number',
                      'Decimal',
                      'Enum',
                      'Ref',
                      'Date',
                      'DateTime',
                      'Yes/No',
                    ].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded hover:bg-blue-700 cursor-pointer"
                >
                  Save Column
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddingColumn(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
              </form>
            )}

            {/* AppSheet Column Grid */}
            <div className="flex-1 overflow-x-auto p-4">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                    <th className="py-2 pr-2 w-8">#</th>
                    <th className="py-2 px-2">NAME</th>
                    <th className="py-2 px-2">TYPE</th>
                    <th className="py-2 px-2 text-center">KEY?</th>
                    <th className="py-2 px-2 text-center">LABEL?</th>
                    <th className="py-2 px-2 text-center">SHOW?</th>
                    <th className="py-2 px-2 text-center">REQUIRE?</th>
                    <th className="py-2 px-2">INITIAL VALUE</th>
                    <th className="py-2 pl-2">VALID_IF / FORMULA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {activeTable.columns.map((col, idx) => (
                    <tr key={col.name} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-2">
                        <button
                          type="button"
                          onClick={() => setEditingColumn({ ...col })}
                          aria-label={`Edit column ${col.name}`}
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </td>
                      <td className="py-2.5 px-2 font-mono font-semibold text-slate-900">
                        <span className="text-[10px] text-slate-400 mr-1.5">
                          {idx + 1}
                        </span>
                        {col.name}
                      </td>
                      <td className="py-2.5 px-2">
                        <select
                          value={col.type}
                          onChange={(e) =>
                            updateColumnSchema(activeTable.tableName, col.name, {
                              ...col,
                              type: e.target.value as AppSheetColumnType,
                            })
                          }
                          className="px-2 py-1 text-xs bg-slate-100 border border-slate-200 rounded font-medium text-slate-800"
                        >
                          {[
                            'Text',
                            'LongText',
                            'Number',
                            'Decimal',
                            'Enum',
                            'EnumList',
                            'Ref',
                            'Date',
                            'DateTime',
                            'Yes/No',
                          ].map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(col.isKey)}
                          onChange={(e) =>
                            updateColumnSchema(activeTable.tableName, col.name, {
                              ...col,
                              isKey: e.target.checked,
                            })
                          }
                        />
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(col.isLabel)}
                          onChange={(e) =>
                            updateColumnSchema(activeTable.tableName, col.name, {
                              ...col,
                              isLabel: e.target.checked,
                            })
                          }
                        />
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(col.show)}
                          onChange={(e) =>
                            updateColumnSchema(activeTable.tableName, col.name, {
                              ...col,
                              show: e.target.checked,
                            })
                          }
                        />
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(col.require)}
                          onChange={(e) =>
                            updateColumnSchema(activeTable.tableName, col.name, {
                              ...col,
                              require: e.target.checked,
                            })
                          }
                        />
                      </td>
                      <td className="py-2.5 px-2 font-mono text-[11px] text-blue-600 max-w-[160px] truncate">
                        {col.initialValue ? `= ${col.initialValue}` : '='}
                      </td>
                      <td className="py-2.5 pl-2 font-mono text-[11px] text-slate-600 max-w-[180px] truncate">
                        {col.validIf || col.appFormula || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* UX VIEW & FORM BUILDER */
          <div className="p-5 space-y-5 flex-1 overflow-y-auto">
            {isCreatingView && (
              <form
                onSubmit={handleCreateView}
                className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900">
                    Create New Form / Table / Dashboard View
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsCreatingView(false)}
                    className="text-xs text-slate-500"
                  >
                    Close
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      View Name
                    </label>
                    <input
                      type="text"
                      value={draftViewName}
                      onChange={(e) => setDraftViewName(e.target.value)}
                      placeholder="e.g. Fast Rack Audit"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      For This Data (Table)
                    </label>
                    <select
                      value={draftViewTable}
                      onChange={(e) => setDraftViewTable(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                    >
                      {appSheetTables.map((t) => (
                        <option key={t.tableName} value={t.tableName}>
                          {t.tableName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      View Type
                    </label>
                    <select
                      value={draftViewType}
                      onChange={(e) =>
                        setDraftViewType(e.target.value as AppSheetViewType)
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                    >
                      <option value="form">form</option>
                      <option value="table">table</option>
                      <option value="dashboard">dashboard</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Module Section
                    </label>
                    <select
                      value={draftViewSide}
                      onChange={(e) =>
                        setDraftViewSide(e.target.value as DepartmentSide)
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                    >
                      <option value="WMS">WMS</option>
                      <option value="INVENTORY">INVENTORY</option>
                      <option value="PRODUCTION">PRODUCTION</option>
                      <option value="QC">QC</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded hover:bg-blue-700 cursor-pointer"
                  >
                    Create View
                  </button>
                </div>
              </form>
            )}

            {activeView && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      View Configuration: {activeView.viewName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Connected Table:{' '}
                      <strong className="font-mono text-slate-800">
                        {activeView.sourceTable}
                      </strong>
                    </p>
                  </div>
                  {appSheetViews.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteAppSheetView(activeView.viewId)}
                      className="px-2.5 py-1 text-xs text-red-600 hover:bg-red-50 rounded flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete View
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      View Name
                    </label>
                    <input
                      type="text"
                      value={activeView.viewName}
                      onChange={(e) =>
                        upsertAppSheetView({
                          ...activeView,
                          viewName: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      For this data (Table)
                    </label>
                    <select
                      value={activeView.sourceTable}
                      onChange={(e) => {
                        const nextTbl = appSheetTables.find(
                          (t) => t.tableName === e.target.value
                        );
                        upsertAppSheetView({
                          ...activeView,
                          sourceTable: e.target.value,
                          visibleColumns: nextTbl
                            ? nextTbl.columns.map((c) => c.name)
                            : [],
                        });
                        setSelectedTableName(e.target.value);
                      }}
                      className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                    >
                      {appSheetTables.map((t) => (
                        <option key={t.tableName} value={t.tableName}>
                          {t.tableName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      View Type
                    </label>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                      {(['form', 'table', 'dashboard'] as AppSheetViewType[]).map(
                        (vt) => (
                          <button
                            key={vt}
                            type="button"
                            onClick={() =>
                              upsertAppSheetView({
                                ...activeView,
                                viewType: vt,
                              })
                            }
                            className={`py-1.5 text-xs font-semibold rounded capitalize cursor-pointer ${
                              activeView.viewType === vt
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600'
                            }`}
                          >
                            {vt}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    Column Order &amp; Visibility (Click to include/exclude in{' '}
                    {activeView.viewName})
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {previewTable?.columns.map((c) => {
                      const included = activeView.visibleColumns.includes(
                        c.name
                      );
                      return (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => toggleColumnInActiveView(c.name)}
                          className={`p-2 rounded-lg border text-left text-xs font-mono flex items-center justify-between cursor-pointer ${
                            included
                              ? 'bg-blue-50/60 border-blue-300 text-slate-900 font-semibold'
                              : 'bg-slate-50 border-slate-200 text-slate-400'
                          }`}
                        >
                          <span className="truncate">{c.name}</span>
                          {included && (
                            <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. RIGHT LIVE APPSHEET EMULATOR PREVIEW PANE */}
      <div className="w-full xl:w-88 bg-slate-100 p-4 flex flex-col justify-between shrink-0">
        <div>
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPreviewDevice('MOBILE')}
                aria-label="Mobile Preview"
                className={`p-1.5 rounded ${
                  previewDevice === 'MOBILE'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <Smartphone className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice('TABLET')}
                aria-label="Tablet Preview"
                className={`p-1.5 rounded ${
                  previewDevice === 'TABLET'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <Tablet className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice('DESKTOP')}
                aria-label="Desktop Preview"
                className={`p-1.5 rounded ${
                  previewDevice === 'DESKTOP'
                    ? 'bg-white text-blue-600 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <Monitor className="w-4 h-4" />
              </button>
            </div>
            <span className="text-xs font-semibold text-slate-600">
              Live Preview
            </span>
          </div>

          {/* Simulated Device Frame */}
          <div className="mt-3 bg-white border border-slate-300 rounded-xl shadow-xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <span className="text-xs font-bold truncate">
                {activeView?.viewName || activeTable?.tableName}
              </span>
              <span className="text-[10px] font-mono text-amber-400">
                {previewTable?.tableName}
              </span>
            </div>

            <div className="p-4 space-y-3 max-h-[480px] overflow-y-auto">
              {previewTable?.columns
                .filter(
                  (col) =>
                    col.show &&
                    (!activeView ||
                      activeView.visibleColumns.includes(col.name))
                )
                .map((col) => (
                  <div key={col.name} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-800">
                        {col.name}
                        {col.require && (
                          <span className="text-blue-600 ml-0.5">*</span>
                        )}
                      </label>
                      <button
                        type="button"
                        onClick={() => setEditingColumn({ ...col })}
                        className="text-[10px] text-blue-600 hover:underline"
                      >
                        Edit rule
                      </button>
                    </div>

                    {col.type === 'Enum' && col.inputMode === 'Buttons' ? (
                      <div className="flex flex-wrap gap-1.5">
                        {(col.enumValues || ['OPTION 1', 'OPTION 2']).map(
                          (val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() =>
                                setPreviewFormValues((prev) => ({
                                  ...prev,
                                  [col.name]: val,
                                }))
                              }
                              className={`px-2.5 py-1 text-xs rounded border ${
                                previewFormValues[col.name] === val
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-slate-50 text-slate-700 border-slate-300'
                              }`}
                            >
                              {val}
                            </button>
                          )
                        )}
                      </div>
                    ) : col.type === 'Enum' || col.type === 'Ref' ? (
                      <select
                        value={previewFormValues[col.name] || ''}
                        onChange={(e) =>
                          setPreviewFormValues((prev) => ({
                            ...prev,
                            [col.name]: e.target.value,
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                      >
                        <option value="">-- Select {col.name} --</option>
                        {(
                          col.enumValues || [
                            'G1AA-01',
                            'G1AA-02',
                            'WIPPB3MR',
                            'ISSUE',
                            'RETURN',
                          ]
                        ).map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={
                          col.type === 'Number' || col.type === 'Decimal'
                            ? 'number'
                            : 'text'
                        }
                        value={previewFormValues[col.name] || ''}
                        readOnly={!col.editable}
                        placeholder={
                          col.appFormula
                            ? `Formula: ${col.appFormula}`
                            : col.initialValue || ''
                        }
                        onChange={(e) =>
                          setPreviewFormValues((prev) => ({
                            ...prev,
                            [col.name]: e.target.value,
                          }))
                        }
                        className={`w-full px-2.5 py-1.5 text-xs border rounded ${
                          col.editable
                            ? 'bg-white border-slate-300 text-slate-900'
                            : 'bg-slate-100 border-slate-200 text-slate-500'
                        }`}
                      />
                    )}
                  </div>
                ))}

              {previewSavedToast && (
                <div className="p-2 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800">
                  {previewSavedToast}
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    if (previewTable) {
                      insertDynamicTableRow(
                        previewTable.tableName,
                        previewFormValues
                      );
                      setPreviewSavedToast(
                        `Tested Save on ${previewTable.tableName}`
                      );
                      setTimeout(() => setPreviewSavedToast(null), 2000);
                    }
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded hover:bg-blue-700 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom "Preview app as" Selector matching AppSheet screenshot */}
        <div className="mt-4 pt-3 border-t border-slate-200 space-y-1.5">
          <label className="block text-xs font-medium text-slate-600">
            Preview app as
          </label>
          <select
            value={currentUserEmail}
            onChange={(e) => setCurrentUserEmail(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
          >
            {userAccess.map((u) => (
              <option key={u.uid} value={u.usermail}>
                {u.usermail} ({u.role})
              </option>
            ))}
          </select>
          <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1">
            <span>
              View:{' '}
              <strong className="text-blue-600">
                {activeView?.viewName || 'Form'}
              </strong>
            </span>
            <span>
              Table:{' '}
              <strong className="text-blue-600 font-mono">
                {previewTable?.tableName}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* APPSHEET COLUMN CONFIGURATION MODAL (Matches image_42fe2de8.png) */}
      {editingColumn && activeTable && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeTable.tableName} : ${editingColumn.name}`}
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-xl">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {activeTable.tableName} : {editingColumn.name}
                </h3>
                <p className="text-xs text-slate-500">
                  type: {editingColumn.type}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveColumnModal}
                  className="px-4 py-1.5 text-xs font-semibold text-blue-600 border border-slate-300 rounded hover:bg-blue-50 cursor-pointer"
                >
                  Done
                </button>
                <button
                  type="button"
                  onClick={() => setEditingColumn(null)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6 overflow-y-auto text-xs">
              {/* Type Row */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center pb-5 border-b border-slate-200">
                <div className="sm:col-span-4">
                  <p className="font-bold text-slate-900">Type</p>
                  <p className="text-slate-500">Column data type</p>
                </div>
                <div className="sm:col-span-8">
                  <select
                    value={editingColumn.type}
                    onChange={(e) =>
                      setEditingColumn({
                        ...editingColumn,
                        type: e.target.value as AppSheetColumnType,
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded text-slate-900 font-medium"
                  >
                    {[
                      'Text',
                      'LongText',
                      'Number',
                      'Decimal',
                      'Enum',
                      'EnumList',
                      'Ref',
                      'Date',
                      'DateTime',
                      'Yes/No',
                    ].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Type Details Section */}
              <div className="space-y-4 pb-5 border-b border-slate-200">
                <h4 className="text-xs font-bold text-slate-800">
                  Type Details
                </h4>

                {(editingColumn.type === 'Enum' ||
                  editingColumn.type === 'EnumList') && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                      <div className="sm:col-span-4 font-semibold text-slate-800">
                        Values
                      </div>
                      <div className="sm:col-span-8 space-y-2">
                        <div className="flex flex-wrap gap-1.5">
                          {(editingColumn.enumValues || []).map((val) => (
                            <span
                              key={val}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 border border-slate-200 rounded font-mono text-xs"
                            >
                              {val}
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingColumn({
                                    ...editingColumn,
                                    enumValues: (
                                      editingColumn.enumValues || []
                                    ).filter((v) => v !== val),
                                  })
                                }
                                className="text-slate-400 hover:text-red-600"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={newEnumVal}
                            onChange={(e) => setNewEnumVal(e.target.value)}
                            placeholder="Add enum value..."
                            className="px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newEnumVal.trim()) return;
                              setEditingColumn({
                                ...editingColumn,
                                enumValues: [
                                  ...(editingColumn.enumValues || []),
                                  newEnumVal.trim(),
                                ],
                              });
                              setNewEnumVal('');
                            }}
                            className="px-3 py-1.5 text-blue-600 border border-slate-200 rounded font-semibold hover:bg-blue-50"
                          >
                            Add
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                      <div className="sm:col-span-4 font-semibold text-slate-800">
                        Allow other values
                      </div>
                      <div className="sm:col-span-8">
                        <input
                          type="checkbox"
                          checked={Boolean(editingColumn.allowOtherValues)}
                          onChange={(e) =>
                            setEditingColumn({
                              ...editingColumn,
                              allowOtherValues: e.target.checked,
                            })
                          }
                          className="w-4 h-4 text-blue-600 rounded"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                      <div className="sm:col-span-4 font-semibold text-slate-800">
                        Auto-complete other values
                      </div>
                      <div className="sm:col-span-8">
                        <input
                          type="checkbox"
                          checked={Boolean(
                            editingColumn.autoCompleteOtherValues
                          )}
                          onChange={(e) =>
                            setEditingColumn({
                              ...editingColumn,
                              autoCompleteOtherValues: e.target.checked,
                            })
                          }
                          className="w-4 h-4 text-blue-600 rounded"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                      <div className="sm:col-span-4 font-semibold text-slate-800">
                        Base type
                      </div>
                      <div className="sm:col-span-8">
                        <select
                          value={editingColumn.baseType || 'Text'}
                          onChange={(e) =>
                            setEditingColumn({
                              ...editingColumn,
                              baseType: e.target.value as 'Text' | 'Number',
                            })
                          }
                          className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded"
                        >
                          <option value="Text">Text</option>
                          <option value="Number">Number</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                      <div className="sm:col-span-4 font-semibold text-slate-800">
                        Input mode
                      </div>
                      <div className="sm:col-span-8 grid grid-cols-4 border border-slate-200 rounded overflow-hidden">
                        {(
                          [
                            'Auto',
                            'Buttons',
                            'Stack',
                            'Dropdown',
                          ] as AppSheetInputMode[]
                        ).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() =>
                              setEditingColumn({
                                ...editingColumn,
                                inputMode: mode,
                              })
                            }
                            className={`py-2 text-xs font-medium cursor-pointer ${
                              (editingColumn.inputMode || 'Auto') === mode
                                ? 'bg-blue-50 text-blue-600 font-bold'
                                : 'bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {editingColumn.type === 'Ref' && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-4 font-semibold text-slate-800">
                      Source table
                    </div>
                    <div className="sm:col-span-8">
                      <select
                        value={editingColumn.referencedTable || 'wms'}
                        onChange={(e) =>
                          setEditingColumn({
                            ...editingColumn,
                            referencedTable: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded font-mono"
                      >
                        {appSheetTables.map((t) => (
                          <option key={t.tableName} value={t.tableName}>
                            {t.tableName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* Data Validity Section */}
              <div className="space-y-4">
                <h4 className="text-xs font-bold text-slate-800">
                  Data Validity
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  <div className="sm:col-span-4">
                    <p className="font-bold text-slate-900">Valid If</p>
                    <p className="text-[11px] text-slate-500">
                      Does the column contain valid data?
                    </p>
                  </div>
                  <div className="sm:col-span-8 relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-slate-400">
                      =
                    </span>
                    <input
                      type="text"
                      value={editingColumn.validIf || ''}
                      onChange={(e) =>
                        setEditingColumn({
                          ...editingColumn,
                          validIf: e.target.value,
                        })
                      }
                      placeholder="SORT(wms[BIN], FALSE)"
                      className="w-full pl-7 pr-8 py-2 bg-slate-50 border border-slate-200 rounded font-mono text-blue-600"
                    />
                    <FlaskConical className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  <div className="sm:col-span-4">
                    <p className="font-bold text-slate-900">
                      Invalid value error
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Error message when the value is not valid.
                    </p>
                  </div>
                  <div className="sm:col-span-8 relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-slate-400">
                      =
                    </span>
                    <input
                      type="text"
                      value={editingColumn.invalidValueError || ''}
                      onChange={(e) =>
                        setEditingColumn({
                          ...editingColumn,
                          invalidValueError: e.target.value,
                        })
                      }
                      className="w-full pl-7 pr-8 py-2 bg-slate-50 border border-slate-200 rounded font-mono text-slate-800"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  <div className="sm:col-span-4">
                    <p className="font-bold text-slate-900">Require?</p>
                    <p className="text-[11px] text-slate-500">
                      Required_If expression
                    </p>
                  </div>
                  <div className="sm:col-span-8 relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-slate-400">
                      =
                    </span>
                    <input
                      type="text"
                      value={editingColumn.requireIf || ''}
                      onChange={(e) =>
                        setEditingColumn({
                          ...editingColumn,
                          requireIf: e.target.value,
                          require: Boolean(e.target.value),
                        })
                      }
                      placeholder='[Transaction_Type] = "ISSUE"'
                      className="w-full pl-7 pr-8 py-2 bg-slate-50 border border-slate-200 rounded font-mono text-blue-600"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
