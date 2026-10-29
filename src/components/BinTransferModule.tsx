import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, CheckCircle2 } from 'lucide-react';
import { useErpData } from '../lib/supabase';
import { validateBinTransfer } from '../lib/triggers';
import { ScannerInput } from './ScannerInput';
import { SyncedTable } from './SyncedTable';
import {
  useTableMetadata,
  ErpFieldLabel,
  ErpModuleHeaderConfigButton,
  ErpExtraColumnsFormSection,
} from './ErpMetadataFields';

const KNOWN_BIN_TRANSFER_COLS = [
  'transfer_uid',
  'stock_uid',
  'Transfer_Type',
  'From_Location',
  'To_Location',
  'Transfer_QTY',
  'TIMESTAMP',
  'Userstamp',
  'Description',
  'Unit',
  'Product Code',
  'Brand',
  'From_Bin',
  'bin_stock_uid',
  'To_Bin',
];

export interface BinTransferModuleProps {
  prefill?: Record<string, string | number> | null;
}

export const BinTransferModule: React.FC<BinTransferModuleProps> = ({
  prefill,
}) => {
  const { gfg, wms, rackMaster, binTransfers, insertBinTransfer, deleteRecord, getPermissionsForSide } =
    useErpData();
  const perms = getPermissionsForSide('WMS');
  const { getColLabel, getColOptions, designFieldClass } = useTableMetadata(
    'BIN_TRANSFER',
    'VIEW-BIN-TRANSFER'
  );

  const [transferType, setTransferType] = useState<'GFG_TO_BIN' | 'BIN_TO_GFG' | 'BIN_TO_BIN'>(
    'GFG_TO_BIN'
  );
  const [stockUid, setStockUid] = useState<string>('');
  const [fromBin, setFromBin] = useState<string>('');
  const [binStockUid, setBinStockUid] = useState<string>('');
  const [toBin, setToBin] = useState<string>('G1AA-01');
  const [transferQty, setTransferQty] = useState<string>('');
  const [userstamp, setUserstamp] = useState<string>('CHANDRA');
  const [scanValue, setScanValue] = useState<string>('');
  const [extraValues, setExtraValues] = useState<Record<string, any>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.Transfer_Type) {
      setTransferType(prefill.Transfer_Type as any);
    }
    if (prefill.stock_uid) {
      setStockUid(String(prefill.stock_uid));
    }
    if (prefill.From_Bin) {
      setFromBin(String(prefill.From_Bin));
    }
    if (prefill.bin_stock_uid) {
      setBinStockUid(String(prefill.bin_stock_uid));
    }
    if (prefill.Transfer_QTY !== undefined) {
      setTransferQty(String(prefill.Transfer_QTY));
    }
  }, [prefill]);

  const userstampOptions = useMemo(
    () => getColOptions('Userstamp', ['CHANDRA', 'PUSHPA', 'ASKAR', 'SIRAJ']),
    [getColOptions]
  );

  const activeGfg = useMemo(() => gfg.filter((r) => r.BALANCE > 0), [gfg]);

  const binsWithStock = useMemo(() => {
    const set = new Set<string>();
    for (const r of wms) {
      if (r.Balance_QTY > 0 && r.BIN) set.add(r.BIN);
    }
    return Array.from(set).sort();
  }, [wms]);

  const wmsItemsInFromBin = useMemo(
    () => wms.filter((r) => r.Balance_QTY > 0 && r.BIN === fromBin),
    [wms, fromBin]
  );

  const destinationBins = useMemo(
    () =>
      rackMaster.filter((r) =>
        transferType === 'BIN_TO_BIN' ? r.BIN !== fromBin : true
      ),
    [rackMaster, transferType, fromBin]
  );

  const selectedSourceMeta = useMemo(() => {
    if (transferType === 'GFG_TO_BIN') {
      const g = gfg.find((r) => r.GFG_UID === stockUid);
      if (!g) return null;
      return {
        productCode: g['Product Code'],
        description: g.Description,
        unit: g.UNIT,
        brand: g.Brand || 'HOTPACK',
        balance: g.BALANCE,
      };
    }
    const w = wms.find((r) => r.wms_uid === binStockUid);
    if (!w) return null;
    return {
      productCode: w.PRODUCT_CODE,
      description: w.Description,
      unit: w.UNIT,
      brand: w.Brand || 'HOTPACK',
      balance: w.Balance_QTY,
    };
  }, [transferType, stockUid, binStockUid, gfg, wms]);

  const handleFromBinChange = (binCode: string) => {
    setFromBin(binCode);
    const items = wms.filter((r) => r.Balance_QTY > 0 && r.BIN === binCode);
    if (items.length === 1) {
      setBinStockUid(items[0].wms_uid);
      setTransferQty(String(items[0].Balance_QTY));
    } else {
      setBinStockUid('');
      setTransferQty('');
    }
  };

  const handleScan = (val: string) => {
    const clean = val.trim().toUpperCase();
    if (transferType === 'GFG_TO_BIN') {
      const matched = activeGfg.find(
        (r) =>
          r.Barcode.toUpperCase() === clean ||
          r.GFG_UID.toUpperCase() === clean ||
          r['Product Code'].toUpperCase() === clean
      );
      if (matched) {
        setStockUid(matched.GFG_UID);
        setTransferQty(String(matched.BALANCE));
      }
    } else {
      const matched = wms.find(
        (r) =>
          r.Balance_QTY > 0 &&
          (r.Batch_No.toUpperCase() === clean ||
            r.wms_uid.toUpperCase() === clean ||
            r.PRODUCT_CODE.toUpperCase() === clean)
      );
      if (matched) {
        setFromBin(matched.BIN);
        setBinStockUid(matched.wms_uid);
        setTransferQty(String(matched.Balance_QTY));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!perms.canEdit) {
      setErrorMsg('Edit permission required for WMS.');
      return;
    }

    const qtyNum = Number(transferQty) || 0;
    const avail = selectedSourceMeta?.balance || 0;

    const check = validateBinTransfer({
      Transfer_Type: transferType,
      stock_uid: stockUid,
      bin_stock_uid: binStockUid,
      From_Bin: fromBin,
      To_Bin: toBin,
      Transfer_QTY: qtyNum,
      availableBalance: avail,
    });

    if (!check.valid || !selectedSourceMeta) {
      setErrorMsg(check.error || 'Please select a valid source item.');
      return;
    }

    const res = await insertBinTransfer({
      Transfer_Type: transferType,
      stock_uid: transferType === 'GFG_TO_BIN' ? stockUid : undefined,
      From_Bin: transferType !== 'GFG_TO_BIN' ? fromBin : undefined,
      From_Location: transferType !== 'GFG_TO_BIN' ? fromBin : 'GFG',
      bin_stock_uid: transferType !== 'GFG_TO_BIN' ? binStockUid : undefined,
      To_Bin: transferType !== 'BIN_TO_GFG' ? toBin : undefined,
      To_Location: transferType !== 'BIN_TO_GFG' ? toBin : 'GFG',
      'Product Code': selectedSourceMeta.productCode,
      Description: selectedSourceMeta.description,
      Unit: selectedSourceMeta.unit,
      Brand: selectedSourceMeta.brand,
      Transfer_QTY: qtyNum,
      Userstamp: userstamp,
      ...extraValues,
    } as any);

    setTransferQty('');
    if (res.status === 'QUEUED_FOR_APPROVAL') {
      setSuccessMsg('Bin Transfer queued in Approval Master.');
    } else {
      setSuccessMsg(
        `Transferred ${qtyNum} ${selectedSourceMeta.unit} of ${selectedSourceMeta.productCode}.`
      );
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-84px)] overflow-hidden">
      <div className="lg:col-span-5 h-full min-h-0 flex flex-col">
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col h-full min-h-0">
          <div className="px-5 py-3.5 border-b border-slate-100 shrink-0 bg-white flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Bin Transfer
            </h2>
            <ErpModuleHeaderConfigButton
              tableName="BIN_TRANSFER"
              viewId="VIEW-BIN-TRANSFER"
            />
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto">
            <div
              data-erp-table="BIN_TRANSFER"
              data-erp-column="Transfer_Type"
              data-erp-view="VIEW-BIN-TRANSFER"
              className={designFieldClass}
            >
              <ErpFieldLabel
                tableName="BIN_TRANSFER"
                columnName="Transfer_Type"
                fallbackLabel="Transfer Type"
                viewId="VIEW-BIN-TRANSFER"
              />
              <div className="grid grid-cols-3 gap-2">
                {(['GFG_TO_BIN', 'BIN_TO_GFG', 'BIN_TO_BIN'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setTransferType(mode);
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                      transferType === mode
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {mode.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div
              data-erp-table="BIN_TRANSFER"
              data-erp-column="Product Code"
              data-erp-view="VIEW-BIN-TRANSFER"
              className={designFieldClass}
            >
              <ScannerInput
                label={getColLabel('Product Code', 'Scan Product Code')}
                value={scanValue}
                onChange={setScanValue}
                onScan={handleScan}
                placeholder="Scan Product Code..."
              />
            </div>

            {transferType === 'GFG_TO_BIN' ? (
              <div
                data-erp-table="BIN_TRANSFER"
                data-erp-column="stock_uid"
                data-erp-view="VIEW-BIN-TRANSFER"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="BIN_TRANSFER"
                  columnName="stock_uid"
                  fallbackLabel="Source GFG Stock"
                  required
                  viewId="VIEW-BIN-TRANSFER"
                />
                <select
                  value={stockUid}
                  onChange={(e) => {
                    setStockUid(e.target.value);
                    const g = gfg.find((r) => r.GFG_UID === e.target.value);
                    if (g) setTransferQty(String(g.BALANCE));
                  }}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                >
                  <option value="">-- Select GFG Stock --</option>
                  {activeGfg.map((g) => (
                    <option key={g.GFG_UID} value={g.GFG_UID}>
                      {g['Product Code']} • {g.Brand || 'HOTPACK'} • {g.BALANCE} {g.UNIT}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div
                  data-erp-table="BIN_TRANSFER"
                  data-erp-column="From_Location"
                  data-erp-view="VIEW-BIN-TRANSFER"
                  className={designFieldClass}
                >
                  <ErpFieldLabel
                    tableName="BIN_TRANSFER"
                    columnName="From_Location"
                    fallbackLabel="From Bin"
                    required
                    viewId="VIEW-BIN-TRANSFER"
                  />
                  <select
                    value={fromBin}
                    onChange={(e) => handleFromBinChange(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  >
                    <option value="">-- Select Bin --</option>
                    {binsWithStock.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  data-erp-table="BIN_TRANSFER"
                  data-erp-column="bin_stock_uid"
                  data-erp-view="VIEW-BIN-TRANSFER"
                  className={designFieldClass}
                >
                  <ErpFieldLabel
                    tableName="BIN_TRANSFER"
                    columnName="bin_stock_uid"
                    fallbackLabel="Bin Stock"
                    required
                    viewId="VIEW-BIN-TRANSFER"
                  />
                  <select
                    value={binStockUid}
                    onChange={(e) => {
                      setBinStockUid(e.target.value);
                      const w = wms.find((r) => r.wms_uid === e.target.value);
                      if (w) setTransferQty(String(w.Balance_QTY));
                    }}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  >
                    <option value="">-- Select Item --</option>
                    {wmsItemsInFromBin.map((w) => (
                      <option key={w.wms_uid} value={w.wms_uid}>
                        {w.PRODUCT_CODE} • {w.Balance_QTY} {w.UNIT}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {transferType !== 'BIN_TO_GFG' && (
              <div
                data-erp-table="BIN_TRANSFER"
                data-erp-column="To_Location"
                data-erp-view="VIEW-BIN-TRANSFER"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="BIN_TRANSFER"
                  columnName="To_Location"
                  fallbackLabel="To Bin"
                  required
                  viewId="VIEW-BIN-TRANSFER"
                />
                <select
                  value={toBin}
                  onChange={(e) => setToBin(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                >
                  {destinationBins.map((r) => (
                    <option key={r.row_id} value={r.BIN}>
                      {r.BIN}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selectedSourceMeta && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 grid grid-cols-3 gap-2 text-xs">
                <div data-erp-table="BIN_TRANSFER" data-erp-column="Product Code">
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {getColLabel('Product Code', 'Product Code')}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {selectedSourceMeta.productCode}
                  </span>
                </div>
                <div data-erp-table="BIN_TRANSFER" data-erp-column="Brand">
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {getColLabel('Brand', 'Brand')}
                  </span>
                  <span className="font-semibold text-slate-800">
                    {selectedSourceMeta.brand}
                  </span>
                </div>
                <div data-erp-table="BIN_TRANSFER" data-erp-column="Unit">
                  <span className="text-[10px] text-slate-400 uppercase block">Available</span>
                  <span className="font-mono font-bold text-emerald-700">
                    {selectedSourceMeta.balance} {selectedSourceMeta.unit}
                  </span>
                </div>
                <div className="col-span-3 pt-1 border-t border-slate-200/60" data-erp-table="BIN_TRANSFER" data-erp-column="Description">
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {getColLabel('Description', 'Description')}
                  </span>
                  <span className="text-slate-700">{selectedSourceMeta.description}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div
                data-erp-table="BIN_TRANSFER"
                data-erp-column="Transfer_QTY"
                data-erp-view="VIEW-BIN-TRANSFER"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="BIN_TRANSFER"
                  columnName="Transfer_QTY"
                  fallbackLabel="Qty"
                  required
                  viewId="VIEW-BIN-TRANSFER"
                />
                <input
                  type="number"
                  step="any"
                  value={transferQty}
                  onChange={(e) => setTransferQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>
              <div
                data-erp-table="BIN_TRANSFER"
                data-erp-column="Userstamp"
                data-erp-view="VIEW-BIN-TRANSFER"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="BIN_TRANSFER"
                  columnName="Userstamp"
                  fallbackLabel="User"
                  viewId="VIEW-BIN-TRANSFER"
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
              tableName="BIN_TRANSFER"
              knownColumns={KNOWN_BIN_TRANSFER_COLS}
              values={extraValues}
              onChange={(col, val) =>
                setExtraValues((prev) => ({ ...prev, [col]: val }))
              }
              recordContext={{
                Transfer_Type: transferType,
                From_Location: transferType !== 'GFG_TO_BIN' ? fromBin : 'GFG',
                To_Location: transferType !== 'BIN_TO_GFG' ? toBin : 'GFG',
                'Product Code': selectedSourceMeta?.productCode,
                Description: selectedSourceMeta?.description,
                Unit: selectedSourceMeta?.unit,
                Brand: selectedSourceMeta?.brand,
                Transfer_QTY: Number(transferQty) || 0,
                Userstamp: userstamp,
              }}
              viewId="VIEW-BIN-TRANSFER"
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
              <ArrowLeftRight className="w-4 h-4" />
              Save Bin Transfer
            </button>
          </form>
        </div>
      </div>

      <div className="lg:col-span-7 h-full min-h-0 flex flex-col">
        <SyncedTable
          tableName="BIN_TRANSFER"
          dashboardId="bin_transfer"
          viewId="VIEW-BIN-TRANSFER"
          title="Bin Transfers"
          side="WMS"
          rows={binTransfers as unknown as Array<Record<string, unknown>>}
          rowKey={(r) => String(r.transfer_uid)}
          onDeleteRow={(id) => deleteRecord('BIN_TRANSFER', id)}
        />
      </div>
    </div>
  );
};

