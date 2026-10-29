import React, { useEffect, useMemo, useState } from 'react';
import { Send, CheckCircle2 } from 'lucide-react';
import { useErpData } from '../lib/supabase';
import {
  lookupWipByBatchScan,
  lookupWmsByBatchScan,
  validateMaterialIssue,
} from '../lib/triggers';
import { ScannerInput } from './ScannerInput';
import { SyncedTable } from './SyncedTable';
import {
  useTableMetadata,
  ErpFieldLabel,
  ErpModuleHeaderConfigButton,
  ErpExtraColumnsFormSection,
} from './ErpMetadataFields';

const KNOWN_MATERIAL_ISSUE_COLS = [
  'issue_uid',
  'Transaction_Type',
  'Batch No',
  'From_WMS_Bin',
  'wms_stock_uid',
  'To_WIP_Bin',
  'From_WIP_Bin',
  'wip_stock_uid',
  'To_WMS_Bin',
  'Department',
  'Job No',
  'Product Code',
  'Description',
  'Brand',
  'Unit',
  'QTY',
  'Remarks',
  'Timestamp',
  'Userstamp',
];

export interface MaterialIssueModuleProps {
  lockedMode?: 'WIP_TO_WIP';
  lockedWipToWip?: boolean;
  prefill?: Record<string, string | number> | null;
}

export const MaterialIssueModule: React.FC<MaterialIssueModuleProps> = ({
  lockedMode,
  lockedWipToWip,
  prefill,
}) => {
  const isLockedWip = lockedMode === 'WIP_TO_WIP' || Boolean(lockedWipToWip);
  const viewId = isLockedWip ? 'VIEW-WIP-TRANSFER' : 'VIEW-MAT-FORM';

  const {
    wms,
    wip,
    deptPicker,
    rackMaster,
    materialIssues,
    insertMaterialIssue,
    deleteRecord,
    getPermissionsForSide,
  } = useErpData();
  const perms = getPermissionsForSide('INVENTORY');
  const { getColLabel, getColOptions, designFieldClass } = useTableMetadata(
    'material_issue',
    viewId
  );

  const [txnType, setTxnType] = useState<'ISSUE' | 'RETURN' | 'WIP_TO_WIP'>(
    isLockedWip ? 'WIP_TO_WIP' : 'ISSUE'
  );
  const [userstamp, setUserstamp] = useState<string>('PREM');
  const [batchScan, setBatchScan] = useState<string>('');

  const [fromWmsBin, setFromWmsBin] = useState<string>('');
  const [wmsStockUid, setWmsStockUid] = useState<string>('');
  const [fromWipBin, setFromWipBin] = useState<string>('');
  const [wipStockUid, setWipStockUid] = useState<string>('');
  const [toWipBin, setToWipBin] = useState<string>('WIPPB3MR');
  const [toWmsBin, setToWmsBin] = useState<string>('G2RM-01');
  const [qty, setQty] = useState<string>('');
  const [department, setDepartment] = useState<string>('PAPER BAG');
  const [jobNo, setJobNo] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [extraValues, setExtraValues] = useState<Record<string, any>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isLockedWip) {
      setTxnType('WIP_TO_WIP');
    }
  }, [isLockedWip]);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.Transaction_Type && !isLockedWip) {
      setTxnType(prefill.Transaction_Type as any);
    }
    if (prefill.From_WMS_Bin) {
      setFromWmsBin(String(prefill.From_WMS_Bin));
    }
    if (prefill.wms_stock_uid) {
      setWmsStockUid(String(prefill.wms_stock_uid));
    }
    if (prefill.QTY !== undefined) {
      setQty(String(prefill.QTY));
    }
  }, [prefill, isLockedWip]);

  const userstampOptions = useMemo(
    () => getColOptions('Userstamp', ['PREM', 'SUDHEER']),
    [getColOptions]
  );

  const activeWmsBins = useMemo(() => {
    const s = new Set<string>();
    for (const r of wms) {
      if (r.Balance_QTY > 0 && r.BIN) s.add(r.BIN);
    }
    return Array.from(s).sort();
  }, [wms]);

  const activeWmsInSelectedBin = useMemo(
    () => wms.filter((r) => r.Balance_QTY > 0 && r.BIN === fromWmsBin),
    [wms, fromWmsBin]
  );

  const activeWipBins = useMemo(() => {
    const s = new Set<string>();
    for (const r of wip) {
      if (r.Balance_QTY > 0 && r.WIP_BIN) s.add(r.WIP_BIN);
    }
    return Array.from(s).sort();
  }, [wip]);

  const activeWipInSelectedBin = useMemo(
    () => wip.filter((r) => r.Balance_QTY > 0 && r.WIP_BIN === fromWipBin),
    [wip, fromWipBin]
  );

  const destinationWipBins = useMemo(() => {
    const allBins = Array.from(new Set(deptPicker.map((d) => d.WIP_BIN)));
    if (txnType === 'WIP_TO_WIP') {
      return allBins.filter((b) => b !== fromWipBin);
    }
    return allBins;
  }, [deptPicker, txnType, fromWipBin]);

  const resolvedItem = useMemo(() => {
    if (txnType === 'ISSUE') {
      const w = wms.find((r) => r.wms_uid === wmsStockUid);
      if (!w) return null;
      return {
        productCode: w.PRODUCT_CODE,
        description: w.Description,
        unit: w.UNIT,
        brand: w.Brand || 'HOTPACK',
        balance: w.Balance_QTY,
        batchNo: w.Batch_No,
      };
    }
    const wp = wip.find((r) => r.wip_uid === wipStockUid);
    if (!wp) return null;
    return {
      productCode: wp.PRODUCT_CODE,
      description: wp.Description,
      unit: wp.UNIT,
      brand: wp.Brand || 'HOTPACK',
      balance: wp.Balance_QTY,
      batchNo: wp.Batch_No,
    };
  }, [txnType, wmsStockUid, wipStockUid, wms, wip]);

  const handleBatchScan = (rawScan: string) => {
    setBatchScan(rawScan);
    setErrorMsg(null);
    if (!rawScan.trim()) return;

    if (txnType === 'ISSUE') {
      const foundWms = lookupWmsByBatchScan(rawScan, wms);
      if (foundWms) {
        setFromWmsBin(foundWms.BIN);
        setWmsStockUid(foundWms.wms_uid);
        setQty(String(foundWms.Balance_QTY));
      } else {
        setErrorMsg(`No active WMS stock found for "${rawScan}".`);
      }
    } else {
      const foundWip = lookupWipByBatchScan(rawScan, wip);
      if (foundWip) {
        setFromWipBin(foundWip.WIP_BIN);
        setWipStockUid(foundWip.wip_uid);
        setQty(String(foundWip.Balance_QTY));
      } else {
        setErrorMsg(`No active WIP stock found for "${rawScan}".`);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!perms.canEdit) {
      setErrorMsg('Edit permission required for Inventory.');
      return;
    }

    const qtyNum = Number(qty) || 0;
    const avail = resolvedItem?.balance || 0;

    const check = validateMaterialIssue({
      Transaction_Type: txnType,
      From_WMS_Bin: fromWmsBin,
      wms_stock_uid: wmsStockUid,
      To_WIP_Bin: toWipBin,
      From_WIP_Bin: fromWipBin,
      wip_stock_uid: wipStockUid,
      To_WMS_Bin: toWmsBin,
      QTY: qtyNum,
      availableBalance: avail,
    });

    if (!check.valid || !resolvedItem) {
      setErrorMsg(check.error || 'Please select a valid stock item.');
      return;
    }

    const res = await insertMaterialIssue({
      Transaction_Type: txnType,
      'Batch No': resolvedItem.batchNo,
      From_WMS_Bin: txnType === 'ISSUE' ? fromWmsBin : undefined,
      wms_stock_uid: txnType === 'ISSUE' ? wmsStockUid : undefined,
      From_WIP_Bin: txnType !== 'ISSUE' ? fromWipBin : undefined,
      wip_stock_uid: txnType !== 'ISSUE' ? wipStockUid : undefined,
      To_WIP_Bin: txnType !== 'RETURN' ? toWipBin : undefined,
      To_WMS_Bin: txnType === 'RETURN' ? toWmsBin : undefined,
      Department: department,
      'Job No': jobNo,
      'Product Code': resolvedItem.productCode,
      Description: resolvedItem.description,
      Brand: resolvedItem.brand,
      Unit: resolvedItem.unit,
      QTY: qtyNum,
      Remarks: remarks,
      Userstamp: userstamp,
      ...extraValues,
    } as any);

    setBatchScan('');
    setQty('');
    if (res.status === 'QUEUED_FOR_APPROVAL') {
      setSuccessMsg('Queued in Approval Master.');
    } else {
      setSuccessMsg(
        `Saved ${txnType}: ${qtyNum} ${resolvedItem.unit} of ${resolvedItem.productCode}.`
      );
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-84px)] overflow-hidden">
      <div className="lg:col-span-5 h-full min-h-0 flex flex-col">
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col h-full min-h-0">
          <div className="px-5 py-3.5 border-b border-slate-100 shrink-0 bg-white flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              {isLockedWip ? 'WIP-to-WIP Transfer' : 'Material Issue & Return'}
            </h2>
            <ErpModuleHeaderConfigButton
              tableName="material_issue"
              viewId={viewId}
            />
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto">
            {!isLockedWip && (
              <div
                data-erp-table="material_issue"
                data-erp-column="Transaction_Type"
                data-erp-view={viewId}
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="material_issue"
                  columnName="Transaction_Type"
                  fallbackLabel="Transaction Type"
                  viewId={viewId}
                />
                <div className="grid grid-cols-3 gap-2">
                  {(['ISSUE', 'RETURN', 'WIP_TO_WIP'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setTxnType(t);
                        setErrorMsg(null);
                      }}
                      className={`py-2 px-2 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                        txnType === t
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {t.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div
              data-erp-table="material_issue"
              data-erp-column="Batch No"
              data-erp-view={viewId}
              className={designFieldClass}
            >
              <ScannerInput
                label={getColLabel('Batch No', 'Scan Product Code')}
                value={batchScan}
                onChange={setBatchScan}
                onScan={handleBatchScan}
                placeholder="Scan Product Code..."
              />
            </div>

            {txnType === 'ISSUE' ? (
              <div className="grid grid-cols-2 gap-3">
                <div
                  data-erp-table="material_issue"
                  data-erp-column="From_WMS_Bin"
                  data-erp-view={viewId}
                  className={designFieldClass}
                >
                  <ErpFieldLabel
                    tableName="material_issue"
                    columnName="From_WMS_Bin"
                    fallbackLabel="From WMS Bin"
                    required
                    viewId={viewId}
                  />
                  <select
                    value={fromWmsBin}
                    onChange={(e) => {
                      const b = e.target.value;
                      setFromWmsBin(b);
                      const list = wms.filter(
                        (r) => r.Balance_QTY > 0 && r.BIN === b
                      );
                      if (list.length === 1) {
                        setWmsStockUid(list[0].wms_uid);
                        setQty(String(list[0].Balance_QTY));
                      } else {
                        setWmsStockUid('');
                      }
                    }}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  >
                    <option value="">-- Select Bin --</option>
                    {activeWmsBins.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  data-erp-table="material_issue"
                  data-erp-column="wms_stock_uid"
                  data-erp-view={viewId}
                  className={designFieldClass}
                >
                  <ErpFieldLabel
                    tableName="material_issue"
                    columnName="wms_stock_uid"
                    fallbackLabel="WMS Stock"
                    required
                    viewId={viewId}
                  />
                  <select
                    value={wmsStockUid}
                    onChange={(e) => {
                      setWmsStockUid(e.target.value);
                      const found = wms.find((r) => r.wms_uid === e.target.value);
                      if (found) setQty(String(found.Balance_QTY));
                    }}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  >
                    <option value="">-- Select Stock --</option>
                    {activeWmsInSelectedBin.map((r) => (
                      <option key={r.wms_uid} value={r.wms_uid}>
                        {r.PRODUCT_CODE} • {r.Balance_QTY} {r.UNIT}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div
                  data-erp-table="material_issue"
                  data-erp-column="From_WIP_Bin"
                  data-erp-view={viewId}
                  className={designFieldClass}
                >
                  <ErpFieldLabel
                    tableName="material_issue"
                    columnName="From_WIP_Bin"
                    fallbackLabel="From WIP Bin"
                    required
                    viewId={viewId}
                  />
                  <select
                    value={fromWipBin}
                    onChange={(e) => {
                      const b = e.target.value;
                      setFromWipBin(b);
                      const list = wip.filter(
                        (r) => r.Balance_QTY > 0 && r.WIP_BIN === b
                      );
                      if (list.length === 1) {
                        setWipStockUid(list[0].wip_uid);
                        setQty(String(list[0].Balance_QTY));
                      } else {
                        setWipStockUid('');
                      }
                    }}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  >
                    <option value="">-- Select WIP Bin --</option>
                    {activeWipBins.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  data-erp-table="material_issue"
                  data-erp-column="wip_stock_uid"
                  data-erp-view={viewId}
                  className={designFieldClass}
                >
                  <ErpFieldLabel
                    tableName="material_issue"
                    columnName="wip_stock_uid"
                    fallbackLabel="WIP Stock"
                    required
                    viewId={viewId}
                  />
                  <select
                    value={wipStockUid}
                    onChange={(e) => {
                      setWipStockUid(e.target.value);
                      const found = wip.find((r) => r.wip_uid === e.target.value);
                      if (found) setQty(String(found.Balance_QTY));
                    }}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  >
                    <option value="">-- Select Stock --</option>
                    {activeWipInSelectedBin.map((r) => (
                      <option key={r.wip_uid} value={r.wip_uid}>
                        {r.PRODUCT_CODE} • {r.Balance_QTY} {r.UNIT}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {txnType !== 'RETURN' ? (
              <div
                data-erp-table="material_issue"
                data-erp-column="To_WIP_Bin"
                data-erp-view={viewId}
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="material_issue"
                  columnName="To_WIP_Bin"
                  fallbackLabel="To WIP Bin"
                  required
                  viewId={viewId}
                />
                <select
                  value={toWipBin}
                  onChange={(e) => setToWipBin(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                >
                  {destinationWipBins.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div
                data-erp-table="material_issue"
                data-erp-column="To_WMS_Bin"
                data-erp-view={viewId}
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="material_issue"
                  columnName="To_WMS_Bin"
                  fallbackLabel="To WMS Bin"
                  required
                  viewId={viewId}
                />
                <select
                  value={toWmsBin}
                  onChange={(e) => setToWmsBin(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                >
                  {rackMaster.map((r) => (
                    <option key={r.row_id} value={r.BIN}>
                      {r.BIN}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {resolvedItem && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 grid grid-cols-3 gap-2 text-xs">
                <div data-erp-table="material_issue" data-erp-column="Product Code">
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {getColLabel('Product Code', 'Product Code')}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {resolvedItem.productCode}
                  </span>
                </div>
                <div data-erp-table="material_issue" data-erp-column="Brand">
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {getColLabel('Brand', 'Brand')}
                  </span>
                  <span className="font-semibold text-slate-800">
                    {resolvedItem.brand}
                  </span>
                </div>
                <div data-erp-table="material_issue" data-erp-column="Unit">
                  <span className="text-[10px] text-slate-400 uppercase block">Available</span>
                  <span className="font-mono font-bold text-emerald-700">
                    {resolvedItem.balance} {resolvedItem.unit}
                  </span>
                </div>
                <div className="col-span-3 pt-1 border-t border-slate-200/60" data-erp-table="material_issue" data-erp-column="Description">
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {getColLabel('Description', 'Description')}
                  </span>
                  <span className="text-slate-700">{resolvedItem.description}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div
                data-erp-table="material_issue"
                data-erp-column="QTY"
                data-erp-view={viewId}
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="material_issue"
                  columnName="QTY"
                  fallbackLabel="Qty"
                  required
                  viewId={viewId}
                />
                <input
                  type="number"
                  step="any"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>
              <div
                data-erp-table="material_issue"
                data-erp-column="Userstamp"
                data-erp-view={viewId}
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="material_issue"
                  columnName="Userstamp"
                  fallbackLabel="User"
                  viewId={viewId}
                />
                <select
                  value={userstamp}
                  onChange={(e) => setUserstamp(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                >
                  {userstampOptions.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <ErpExtraColumnsFormSection
              tableName="material_issue"
              knownColumns={KNOWN_MATERIAL_ISSUE_COLS}
              values={extraValues}
              onChange={(col, val) =>
                setExtraValues((prev) => ({ ...prev, [col]: val }))
              }
              recordContext={{
                Transaction_Type: txnType,
                'Batch No': resolvedItem?.batchNo,
                'Product Code': resolvedItem?.productCode,
                Description: resolvedItem?.description,
                Brand: resolvedItem?.brand,
                Unit: resolvedItem?.unit,
                QTY: Number(qty) || 0,
                Userstamp: userstamp,
              }}
              viewId={viewId}
            />

            {errorMsg && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-800 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!perms.canEdit}
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-sm rounded-lg shadow-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              Save {txnType.replace(/_/g, ' ')}
            </button>
          </form>
        </div>
      </div>

      <div className="lg:col-span-7 h-full min-h-0 flex flex-col gap-4 overflow-y-auto">
        <SyncedTable
          tableName="wip"
          dashboardId={isLockedWip ? 'wip_transfer' : undefined}
          title="WIP Floor Stock"
          side="INVENTORY"
          rows={wip.filter((w) => w.Balance_QTY > 0) as unknown as Array<Record<string, unknown>>}
          rowKey={(r) => String(r.wip_uid)}
        />

        <SyncedTable
          tableName="material_issue"
          dashboardId="material_issue"
          viewId={viewId}
          title="Material Issue & Return History"
          side="INVENTORY"
          rows={materialIssues as unknown as Array<Record<string, unknown>>}
          rowKey={(r) => String(r.issue_uid)}
          onDeleteRow={(id) => deleteRecord('material_issue', id)}
        />
      </div>
    </div>
  );
};

