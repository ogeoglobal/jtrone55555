import React, { useMemo, useState } from 'react';
import { Search, Warehouse, Package, Factory, ArrowLeftRight, Send } from 'lucide-react';
import { useErpData } from '../lib/supabase';
import { filterMultiStageInventory, getActiveProductCodes } from '../lib/triggers';
import { ScannerInput } from './ScannerInput';
import { SyncedTable } from './SyncedTable';
import {
  useTableMetadata,
  ErpFieldLabel,
  ErpModuleHeaderConfigButton,
} from './ErpMetadataFields';

export interface FindProductModuleProps {
  onNavigateWithPrefill?: (
    targetKey: string,
    payload: Record<string, string | number>
  ) => void;
}

export const FindProductModule: React.FC<FindProductModuleProps> = ({
  onNavigateWithPrefill,
}) => {
  const { wms, gfg, wip, productMaster, deleteRecord } = useErpData();
  const { getColLabel, designFieldClass } = useTableMetadata(
    'wms',
    'VIEW-FIND-PRODUCT'
  );
  const [selectedCode, setSelectedCode] = useState<string>('');
  const [scanQuery, setScanQuery] = useState<string>('');

  const activeCodes = useMemo(
    () => getActiveProductCodes(wms, gfg, wip),
    [wms, gfg, wip]
  );

  const effectiveQuery = scanQuery.trim() || selectedCode || activeCodes[0] || '';

  const { wmsActive, gfgActive, wipActive, resolvedProductCode } = useMemo(
    () => filterMultiStageInventory(effectiveQuery, wms, gfg, wip),
    [effectiveQuery, wms, gfg, wip]
  );

  const productMeta = useMemo(
    () =>
      productMaster.find(
        (p) =>
          p['Product Code']?.toUpperCase() === resolvedProductCode.toUpperCase() ||
          p.PRODUCT_CODE?.toUpperCase() === resolvedProductCode.toUpperCase()
      ),
    [productMaster, resolvedProductCode]
  );

  const totalWmsBalance = wmsActive.reduce((s, r) => s + (Number(r.Balance_QTY) || 0), 0);
  const totalGfgBalance = gfgActive.reduce((s, r) => s + (Number(r.BALANCE) || 0), 0);
  const totalWipBalance = wipActive.reduce((s, r) => s + (Number(r.Balance_QTY) || 0), 0);

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col h-[calc(100vh-84px)]">
      {/* Static Top Header: Compact Search Bar + Summary Strip */}
      <div className="p-4 border-b border-slate-200 bg-white shrink-0 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Find Product — Multi-Stage Stock Traceability
          </h2>
          <ErpModuleHeaderConfigButton
            tableName="wms"
            viewId="VIEW-FIND-PRODUCT"
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div
            className={`md:col-span-5 ${designFieldClass}`}
            data-erp-table="product_master"
            data-erp-column="Product Code"
            data-erp-view="VIEW-FIND-PRODUCT"
          >
            <ErpFieldLabel
              tableName="product_master"
              columnName="Product Code"
              fallbackLabel="Product Code"
              suffix={String(activeCodes.length)}
              viewId="VIEW-FIND-PRODUCT"
            />
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <select
                value={effectiveQuery}
                onChange={(e) => {
                  setSelectedCode(e.target.value);
                  setScanQuery('');
                }}
                className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg font-mono text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {activeCodes.map((code) => {
                  const meta = productMaster.find((p) => p['Product Code'] === code);
                  return (
                    <option key={code} value={code}>
                      {code} — {meta?.des || 'Item'}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="md:col-span-5">
            <ScannerInput
              label={getColLabel('PRODUCT_CODE', 'Scan Product Code')}
              value={scanQuery}
              placeholder="Scan or type Product Code..."
              onChange={(val) => setScanQuery(val)}
              onScan={(val) => setScanQuery(val)}
            />
          </div>

          <div className="md:col-span-2 flex gap-1.5 flex-wrap">
            {activeCodes.slice(0, 4).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setSelectedCode(code);
                  setScanQuery('');
                }}
                className={`text-[11px] font-mono px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                  resolvedProductCode === code
                    ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </div>

        {/* Summary Strip */}
        {resolvedProductCode && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div className="bg-slate-50/80 rounded-xl border border-slate-200/80 p-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Product
              </span>
              <div className="text-sm font-bold font-mono text-slate-900 mt-0.5">
                {resolvedProductCode}
              </div>
              <div className="text-xs text-slate-500 truncate mt-0.5">
                {productMeta?.Brand || 'HOTPACK'} • {productMeta?.UNIT || 'CTN'}
              </div>
            </div>

            <div className="bg-slate-50/80 rounded-xl border border-slate-200/80 p-3 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  WMS Stock
                </span>
                <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                  {totalWmsBalance.toLocaleString()}
                </div>
              </div>
              <Warehouse className="w-5 h-5 text-blue-600" />
            </div>

            <div className="bg-slate-50/80 rounded-xl border border-slate-200/80 p-3 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  GFG Staging
                </span>
                <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                  {totalGfgBalance.toLocaleString()}
                </div>
              </div>
              <Package className="w-5 h-5 text-emerald-600" />
            </div>

            <div className="bg-slate-50/80 rounded-xl border border-slate-200/80 p-3 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  WIP Stock
                </span>
                <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                  {totalWipBalance.toLocaleString()}
                </div>
              </div>
              <Factory className="w-5 h-5 text-amber-600" />
            </div>
          </div>
        )}
      </div>

      {/* Scrollable Inner Content: Synced Multi-Stage Tables */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 bg-slate-50/40">
        <SyncedTable
          tableName="wms"
          dashboardId="find_product"
          viewId="VIEW-FIND-PRODUCT"
          title="Warehouse Stock (WMS)"
          side="WMS"
          rows={wmsActive as unknown as Array<Record<string, unknown>>}
          rowKey={(r) => String(r.wms_uid)}
          onDeleteRow={(id) => deleteRecord('wms', id)}
          emptyMessage="No active warehouse stock."
          extraColumns={
            onNavigateWithPrefill
              ? [
                  {
                    header: 'Quick Action',
                    align: 'right',
                    render: (row) => (
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateWithPrefill('bin-transfer', {
                              Transfer_Type: 'BIN_TO_BIN',
                              From_Bin: String(row.BIN || ''),
                              bin_stock_uid: String(row.wms_uid || ''),
                              Transfer_QTY: Number(row.Balance_QTY) || 0,
                            })
                          }
                          className="px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-blue-50 hover:text-blue-700 text-[10px] font-semibold text-slate-600 flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowLeftRight className="w-2.5 h-2.5" />
                          Bin Move
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateWithPrefill('material-issue', {
                              Transaction_Type: 'ISSUE',
                              From_WMS_Bin: String(row.BIN || ''),
                              wms_stock_uid: String(row.wms_uid || ''),
                              QTY: Number(row.Balance_QTY) || 0,
                            })
                          }
                          className="px-2 py-0.5 rounded border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[10px] font-semibold text-blue-700 flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-2.5 h-2.5" />
                          Issue
                        </button>
                      </div>
                    ),
                  },
                ]
              : undefined
          }
        />

        <SyncedTable
          tableName="GFG"
          title="GFG Staging Stock"
          side="WMS"
          rows={gfgActive as unknown as Array<Record<string, unknown>>}
          rowKey={(r) => String(r.GFG_UID)}
          onDeleteRow={(id) => deleteRecord('GFG', id)}
          emptyMessage="No active GFG staging stock."
          extraColumns={
            onNavigateWithPrefill
              ? [
                  {
                    header: 'Quick Action',
                    align: 'right',
                    render: (row) => (
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateWithPrefill('bin-transfer', {
                            Transfer_Type: 'GFG_TO_BIN',
                            stock_uid: String(row.GFG_UID || ''),
                            Transfer_QTY: Number(row.BALANCE) || 0,
                          })
                        }
                        className="px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[10px] font-semibold text-emerald-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowLeftRight className="w-2.5 h-2.5" />
                        Putaway to Bin
                      </button>
                    ),
                  },
                ]
              : undefined
          }
        />

        <SyncedTable
          tableName="wip"
          title="WIP Floor Stock"
          side="INVENTORY"
          rows={wipActive as unknown as Array<Record<string, unknown>>}
          rowKey={(r) => String(r.wip_uid)}
          onDeleteRow={(id) => deleteRecord('wip', id)}
          emptyMessage="No active WIP floor stock."
        />
      </div>
    </div>
  );
};

