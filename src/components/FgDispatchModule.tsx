import React, { useMemo, useState } from 'react';
import { Truck, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { useErpData } from '../lib/supabase';
import { validateFgDispatchItem } from '../lib/triggers';
import { LoadingMasterRow } from '../types/database';
import { ScannerInput } from './ScannerInput';
import { SyncedTable } from './SyncedTable';
import {
  useTableMetadata,
  ErpFieldLabel,
  ErpModuleHeaderConfigButton,
  ErpExtraColumnsFormSection,
} from './ErpMetadataFields';

const KNOWN_DISPATCH_COLS = [
  'dispatch_uid',
  'LOADING_REF',
  'GFG_UID',
  'Product_Code',
  'Brand',
  'Description',
  'UNIT',
  'QTY',
  'Timestamp',
  'Userstamp',
  'DOC NO',
  'VEHICLE NO',
];

interface DraftDispatchLine {
  GFG_UID: string;
  Product_Code: string;
  Brand: string;
  Description: string;
  UNIT: string;
  QTY: number;
}

export const FgDispatchModule: React.FC = () => {
  const { gfg, gfgDispatch, insertFgDispatchSession, deleteRecord, getPermissionsForSide } =
    useErpData();
  const perms = getPermissionsForSide('WMS');
  const { getColOptions: getLoadingOptions, designFieldClass } = useTableMetadata(
    'loading_master',
    'VIEW-FG-DISPATCH'
  );
  const { getColLabel: getDispatchColLabel } = useTableMetadata(
    'GFG_DISPATCH',
    'VIEW-FG-DISPATCH'
  );

  const [docType, setDocType] = useState<LoadingMasterRow['DOC TYPE']>('INVOICE');
  const [docNo, setDocNo] = useState<string>('INV-DXB-88901');
  const [vehicleNo, setVehicleNo] = useState<string>('60368 DD DXB');
  const [driverName, setDriverName] = useState<string>('TARIQ');
  const [helperName, setHelperName] = useState<string>('LITUPAN');
  const [userName, setUserName] = useState<string>('ASKAR');
  const [extraValues, setExtraValues] = useState<Record<string, any>>({});

  const [selectedGfgUid, setSelectedGfgUid] = useState<string>('');
  const [scanInput, setScanInput] = useState<string>('');
  const [dispatchQty, setDispatchQty] = useState<string>('');
  const [draftLines, setDraftLines] = useState<DraftDispatchLine[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const docTypeOptions = useMemo(
    () =>
      getLoadingOptions('DOC TYPE', [
        'INVOICE',
        'SALES ORDER',
        'DELIVERY NOTE',
        'BY CALL',
      ]),
    [getLoadingOptions]
  );

  const vehicleOptions = useMemo(
    () => getLoadingOptions('VEHICLE NO', ['60368 DD DXB', '97386 C DXB', 'OUTSIDE']),
    [getLoadingOptions]
  );

  const driverOptions = useMemo(
    () => getLoadingOptions('DRIVER NAME', ['TARIQ', 'SAKEER', 'JABEESH']),
    [getLoadingOptions]
  );

  const helperOptions = useMemo(
    () => getLoadingOptions('HELPER', ['LITUPAN', 'PHATIK', 'SIMON', 'RAJABANSI']),
    [getLoadingOptions]
  );

  const loaderOptions = useMemo(
    () => getLoadingOptions('USER', ['ASKAR', 'SIRAJ', 'SIVA', 'DHANESH', 'IRFAN']),
    [getLoadingOptions]
  );

  const availableGfg = useMemo(
    () =>
      gfg.filter(
        (r) =>
          r.BALANCE > 0 && !draftLines.some((d) => d.GFG_UID === r.GFG_UID)
      ),
    [gfg, draftLines]
  );

  const currentGfgItem = useMemo(
    () => gfg.find((r) => r.GFG_UID === selectedGfgUid),
    [gfg, selectedGfgUid]
  );

  const handleSelectGfg = (uid: string) => {
    setSelectedGfgUid(uid);
    const found = gfg.find((r) => r.GFG_UID === uid);
    if (found) {
      setDispatchQty(String(found.BALANCE));
    }
  };

  const handleBarcodeScan = (code: string) => {
    const clean = code.trim().toUpperCase();
    const matched = gfg.find(
      (r) =>
        r.BALANCE > 0 &&
        (r.Barcode.toUpperCase() === clean ||
          r.GFG_UID.toUpperCase() === clean ||
          r['Product Code'].toUpperCase() === clean)
    );
    if (matched) {
      handleSelectGfg(matched.GFG_UID);
      setErrorMsg(null);
    } else {
      setErrorMsg(`No active GFG staging stock found for "${code}".`);
    }
  };

  const handleAddLine = () => {
    setErrorMsg(null);
    const qtyNum = Number(dispatchQty) || 0;
    const check = validateFgDispatchItem({
      GFG_UID: selectedGfgUid,
      QTY: qtyNum,
      gfgRow: currentGfgItem,
      existingGfgUidsInSession: draftLines.map((d) => d.GFG_UID),
    });

    if (!check.valid || !currentGfgItem) {
      setErrorMsg(check.error || 'Invalid dispatch line.');
      return;
    }

    setDraftLines((prev) => [
      ...prev,
      {
        GFG_UID: currentGfgItem.GFG_UID,
        Product_Code: currentGfgItem['Product Code'],
        Brand: currentGfgItem.Brand || 'HOTPACK',
        Description: currentGfgItem.Description,
        UNIT: currentGfgItem.UNIT,
        QTY: qtyNum,
      },
    ]);
    setSelectedGfgUid('');
    setDispatchQty('');
    setScanInput('');
  };

  const handleCommitSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!perms.canEdit) {
      setErrorMsg('Edit permission required for WMS.');
      return;
    }
    if (!docNo.trim()) {
      setErrorMsg('DOC NO is required.');
      return;
    }
    if (draftLines.length === 0) {
      setErrorMsg('Add at least one item before saving.');
      return;
    }

    const res = await insertFgDispatchSession(
      {
        LOADING_REF: `LD-${Date.now().toString().slice(-5)}`,
        USER: userName,
        'VEHICLE NO': vehicleNo,
        'DRIVER NAME': driverName,
        HELPER: helperName,
        'DOC TYPE': docType,
        'DOC NO': docNo.trim(),
        ...extraValues,
      } as any,
      draftLines.map((l) => ({ GFG_UID: l.GFG_UID, QTY: l.QTY }))
    );

    setDraftLines([]);
    if (res.status === 'QUEUED_FOR_APPROVAL') {
      setSuccessMsg('Dispatch queued in Approval Master.');
    } else {
      setSuccessMsg(`Dispatched ${docType} #${docNo}.`);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-84px)] overflow-hidden">
      <div className="lg:col-span-6 h-full min-h-0 flex flex-col">
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col h-full min-h-0">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              FG Dispatch
            </h2>
            <ErpModuleHeaderConfigButton
              tableName="GFG_DISPATCH"
              viewId="VIEW-FG-DISPATCH"
            />
          </div>

          <form onSubmit={handleCommitSession} className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div
                data-erp-table="loading_master"
                data-erp-column="DOC TYPE"
                data-erp-view="VIEW-FG-DISPATCH"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="loading_master"
                  columnName="DOC TYPE"
                  fallbackLabel="Doc Type"
                  viewId="VIEW-FG-DISPATCH"
                />
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as LoadingMasterRow['DOC TYPE'])}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                >
                  {docTypeOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div
                data-erp-table="loading_master"
                data-erp-column="DOC NO"
                data-erp-view="VIEW-FG-DISPATCH"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="loading_master"
                  columnName="DOC NO"
                  fallbackLabel="Doc No"
                  required
                  viewId="VIEW-FG-DISPATCH"
                />
                <input
                  type="text"
                  value={docNo}
                  onChange={(e) => setDocNo(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div
                data-erp-table="loading_master"
                data-erp-column="VEHICLE NO"
                data-erp-view="VIEW-FG-DISPATCH"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="loading_master"
                  columnName="VEHICLE NO"
                  fallbackLabel="Vehicle No"
                  viewId="VIEW-FG-DISPATCH"
                />
                <select
                  value={vehicleNo}
                  onChange={(e) => setVehicleNo(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                >
                  {vehicleOptions.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div
                data-erp-table="loading_master"
                data-erp-column="DRIVER NAME"
                data-erp-view="VIEW-FG-DISPATCH"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="loading_master"
                  columnName="DRIVER NAME"
                  fallbackLabel="Driver"
                  viewId="VIEW-FG-DISPATCH"
                />
                <select
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                >
                  {driverOptions.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div
                data-erp-table="loading_master"
                data-erp-column="HELPER"
                data-erp-view="VIEW-FG-DISPATCH"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="loading_master"
                  columnName="HELPER"
                  fallbackLabel="Helper"
                  viewId="VIEW-FG-DISPATCH"
                />
                <select
                  value={helperName}
                  onChange={(e) => setHelperName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                >
                  {helperOptions.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              <div
                data-erp-table="loading_master"
                data-erp-column="USER"
                data-erp-view="VIEW-FG-DISPATCH"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="loading_master"
                  columnName="USER"
                  fallbackLabel="Loader"
                  viewId="VIEW-FG-DISPATCH"
                />
                <select
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                >
                  {loaderOptions.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div
                data-erp-table="GFG_DISPATCH"
                data-erp-column="Product_Code"
                data-erp-view="VIEW-FG-DISPATCH"
                className={designFieldClass}
              >
                <ScannerInput
                  label={getDispatchColLabel('Product_Code', 'Scan Product Code')}
                  value={scanInput}
                  onChange={setScanInput}
                  onScan={handleBarcodeScan}
                  placeholder="Scan Product Code..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div
                  className={`sm:col-span-7 ${designFieldClass}`}
                  data-erp-table="GFG_DISPATCH"
                  data-erp-column="GFG_UID"
                  data-erp-view="VIEW-FG-DISPATCH"
                >
                  <ErpFieldLabel
                    tableName="GFG_DISPATCH"
                    columnName="GFG_UID"
                    fallbackLabel="Select GFG Stock"
                    suffix={String(availableGfg.length)}
                    viewId="VIEW-FG-DISPATCH"
                  />
                  <select
                    value={selectedGfgUid}
                    onChange={(e) => handleSelectGfg(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  >
                    <option value="">-- Select Product --</option>
                    {availableGfg.map((r) => (
                      <option key={r.GFG_UID} value={r.GFG_UID}>
                        {r['Product Code']} • {r.Brand || 'HOTPACK'} • {r.BALANCE} {r.UNIT}
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  className={`sm:col-span-3 ${designFieldClass}`}
                  data-erp-table="GFG_DISPATCH"
                  data-erp-column="QTY"
                  data-erp-view="VIEW-FG-DISPATCH"
                >
                  <ErpFieldLabel
                    tableName="GFG_DISPATCH"
                    columnName="QTY"
                    fallbackLabel="Qty"
                    suffix={currentGfgItem ? `Max ${currentGfgItem.BALANCE}` : undefined}
                    viewId="VIEW-FG-DISPATCH"
                  />
                  <input
                    type="number"
                    value={dispatchQty}
                    onChange={(e) => setDispatchQty(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                  />
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={handleAddLine}
                    className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              </div>

              {draftLines.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                      <tr>
                        <th className="py-2 px-3">Product Code</th>
                        <th className="py-2 px-3">Brand</th>
                        <th className="py-2 px-3">Description</th>
                        <th className="py-2 px-3">Unit</th>
                        <th className="py-2 px-3 text-right">Qty</th>
                        <th className="py-2 px-2 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {draftLines.map((line) => (
                        <tr key={line.GFG_UID}>
                          <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                            {line.Product_Code}
                          </td>
                          <td className="py-2 px-3 text-slate-700">{line.Brand}</td>
                          <td className="py-2 px-3 text-slate-600 truncate max-w-[160px]">
                            {line.Description}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600">{line.UNIT}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                            {line.QTY}
                          </td>
                          <td className="py-2 px-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setDraftLines((prev) =>
                                  prev.filter((d) => d.GFG_UID !== line.GFG_UID)
                                )
                              }
                              className="text-rose-500 hover:text-rose-700 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <ErpExtraColumnsFormSection
              tableName="GFG_DISPATCH"
              knownColumns={KNOWN_DISPATCH_COLS}
              values={extraValues}
              onChange={(col, val) =>
                setExtraValues((prev) => ({ ...prev, [col]: val }))
              }
              recordContext={{
                'DOC TYPE': docType,
                'DOC NO': docNo,
                'VEHICLE NO': vehicleNo,
                'DRIVER NAME': driverName,
                HELPER: helperName,
                USER: userName,
              }}
              viewId="VIEW-FG-DISPATCH"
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
              <Truck className="w-4 h-4" />
              Save Dispatch ({draftLines.length})
            </button>
          </form>
        </div>
      </div>

      <div className="lg:col-span-6 h-full min-h-0 flex flex-col gap-4 overflow-y-auto">
        <SyncedTable
          tableName="GFG"
          title="GFG Staging Stock"
          side="WMS"
          rows={gfg.filter((r) => r.BALANCE > 0) as unknown as Array<Record<string, unknown>>}
          rowKey={(r) => String(r.GFG_UID)}
        />

        <SyncedTable
          tableName="GFG_DISPATCH"
          dashboardId="fg_dispatch"
          viewId="VIEW-FG-DISPATCH"
          title="Dispatched Items"
          side="WMS"
          rows={gfgDispatch as unknown as Array<Record<string, unknown>>}
          rowKey={(r) => String(r.dispatch_uid)}
          onDeleteRow={(id) => deleteRecord('GFG_DISPATCH', id)}
        />
      </div>
    </div>
  );
};

