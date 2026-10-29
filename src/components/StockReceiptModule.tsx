import React, { useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, Plus } from 'lucide-react';
import { useErpData } from '../lib/supabase';
import {
  checkUnusualStockQtyWarning,
  validateStockReceipt,
} from '../lib/triggers';
import { ScannerInput } from './ScannerInput';
import { SyncedTable } from './SyncedTable';
import {
  UniversalProductSelector,
  DualUnitQuantityInput,
} from './UniversalProductSelector';
import {
  resolveProductIdentity,
  ResolvedProductIdentity,
  classifyWarehouseBin,
} from '../lib/erpEngine';
import { WarehouseRackSeatMap } from './WarehouseRackSeatMap';
import {
  useTableMetadata,
  ErpFieldLabel,
  ErpModuleHeaderConfigButton,
  ErpExtraColumnsFormSection,
} from './ErpMetadataFields';

const KNOWN_WMS_FORM_COLS = [
  'wms_uid',
  'Receipt_Type',
  'PO_No',
  'Source_Dispatch_UID',
  'PRODUCT_CODE',
  'Description',
  'UNIT',
  'Brand',
  'Batch_No',
  'BIN',
  'QTY_IN_STOCK',
  'Dispatch_QTY',
  'Balance_QTY',
  'LABEL',
  'Remarks',
  'Timestamp',
];

export const StockReceiptModule: React.FC = () => {
  const {
    productMaster,
    rackMaster,
    gfgDispatch,
    wms,
    insertStockReceipt,
    deleteRecord,
    getPermissionsForSide,
  } = useErpData();
  const perms = getPermissionsForSide('INVENTORY');
  const { getColLabel, getColOptions, isColVisible, designFieldClass } =
    useTableMetadata('wms', 'VIEW-STOCK-RECEIPT');

  const [receiptType, setReceiptType] = useState<'PURCHASE' | 'FG_RETURN'>('PURCHASE');
  const [poNo, setPoNo] = useState<string>('PO-DXB-77801');
  const [sourceDispatchUid, setSourceDispatchUid] = useState<string>('');
  const [productId, setProductId] = useState<number | null>(1);
  const [productCode, setProductCode] = useState<string>('01PN3333LOSTBD');
  const [selectedBrand, setSelectedBrand] = useState<string>('LOSTBD');
  const [batchNo, setBatchNo] = useState<string>('LOT-2610-01');
  const [bin, setBin] = useState<string>('G1AA-01');
  const [qtyInStock, setQtyInStock] = useState<string>('2000');
  const [entryUnit, setEntryUnit] = useState<string>('NOS');
  const [baseQtyValue, setBaseQtyValue] = useState<number>(2000);
  const [secondaryQtyValue, setSecondaryQtyValue] = useState<number | null>(1);
  const [remarks, setRemarks] = useState<string>('');
  const [extraValues, setExtraValues] = useState<Record<string, any>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [rightPaneMode, setRightPaneMode] = useState<'TABLE' | 'SEAT_MAP'>('TABLE');

  const selectedProduct = useMemo(
    () =>
      resolveProductIdentity(productMaster, {
        productId,
        productCode,
        brand: selectedBrand,
      }) ||
      productMaster.find(
        (p) =>
          p['Product Code'] === productCode || p.PRODUCT_CODE === productCode
      ),
    [productMaster, productId, productCode, selectedBrand]
  );

  const selectedDispatch = useMemo(
    () => gfgDispatch.find((d) => d.dispatch_uid === sourceDispatchUid),
    [gfgDispatch, sourceDispatchUid]
  );

  const resolvedDescription = selectedProduct?.des || '';
  const resolvedUnit = selectedProduct?.unit || 'NOS';
  const resolvedBrand = selectedProduct?.suppl || selectedBrand || 'LOSTBD';

  const binOptions = useMemo(() => {
    const rackBins = rackMaster.map((r) => r.BIN);
    return getColOptions('BIN', rackBins);
  }, [rackMaster, getColOptions]);

  const qtyNumber = Number(qtyInStock) || 0;
  const unusualWarning = useMemo(
    () => checkUnusualStockQtyWarning(qtyNumber, entryUnit || resolvedUnit),
    [qtyNumber, entryUnit, resolvedUnit]
  );

  const handleDispatchChange = (uid: string) => {
    setSourceDispatchUid(uid);
    const disp = gfgDispatch.find((d) => d.dispatch_uid === uid);
    if (disp) {
      setQtyInStock(String(disp.QTY));
    }
  };

  const handleProductSelection = (resolved: ResolvedProductIdentity) => {
    setProductId(resolved.productId);
    setProductCode(resolved.productCode);
    setSelectedBrand(resolved.brand);
    setEntryUnit(resolved.baseUnit);
  };

  const handleBarcodeLookup = (scanned: string) => {
    const clean = scanned.trim();
    const matched = productMaster.find(
      (p) =>
        p['BARCODE NUMBER'] === clean ||
        p['Product Code'].toUpperCase() === clean.toUpperCase()
    );
    if (matched) {
      setProductId(matched.Product_ID);
      setProductCode(matched['Product Code']);
      setSelectedBrand(matched.suppl || '');
      setEntryUnit(matched.unit || 'NOS');
    } else {
      setBatchNo(clean);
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

    const validation = validateStockReceipt({
      Receipt_Type: receiptType,
      PRODUCT_CODE: productCode,
      Batch_No: receiptType === 'FG_RETURN' ? sourceDispatchUid || 'FG-RET' : batchNo,
      BIN: bin,
      QTY_IN_STOCK: qtyNumber,
      Source_Dispatch_UID: sourceDispatchUid,
      dispatchedQty: selectedDispatch?.QTY,
    });

    if (!validation.valid) {
      setErrorMsg(validation.error || 'Validation failed.');
      return;
    }

    const res = await insertStockReceipt({
      Receipt_Type: receiptType,
      PO_No: receiptType === 'PURCHASE' ? poNo : undefined,
      Source_Dispatch_UID: receiptType === 'FG_RETURN' ? sourceDispatchUid : undefined,
      PRODUCT_CODE: productCode,
      Description: resolvedDescription,
      UNIT: entryUnit || resolvedUnit,
      Brand: resolvedBrand,
      Batch_No:
        receiptType === 'FG_RETURN'
          ? `RET-${sourceDispatchUid}`
          : batchNo.trim(),
      BIN: bin,
      QTY_IN_STOCK: qtyNumber,
      Remarks:
        secondaryQtyValue !== null && selectedProduct?.df_unit
          ? `${remarks ? remarks + ' | ' : ''}Base=${baseQtyValue} ${resolvedUnit}, Secondary=${secondaryQtyValue} ${selectedProduct.df_unit}`
          : remarks,
      ...extraValues,
    } as any);

    if (res.status === 'QUEUED_FOR_APPROVAL') {
      setSuccessMsg('Submitted to Approval Master.');
    } else {
      setSuccessMsg(
        `Saved ${qtyNumber} ${entryUnit || resolvedUnit} of ${productCode} (${resolvedBrand}).`
      );
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-84px)] overflow-hidden">
      <div className="lg:col-span-5 h-full min-h-0 flex flex-col">
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col h-full min-h-0">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Stock Receipt
            </h2>
            <ErpModuleHeaderConfigButton
              tableName="wms"
              viewId="VIEW-STOCK-RECEIPT"
            />
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto">
            {isColVisible('Receipt_Type') && (
              <div
                data-erp-table="wms"
                data-erp-column="Receipt_Type"
                data-erp-view="VIEW-STOCK-RECEIPT"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="wms"
                  columnName="Receipt_Type"
                  fallbackLabel="Receipt Type"
                  viewId="VIEW-STOCK-RECEIPT"
                />
                <div className="grid grid-cols-2 gap-2">
                  {(['PURCHASE', 'FG_RETURN'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setReceiptType(type)}
                      className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                        receiptType === type
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {type === 'PURCHASE' ? 'PURCHASE' : 'FG RETURN'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {receiptType === 'PURCHASE' ? (
              <div
                data-erp-table="wms"
                data-erp-column="PO_No"
                data-erp-view="VIEW-STOCK-RECEIPT"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="wms"
                  columnName="PO_No"
                  fallbackLabel="PO No"
                  viewId="VIEW-STOCK-RECEIPT"
                />
                <input
                  type="text"
                  value={poNo}
                  onChange={(e) => setPoNo(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            ) : (
              <div
                data-erp-table="wms"
                data-erp-column="Source_Dispatch_UID"
                data-erp-view="VIEW-STOCK-RECEIPT"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="wms"
                  columnName="Source_Dispatch_UID"
                  fallbackLabel="Source Dispatch"
                  viewId="VIEW-STOCK-RECEIPT"
                />
                <select
                  value={sourceDispatchUid}
                  onChange={(e) => handleDispatchChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg font-mono"
                >
                  <option value="">-- Select Dispatch --</option>
                  {gfgDispatch.map((d) => (
                    <option key={d.dispatch_uid} value={d.dispatch_uid}>
                      {d.DISPATCH_LABEL || d.dispatch_uid}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div
              data-erp-table="wms"
              data-erp-column="Batch_No"
              data-erp-view="VIEW-STOCK-RECEIPT"
              className={designFieldClass}
            >
              <ScannerInput
                label={getColLabel('Batch_No', 'Scan Product Code / Batch No')}
                value={batchNo}
                onChange={setBatchNo}
                onScan={handleBarcodeLookup}
                placeholder="Scan product barcode or enter Batch No..."
              />
            </div>

            <div
              data-erp-table="wms"
              data-erp-column="PRODUCT_CODE"
              data-erp-view="VIEW-STOCK-RECEIPT"
              className={designFieldClass}
            >
              <UniversalProductSelector
                products={productMaster}
                selectedProductId={productId}
                selectedProductCode={productCode}
                selectedBrand={selectedBrand}
                onSelect={handleProductSelection}
                label={getColLabel('PRODUCT_CODE', 'Product Master Selection')}
                required
                showSeparateFields
              />
            </div>

            <div
              data-erp-table="wms"
              data-erp-column="BIN"
              data-erp-view="VIEW-STOCK-RECEIPT"
              className={designFieldClass}
            >
              <div className="flex items-center justify-between mb-1">
                <ErpFieldLabel
                  tableName="wms"
                  columnName="BIN"
                  fallbackLabel="Bin Location"
                  required
                  viewId="VIEW-STOCK-RECEIPT"
                />
                <button
                  type="button"
                  onClick={() =>
                    setRightPaneMode((prev) =>
                      prev === 'SEAT_MAP' ? 'TABLE' : 'SEAT_MAP'
                    )
                  }
                  className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                    rightPaneMode === 'SEAT_MAP'
                      ? 'bg-amber-400 text-slate-950 border-amber-500'
                      : 'bg-slate-900 text-amber-400 border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  {rightPaneMode === 'SEAT_MAP'
                    ? '✓ Seat Map Open (Click Slot)'
                    : 'Open Rack / Bin Seat Map'}
                </button>
              </div>
              <select
                value={bin}
                onChange={(e) => setBin(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg font-mono"
              >
                {binOptions.map((b) => {
                  const info = classifyWarehouseBin(b);
                  return (
                    <option key={b} value={b}>
                      {b} — {info.isMainWarehouseG1 ? 'G1 Main Warehouse Rack' : 'Multi-Item Bin Area'}
                    </option>
                  );
                })}
              </select>
              <div className="mt-1 flex items-center justify-between text-[10px]">
                {classifyWarehouseBin(bin).isMainWarehouseG1 ? (
                  <span className="text-emerald-700 font-semibold">
                    • G1* Main Warehouse Rack Bin (Bay {classifyWarehouseBin(bin).rowLabel})
                  </span>
                ) : (
                  <span className="text-blue-700 font-semibold">
                    • Created Multi-Item Bin Area — Many items & batches can be added here
                  </span>
                )}
              </div>
            </div>

            <div
              data-erp-table="wms"
              data-erp-column="QTY_IN_STOCK"
              data-erp-view="VIEW-STOCK-RECEIPT"
              className={designFieldClass}
            >
              <DualUnitQuantityInput
                product={selectedProduct}
                value={qtyInStock}
                selectedUnit={entryUnit || resolvedUnit}
                label={getColLabel('QTY_IN_STOCK', 'Receipt Quantity')}
                required
                onChange={(res) => {
                  setQtyInStock(res.entryQty);
                  setEntryUnit(res.entryUnit);
                  setBaseQtyValue(res.baseQty);
                  setSecondaryQtyValue(res.secondaryQty);
                }}
              />
            </div>

            <ErpExtraColumnsFormSection
              tableName="wms"
              knownColumns={KNOWN_WMS_FORM_COLS}
              values={extraValues}
              onChange={(col, val) =>
                setExtraValues((prev) => ({ ...prev, [col]: val }))
              }
              recordContext={{
                Receipt_Type: receiptType,
                PRODUCT_CODE: productCode,
                Description: resolvedDescription,
                UNIT: resolvedUnit,
                Brand: resolvedBrand,
                BIN: bin,
                QTY_IN_STOCK: qtyNumber,
                Balance_QTY: qtyNumber,
              }}
              viewId="VIEW-STOCK-RECEIPT"
            />

            {unusualWarning && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{unusualWarning}</span>
              </div>
            )}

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
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-sm rounded-lg shadow-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Save Stock Receipt
            </button>
          </form>
        </div>
      </div>

      <div className="lg:col-span-7 h-full min-h-0 flex flex-col gap-2">
        <div className="flex items-center justify-between bg-white px-3.5 py-2 rounded-xl border border-slate-200/80 shrink-0">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
            {rightPaneMode === 'TABLE'
              ? 'Warehouse Stock Records'
              : 'Interactive Rack & Multi-Item Bin Seat Map'}
          </div>
          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setRightPaneMode('TABLE')}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                rightPaneMode === 'TABLE'
                  ? 'bg-white text-blue-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Stock Table ({wms.length})
            </button>
            <button
              type="button"
              onClick={() => setRightPaneMode('SEAT_MAP')}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                rightPaneMode === 'SEAT_MAP'
                  ? 'bg-slate-900 text-amber-400 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Rack & Bin Seat Map
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto">
          {rightPaneMode === 'TABLE' ? (
            <SyncedTable
              tableName="wms"
              dashboardId="stock_receipt"
              title="Warehouse Stock"
              side="INVENTORY"
              rows={wms as unknown as Array<Record<string, unknown>>}
              rowKey={(r) => String(r.wms_uid)}
              onDeleteRow={(id) => deleteRecord('wms', id)}
            />
          ) : (
            <WarehouseRackSeatMap
              compactMode
              selectedBinOverride={bin}
              onSelectBinForForm={(selectedBin) => setBin(selectedBin)}
            />
          )}
        </div>
      </div>
    </div>
  );
};
