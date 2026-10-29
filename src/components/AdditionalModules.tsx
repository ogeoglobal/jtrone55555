import React, { useEffect, useMemo, useState } from 'react';
import {
  PackageCheck,
  AlertOctagon,
  ClipboardCheck,
  Send,
  CheckCircle2,
  ShieldCheck,
  Lock,
  Layers,
  Warehouse,
} from 'lucide-react';
import { useErpData } from '../lib/supabase';
import { validateFgReceipt } from '../lib/triggers';
import {
  calculatePalletReceiptTransition,
  classifyWarehouseBin,
  filterWarehouseReceivablePallets,
  type FgOutputPalletRecord,
} from '../lib/erpEngine';
import { ScannerInput } from './ScannerInput';
import { SyncedTable } from './SyncedTable';
import {
  useTableMetadata,
  ErpFieldLabel,
  ErpModuleHeaderConfigButton,
  ErpExtraColumnsFormSection,
} from './ErpMetadataFields';

const ENTERPRISE_STORAGE_KEY = 'jtrone6_lite_enterprise_records_v1';

const DEFAULT_WAREHOUSE_PALLETS: FgOutputPalletRecord[] = [
  {
    id: 'PLT-2610-001',
    production_id: 'PROD-261028-DAY-101',
    job_entry_uid: 'PROD-261028-DAY-101',
    job_number: '2604101',
    pallet_no: 'PLT-2610-001',
    barcode: 'GFG-BC-2604101-01',
    product_code: 'PB-TWIST-3226',
    product_description: 'WHITE TWISTED HANDLE CARRIER BAG 32x26x12CM',
    brand: 'HOTPACK',
    department: 'PAPER BAG',
    machine_no: 'MC-PB-01 (GARANT TRIUMPH)',
    shift: 'DAY',
    operator_name: 'RAMESH K',
    produced_qty: 120,
    received_qty: 0,
    variation_qty: 120,
    unit: 'CTN',
    ctn_range: '1-120',
    gross_weight_kg: 1128,
    net_weight_kg: 1080,
    pallet_status: 'CLOSED_FULL',
    existing_pallet_ref: null,
    receipt_status: 'PENDING',
    qc_status: 'APPROVED',
    target_bin: 'G1AA-01',
    created_at: '2026-10-28T10:15:00Z',
  },
  {
    id: 'PLT-2610-002',
    production_id: 'PROD-261028-DAY-102',
    job_entry_uid: 'PROD-261028-DAY-102',
    job_number: '2604102',
    pallet_no: 'PLT-2610-002',
    barcode: 'GFG-BC-2604102-01',
    product_code: 'PB-SOS-1215',
    product_description: 'HOTPACK SOS KRAFT PAPER BAG #12 (250 PCS/CTN)',
    brand: 'HOTPACK',
    department: 'PAPER BAG',
    machine_no: 'MC-PB-02 (NEWLONG)',
    shift: 'DAY',
    operator_name: 'SURESH M',
    produced_qty: 85,
    received_qty: 40,
    variation_qty: 45,
    unit: 'CTN',
    ctn_range: '1-85',
    gross_weight_kg: 765,
    net_weight_kg: 722.5,
    pallet_status: 'CLOSED_FULL',
    existing_pallet_ref: null,
    receipt_status: 'PARTIAL',
    qc_status: 'APPROVED',
    target_bin: 'G1AB-02',
    created_at: '2026-10-28T14:40:00Z',
  },
  {
    id: 'PLT-2610-003',
    production_id: 'PROD-261028-NIGHT-103',
    job_entry_uid: 'PROD-261028-NIGHT-103',
    job_number: '2604105',
    pallet_no: 'PLT-2610-003',
    barcode: 'GFG-BC-2604105-01',
    product_code: 'ALU-FOIL-4511',
    product_description: 'HEAVY DUTY CATERING ALUMINIUM FOIL 45CM x 1KG',
    brand: 'HOTPACK',
    department: 'ALUMINIUM & CLING FILM',
    machine_no: 'PM15250013 - ALUMINUM FOIL REWINDER - (SE-JE45) M/C 86',
    shift: 'NIGHT',
    operator_name: 'ANWAR P',
    produced_qty: 30,
    received_qty: 0,
    variation_qty: 30,
    unit: 'CTN',
    ctn_range: '1-30',
    gross_weight_kg: 210,
    net_weight_kg: 195,
    pallet_status: 'OPEN_PARTIAL',
    existing_pallet_ref: null,
    receipt_status: 'PENDING',
    qc_status: 'PENDING_QC',
    target_bin: 'STAGE-01',
    created_at: '2026-10-28T16:20:00Z',
  },
];

function normalizePalletRecord(raw: any): FgOutputPalletRecord {
  const produced = Number(raw.produced_qty ?? raw.producedQty ?? 0);
  const received = Number(raw.received_qty ?? raw.receivedQty ?? 0);
  const variation = Number(raw.variation_qty ?? raw.variationQty ?? produced - received);
  const palletStatus =
    raw.pallet_status === 'OPEN_PARTIAL' || raw.palletStatus === 'OPEN_PARTIAL'
      ? 'OPEN_PARTIAL'
      : 'CLOSED_FULL';
  const receiptStatus =
    raw.receipt_status || raw.receiptStatus || (received === 0 ? 'PENDING' : received < produced ? 'PARTIAL' : 'RECEIVED');
  const id = String(raw.id || raw.pallet_no || raw.palletNo || `PLT-${Date.now()}`);
  const palletNo = String(raw.pallet_no || raw.palletNo || id);
  return {
    ...raw,
    id,
    production_id: String(raw.production_id || raw.productionId || raw.job_entry_uid || id),
    job_entry_uid: String(raw.job_entry_uid || raw.production_id || raw.productionId || id),
    job_number: String(raw.job_number ?? raw.jobNumber ?? '2604101'),
    pallet_no: palletNo,
    barcode: String(raw.barcode || palletNo),
    product_code: String(raw.product_code || raw.productCode || 'UNKNOWN'),
    product_description: String(raw.product_description || raw.productDescription || ''),
    brand: String(raw.brand || 'HOTPACK'),
    department: String(raw.department || 'PAPER BAG'),
    machine_no: String(raw.machine_no || raw.machine || 'MC-01'),
    shift: raw.shift === 'NIGHT' ? 'NIGHT' : 'DAY',
    operator_name: String(raw.operator_name || raw.operator || 'OPERATOR'),
    produced_qty: produced,
    received_qty: received,
    variation_qty: variation,
    unit: String(raw.unit || 'CTN'),
    ctn_range: String(
      raw.ctn_range ||
        (raw.boxNumberFrom && raw.boxNumberTo
          ? `${raw.boxNumberFrom}-${raw.boxNumberTo}`
          : `1-${produced}`)
    ),
    gross_weight_kg: Number(raw.gross_weight_kg ?? raw.grossWeightKg ?? 0),
    net_weight_kg: Number(raw.net_weight_kg ?? raw.netWeightKg ?? 0),
    pallet_status: palletStatus,
    existing_pallet_ref: raw.existing_pallet_ref ?? raw.existingPalletRef ?? null,
    receipt_status: receiptStatus,
    qc_status: raw.qc_status || 'APPROVED',
    target_bin: String(raw.target_bin || 'G1AA-01'),
    created_at: String(raw.created_at || raw.timestamp || new Date().toISOString()),
  };
}

function loadEnterprisePallets(): FgOutputPalletRecord[] {
  try {
    const raw = localStorage.getItem(ENTERPRISE_STORAGE_KEY);
    if (!raw) return DEFAULT_WAREHOUSE_PALLETS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.pallets) && parsed.pallets.length > 0) {
      return parsed.pallets.map(normalizePalletRecord);
    }
    return DEFAULT_WAREHOUSE_PALLETS;
  } catch {
    return DEFAULT_WAREHOUSE_PALLETS;
  }
}

function saveEnterprisePallets(pallets: FgOutputPalletRecord[]) {
  try {
    const raw = localStorage.getItem(ENTERPRISE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const dualFormatted = pallets.map((p) => ({
      ...p,
      productionId: p.production_id,
      jobNumber: Number(p.job_number) || 0,
      palletNo: p.pallet_no,
      productCode: p.product_code,
      productDescription: p.product_description,
      producedQty: p.produced_qty,
      receivedQty: p.received_qty,
      variationQty: p.variation_qty,
      palletStatus: p.pallet_status,
      existingPalletRef: p.existing_pallet_ref,
      receiptStatus: p.receipt_status,
      timestamp: p.created_at,
    }));
    localStorage.setItem(
      ENTERPRISE_STORAGE_KEY,
      JSON.stringify({ ...parsed, pallets: dualFormatted })
    );
    window.dispatchEvent(new CustomEvent('jtrone6-enterprise-records-updated'));
  } catch {
    // ignore storage errors
  }
}

const KNOWN_JOB_RECEIPT_COLS = [
  'ID',
  'Production Date',
  'Usermail',
  'USER',
  'Job Number',
  'Product Code',
  'Brand',
  'Description',
  'Unit',
  'Qty',
  'Barcode No',
  'Remarks',
  'Pallet No#',
  'CTN No',
];

/**
 * 1. FG Receipt Module (Warehouse FG Receipt & Mismatch Scanner — Strict CLOSED_FULL Pallet Intake)
 */
export const FgReceiptModule: React.FC = () => {
  const {
    jobFalReport,
    jobReceipts,
    rackMaster,
    insertFgReceipt,
    insertStockReceipt,
    deleteRecord,
    getPermissionsForSide,
  } = useErpData();
  const perms = getPermissionsForSide('WMS');
  const { getColLabel, getColOptions, designFieldClass } = useTableMetadata(
    'JOB_RECEIPT',
    'VIEW-FG-RECEIPT'
  );

  const [allPallets, setAllPallets] = useState<FgOutputPalletRecord[]>(() =>
    loadEnterprisePallets()
  );

  useEffect(() => {
    const handleRefresh = () => {
      setAllPallets(loadEnterprisePallets());
    };
    window.addEventListener('jtrone6-enterprise-records-updated', handleRefresh);
    return () =>
      window.removeEventListener('jtrone6-enterprise-records-updated', handleRefresh);
  }, []);

  // STRICT FILTER: Only CLOSED_FULL pallets with receipt_status IN ('PENDING', 'PARTIAL')
  const receivablePallets = useMemo(
    () => filterWarehouseReceivablePallets(allPallets),
    [allPallets]
  );

  const openPartialExcludedCount = useMemo(
    () => allPallets.filter((p) => p.pallet_status === 'OPEN_PARTIAL').length,
    [allPallets]
  );

  const [selectedPalletId, setSelectedPalletId] = useState<string>(
    () => receivablePallets[0]?.id || ''
  );
  const [user, setUser] = useState<string>('PHURBA');
  const [jobNo, setJobNo] = useState<number>(2604101);
  const [qty, setQty] = useState<string>('120');
  const [barcodeNo, setBarcodeNo] = useState<string>('GFG-BC-2604101-01');
  const [palletNo, setPalletNo] = useState<string>('PLT-2610-001');
  const [ctnNo, setCtnNo] = useState<string>('1-120');
  const [targetBin, setTargetBin] = useState<string>('G1AA-01');
  const [remarks, setRemarks] = useState<string>('');
  const [extraValues, setExtraValues] = useState<Record<string, any>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<'QUEUE' | 'LEDGER'>('QUEUE');

  const selectedPallet = useMemo(
    () => allPallets.find((p) => p.id === selectedPalletId) || null,
    [allPallets, selectedPalletId]
  );

  const handleSelectClosedPallet = (pallet: FgOutputPalletRecord) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSelectedPalletId(pallet.id);
    setJobNo(Number(pallet.job_number) || 2604101);
    const remainingQty = Math.max(0, pallet.produced_qty - pallet.received_qty);
    setQty(String(remainingQty > 0 ? remainingQty : pallet.produced_qty));
    setBarcodeNo(pallet.barcode);
    setPalletNo(pallet.pallet_no);
    setCtnNo(pallet.ctn_range || `1-${pallet.produced_qty}`);
    if (pallet.target_bin && pallet.target_bin !== 'STAGE-01') {
      setTargetBin(pallet.target_bin);
    }
  };

  const handleScanPalletBarcode = (code: string) => {
    const clean = code.trim();
    setBarcodeNo(clean);
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!clean) return;

    const matchedPallet = allPallets.find(
      (p) =>
        p.barcode.toUpperCase() === clean.toUpperCase() ||
        p.pallet_no.toUpperCase() === clean.toUpperCase() ||
        p.id.toUpperCase() === clean.toUpperCase()
    );

    if (matchedPallet) {
      if (matchedPallet.pallet_status === 'OPEN_PARTIAL') {
        setErrorMsg(
          `Blocked: Pallet ${matchedPallet.pallet_no} (${matchedPallet.barcode}) has status OPEN_PARTIAL on the shop floor. Only CLOSED_FULL pallets can be received by Warehouse.`
        );
        return;
      }
      if (matchedPallet.receipt_status === 'RECEIVED') {
        setErrorMsg(
          `Pallet ${matchedPallet.pallet_no} has already been fully RECEIVED (${matchedPallet.received_qty} ${matchedPallet.unit}).`
        );
        return;
      }
      handleSelectClosedPallet(matchedPallet);
    }
  };

  const userOptions = useMemo(
    () => getColOptions('USER', ['PHURBA', 'SHIVA', 'BHAKTHA']),
    [getColOptions]
  );

  const selectedJob = useMemo(
    () => jobFalReport.find((j) => Number(j.doc_no) === Number(jobNo)),
    [jobFalReport, jobNo]
  );

  const binOptions = useMemo(() => {
    const codes = Array.from(
      new Set([
        'G1AA-01',
        'G1AB-02',
        'G1AC-03',
        'STAGE-01',
        'DISPATCH-BAY-1',
        ...rackMaster.map((r) => r.RACK),
      ])
    ).filter(Boolean);
    return codes;
  }, [rackMaster]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!perms.canEdit) {
      setErrorMsg('Edit permission required for WMS.');
      return;
    }

    // Check if the operator scanned or selected an OPEN_PARTIAL pallet
    const scannedMatch = allPallets.find(
      (p) =>
        p.id === selectedPalletId ||
        p.pallet_no.toUpperCase() === palletNo.trim().toUpperCase() ||
        p.barcode.toUpperCase() === barcodeNo.trim().toUpperCase()
    );

    if (scannedMatch && scannedMatch.pallet_status === 'OPEN_PARTIAL') {
      setErrorMsg(
        `Blocked: Pallet ${scannedMatch.pallet_no} is OPEN_PARTIAL on the shop floor. Only CLOSED_FULL pallets are eligible for Warehouse FG Receipt.`
      );
      return;
    }

    const qtyNum = Number(qty) || 0;
    const unit = scannedMatch?.unit || selectedJob?.unit || 'CTN';
    const check = validateFgReceipt(qtyNum, unit);
    if (!check.valid) {
      setErrorMsg(check.error || 'Validation failed.');
      return;
    }

    const productCode =
      scannedMatch?.product_code || selectedJob?.part_no || 'UNKNOWN';
    const productDesc =
      scannedMatch?.product_description || selectedJob?.des || '';
    const brandName = scannedMatch?.brand || selectedJob?.suppl || 'HOTPACK';

    let mismatchNote = '';
    if (scannedMatch) {
      const transition = calculatePalletReceiptTransition({
        producedQty: scannedMatch.produced_qty,
        previousReceivedQty: scannedMatch.received_qty,
        receiveNowQty: qtyNum,
      });

      const updatedPallets = allPallets.map((p) =>
        p.id === scannedMatch.id
          ? {
              ...p,
              received_qty: transition.newReceivedQty,
              variation_qty: transition.variationQty,
              receipt_status: transition.receiptStatus,
              target_bin: targetBin,
              received_by: user,
              received_at: new Date().toISOString(),
            }
          : p
      );
      setAllPallets(updatedPallets);
      saveEnterprisePallets(updatedPallets);

      if (transition.isMismatch) {
        mismatchNote = ` [MISMATCH FLAGGED: Produced ${scannedMatch.produced_qty} vs Received ${transition.newReceivedQty} (${transition.variationQty > 0 ? `+${transition.variationQty}` : transition.variationQty} ${unit})]`;
      }
    }

    await insertFgReceipt({
      'Production Date': new Date().toISOString().slice(0, 10),
      Usermail: 'sayooj.k@hotpackglobal.com',
      USER: user as any,
      'Job Number': jobNo,
      'Product Code': productCode,
      Brand: brandName,
      Description: productDesc,
      Unit: unit,
      Qty: qtyNum,
      'Barcode No': barcodeNo.trim() || `GFG-BC-${Date.now().toString().slice(-5)}`,
      Remarks: `${remarks ? remarks + ' • ' : ''}Bin: ${targetBin}${mismatchNote}`,
      'Pallet No#': palletNo,
      'CTN No': ctnNo,
      ...extraValues,
    } as any);

    await insertStockReceipt({
      Lookup_Type: 'FG RETURN',
      PO_NO: `JOB-${jobNo}`,
      Batch_No: palletNo,
      Scanned_Barcode: barcodeNo.trim(),
      PRODUCT_CODE: productCode,
      Brand: brandName,
      Description: productDesc,
      UNIT: unit,
      RACK: targetBin,
      QTY: qtyNum,
      SUPPLIER: `PROD-${user}`,
      FILE_Attachment: '',
    });

    setSuccessMsg(
      `Received CLOSED_FULL Pallet ${palletNo} (${qtyNum} ${unit} of ${productCode}) into Rack/Bin ${targetBin}.${mismatchNote}`
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-84px)] overflow-hidden">
      <div className="lg:col-span-5 h-full min-h-0 flex flex-col">
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col h-full min-h-0">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <PackageCheck className="w-4 h-4 text-emerald-600" />
                Warehouse FG Receipt (CLOSED_FULL Intake)
              </h2>
              <p className="text-[10px] text-slate-500 mt-0.5">
                Strict Rule: Only CLOSED_FULL pallets are eligible for warehouse intake
              </p>
            </div>
            <ErpModuleHeaderConfigButton
              tableName="JOB_RECEIPT"
              viewId="VIEW-FG-RECEIPT"
            />
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-3.5 flex-1 min-h-0 overflow-y-auto">
            {/* Strict CLOSED_FULL Pallet Selector */}
            <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold uppercase tracking-wider text-emerald-950 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Select CLOSED_FULL Pallet Queue ({receivablePallets.length})
                </label>
                {openPartialExcludedCount > 0 && (
                  <span
                    data-testid="excluded-open-partial-badge"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold"
                  >
                    <Lock className="w-2.5 h-2.5" />
                    {openPartialExcludedCount} OPEN_PARTIAL Hidden
                  </span>
                )}
              </div>
              <select
                aria-label="Select CLOSED_FULL Pallet"
                value={selectedPalletId}
                onChange={(e) => {
                  const found = receivablePallets.find((p) => p.id === e.target.value);
                  if (found) handleSelectClosedPallet(found);
                  else setSelectedPalletId(e.target.value);
                }}
                className="w-full px-3 py-2 text-xs bg-white border border-emerald-300 rounded-lg font-mono font-bold text-slate-900"
              >
                <option value="">-- Choose CLOSED_FULL Pallet from Production --</option>
                {receivablePallets.map((p) => {
                  const rem = Math.max(0, p.produced_qty - p.received_qty);
                  return (
                    <option key={p.id} value={p.id}>
                      {p.pallet_no} • Job #{p.job_number} • {p.product_code} • Rem: {rem}/{p.produced_qty} {p.unit} [{p.pallet_status}]
                    </option>
                  );
                })}
              </select>
              {selectedPallet && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-emerald-900 bg-white/80 px-2.5 py-1.5 rounded-lg border border-emerald-200/80">
                  <span>
                    Status: <strong className="font-mono">{selectedPallet.pallet_status}</strong>
                  </span>
                  <span>
                    Produced: <strong className="font-mono">{selectedPallet.produced_qty} {selectedPallet.unit}</strong>
                  </span>
                  <span>
                    Received: <strong className="font-mono">{selectedPallet.received_qty} {selectedPallet.unit}</strong>
                  </span>
                  <span>
                    Operator: <strong>{selectedPallet.operator_name}</strong>
                  </span>
                </div>
              )}
            </div>

            <div
              data-erp-table="JOB_RECEIPT"
              data-erp-column="USER"
              data-erp-view="VIEW-FG-RECEIPT"
              className={designFieldClass}
            >
              <ErpFieldLabel
                tableName="JOB_RECEIPT"
                columnName="USER"
                fallbackLabel="Warehouse Receiver"
                viewId="VIEW-FG-RECEIPT"
              />
              <div className="grid grid-cols-3 gap-2">
                {userOptions.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUser(u)}
                    className={`py-2 px-2 rounded-lg text-xs font-bold border cursor-pointer ${
                      user === u
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div
                data-erp-table="JOB_RECEIPT"
                data-erp-column="Job Number"
                data-erp-view="VIEW-FG-RECEIPT"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="JOB_RECEIPT"
                  columnName="Job Number"
                  fallbackLabel="Job Number"
                  required
                  viewId="VIEW-FG-RECEIPT"
                />
                <select
                  value={jobNo}
                  onChange={(e) => setJobNo(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                >
                  {jobFalReport.map((j) => (
                    <option key={j.doc_no} value={j.doc_no}>
                      #{j.doc_no} — {j.part_no}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Target Rack / Bin *
                </label>
                <select
                  aria-label="Target Rack or Bin"
                  value={targetBin}
                  onChange={(e) => setTargetBin(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-slate-900"
                >
                  {binOptions.map((b) => {
                    const info = classifyWarehouseBin(b);
                    return (
                      <option key={b} value={b}>
                        {b} ({info.isMainWarehouseG1 ? 'G1 Main Rack' : 'Bin Area'})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {(selectedPallet || selectedJob) && (
              <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs">
                <div data-erp-table="JOB_RECEIPT" data-erp-column="Product Code">
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {getColLabel('Product Code', 'Product Code')}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {selectedPallet?.product_code || selectedJob?.part_no}
                  </span>
                </div>
                <div data-erp-table="JOB_RECEIPT" data-erp-column="Brand">
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {getColLabel('Brand', 'Brand')}
                  </span>
                  <span className="font-semibold text-slate-800">
                    {selectedPallet?.brand || selectedJob?.suppl || 'HOTPACK'}
                  </span>
                </div>
                <div data-erp-table="JOB_RECEIPT" data-erp-column="Unit">
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {getColLabel('Unit', 'Unit')}
                  </span>
                  <span className="font-mono text-slate-700">
                    {selectedPallet?.unit || selectedJob?.unit || 'CTN'}
                  </span>
                </div>
                <div
                  className="col-span-3 pt-1 border-t border-slate-200/60"
                  data-erp-table="JOB_RECEIPT"
                  data-erp-column="Description"
                >
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {getColLabel('Description', 'Description')}
                  </span>
                  <span className="text-slate-700">
                    {selectedPallet?.product_description || selectedJob?.des}
                  </span>
                </div>
              </div>
            )}

            <div
              data-erp-table="JOB_RECEIPT"
              data-erp-column="Barcode No"
              data-erp-view="VIEW-FG-RECEIPT"
              className={designFieldClass}
            >
              <ScannerInput
                label={getColLabel('Barcode No', 'Scan Pallet Barcode / QR')}
                value={barcodeNo}
                onChange={handleScanPalletBarcode}
                onScan={handleScanPalletBarcode}
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div
                data-erp-table="JOB_RECEIPT"
                data-erp-column="Qty"
                data-erp-view="VIEW-FG-RECEIPT"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="JOB_RECEIPT"
                  columnName="Qty"
                  fallbackLabel="Receive Qty"
                  suffix={selectedPallet?.unit || selectedJob?.unit || 'CTN'}
                  required
                  viewId="VIEW-FG-RECEIPT"
                />
                <input
                  type="number"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>
              <div
                data-erp-table="JOB_RECEIPT"
                data-erp-column="Pallet No#"
                data-erp-view="VIEW-FG-RECEIPT"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="JOB_RECEIPT"
                  columnName="Pallet No#"
                  fallbackLabel="Pallet"
                  viewId="VIEW-FG-RECEIPT"
                />
                <input
                  type="text"
                  value={palletNo}
                  onChange={(e) => setPalletNo(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div
                data-erp-table="JOB_RECEIPT"
                data-erp-column="CTN No"
                data-erp-view="VIEW-FG-RECEIPT"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="JOB_RECEIPT"
                  columnName="CTN No"
                  fallbackLabel="CTN Range"
                  viewId="VIEW-FG-RECEIPT"
                />
                <input
                  type="text"
                  value={ctnNo}
                  onChange={(e) => setCtnNo(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Audit / Variance Remarks
              </label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional receiving note or discrepancy explanation..."
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>

            <ErpExtraColumnsFormSection
              tableName="JOB_RECEIPT"
              knownColumns={KNOWN_JOB_RECEIPT_COLS}
              values={extraValues}
              onChange={(col, val) =>
                setExtraValues((prev) => ({ ...prev, [col]: val }))
              }
              recordContext={{
                USER: user,
                'Job Number': jobNo,
                'Product Code': selectedPallet?.product_code || selectedJob?.part_no,
                Description: selectedPallet?.product_description || selectedJob?.des,
                Unit: selectedPallet?.unit || selectedJob?.unit || 'CTN',
                Qty: Number(qty) || 0,
              }}
              viewId="VIEW-FG-RECEIPT"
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
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-sm rounded-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              <PackageCheck className="w-4 h-4" />
              Confirm CLOSED_FULL FG Receipt
            </button>
          </form>
        </div>
      </div>

      <div className="lg:col-span-7 h-full min-h-0 flex flex-col gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-2 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRightTab('QUEUE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                rightTab === 'QUEUE'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              CLOSED_FULL Intake Queue ({receivablePallets.length})
            </button>
            <button
              type="button"
              onClick={() => setRightTab('LEDGER')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                rightTab === 'LEDGER'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Warehouse className="w-3.5 h-3.5" />
              FG Receipt Ledger ({jobReceipts.length})
            </button>
          </div>
          <span className="text-[11px] font-semibold text-slate-500 pr-2">
            OPEN_PARTIAL Pallets Blocked from Intake: {openPartialExcludedCount}
          </span>
        </div>

        <div className="flex-1 min-h-0 flex flex-col">
          {rightTab === 'QUEUE' ? (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Receivable CLOSED_FULL Pallets (Pending / Partial)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Click any CLOSED_FULL pallet below to load it into the scanner form
                  </p>
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider font-bold text-slate-500 sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3">Pallet No</th>
                      <th className="py-2.5 px-3">Job & SKU</th>
                      <th className="py-2.5 px-3">Pallet Status</th>
                      <th className="py-2.5 px-3 text-right">Produced</th>
                      <th className="py-2.5 px-3 text-right">Received</th>
                      <th className="py-2.5 px-3 text-right">Remaining</th>
                      <th className="py-2.5 px-3">Receipt Status</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {receivablePallets.map((p) => {
                      const rem = Math.max(0, p.produced_qty - p.received_qty);
                      return (
                        <tr
                          key={p.id}
                          onClick={() => handleSelectClosedPallet(p)}
                          className={`hover:bg-emerald-50/40 cursor-pointer ${
                            selectedPalletId === p.id ? 'bg-emerald-50/70' : ''
                          }`}
                        >
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                            {p.pallet_no}
                            <div className="text-[10px] font-normal text-slate-400">
                              {p.barcode}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-mono font-bold text-slate-800">
                              #{p.job_number} • {p.product_code}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate max-w-[180px]">
                              {p.department} • {p.operator_name}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                              {p.pallet_status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                            {p.produced_qty} {p.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-emerald-700 font-semibold">
                            {p.received_qty} {p.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-700">
                            {rem} {p.unit}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${
                                p.receipt_status === 'PARTIAL'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {p.receipt_status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                handleSelectClosedPallet(p);
                              }}
                              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Load
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {receivablePallets.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-xs text-slate-400">
                          All CLOSED_FULL pallets have been received.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <SyncedTable
              tableName="JOB_RECEIPT"
              dashboardId="fg_receipt"
              title="FG Receipts"
              side="WMS"
              rows={jobReceipts as unknown as Array<Record<string, unknown>>}
              rowKey={(r) => String(r.ID)}
              onDeleteRow={(id) => deleteRecord('JOB_RECEIPT', id)}
            />
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * 2. Production Summary & Visual Report Analyzer
 */
export const ProductionSummaryModule: React.FC = () => {
  const { productionEntries, deleteRecord } = useErpData();
  const { getColOptions } = useTableMetadata(
    'production_entry',
    'VIEW-PRODUCTION-SUMMARY'
  );
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [groupByField, setGroupByField] = useState<
    'Department' | 'Machine' | 'SHIFT' | 'Status' | 'RM Supplier'
  >('Department');
  const [unitFamilyFilter, setUnitFamilyFilter] = useState<'PCS_NOS' | 'CTN' | 'KG'>('PCS_NOS');
  const [viewLayout, setViewLayout] = useState<'SPLIT' | 'CHARTS' | 'TABLE'>('SPLIT');

  const deptFilterOptions = useMemo(() => {
    const dynamicDepts = getColOptions('Department', [
      'PAPER BAG',
      'ALUMINIUM & CLING FILM',
      'STRAW',
      'INJECTION',
    ]);
    return ['ALL', ...dynamicDepts];
  }, [getColOptions]);

  const filtered = useMemo(
    () =>
      productionEntries.filter((p) =>
        deptFilter === 'ALL' ? true : p.Department === deptFilter
      ),
    [productionEntries, deptFilter]
  );

  // Unit-safe aggregation helper
  const normalizeUnitKey = (u?: string | null): 'PCS_NOS' | 'CTN' | 'KG' => {
    const clean = String(u || 'PCS').trim().toUpperCase();
    if (clean === 'CTN' || clean === 'CARTON') return 'CTN';
    if (clean === 'KG' || clean === 'KGS') return 'KG';
    return 'PCS_NOS';
  };

  // Unit-safe KPI totals across filtered rows
  const unitTotals = useMemo(() => {
    const map = { PCS_NOS: 0, CTN: 0, KG: 0, usedKg: 0, jobs: new Set<string>() };
    filtered.forEach((r) => {
      const q = Number(r.Qty) || 0;
      const used = Number(r['Used Qty']) || 0;
      const fam = normalizeUnitKey(r.Unit);
      map[fam] += q;
      map.usedKg += used;
      if (r['Job Number']) map.jobs.add(String(r['Job Number']));
    });
    return {
      pcsNos: map.PCS_NOS,
      ctn: map.CTN,
      kg: map.KG,
      usedRm: map.usedKg,
      jobCount: map.jobs.size,
    };
  }, [filtered]);

  // Pivot / Group-By Analyzer data for active Unit Family
  const pivotBars = useMemo(() => {
    const groups = new Map<
      string,
      { label: string; outputQty: number; usedRmQty: number; jobsCount: number }
    >();
    filtered.forEach((r) => {
      const fam = normalizeUnitKey(r.Unit);
      if (fam !== unitFamilyFilter) return;
      const key = String((r as any)[groupByField] || 'UNSPECIFIED').trim() || 'UNSPECIFIED';
      const cur = groups.get(key) || { label: key, outputQty: 0, usedRmQty: 0, jobsCount: 0 };
      cur.outputQty += Number(r.Qty) || 0;
      cur.usedRmQty += Number(r['Used Qty']) || 0;
      cur.jobsCount += 1;
      groups.set(key, cur);
    });
    const arr = Array.from(groups.values()).sort((a, b) => b.outputQty - a.outputQty);
    const maxVal = Math.max(1, ...arr.map((i) => i.outputQty), ...arr.map((i) => i.usedRmQty));
    const totalVal = arr.reduce((s, i) => s + i.outputQty, 0);
    return { items: arr, maxVal, totalVal };
  }, [filtered, groupByField, unitFamilyFilter]);

  const unitLabel =
    unitFamilyFilter === 'PCS_NOS' ? 'PCS / NOS' : unitFamilyFilter === 'CTN' ? 'CTN' : 'KG';

  const chartColors = ['#2563eb', '#10b981', '#f59e0b', '#6366f1', '#ec4899', '#06b6d4'];

  return (
    <div
      data-testid="production-summary-analyzer"
      className="flex flex-col h-[calc(100vh-84px)] overflow-y-auto gap-4 pr-1"
    >
      {/* Top Filter & Analyzer Mode Bar */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
            Production Summary & Visual Analyzer
          </h2>
          <div className="flex gap-1 flex-wrap">
            {deptFilterOptions.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDeptFilter(d)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                  deptFilter === d
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs">
            {(
              [
                { id: 'PCS_NOS', label: `PCS/NOS (${unitTotals.pcsNos.toLocaleString()})` },
                { id: 'CTN', label: `CTN (${unitTotals.ctn.toLocaleString()})` },
                { id: 'KG', label: `KG (${unitTotals.kg.toLocaleString()})` },
              ] as const
            ).map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => setUnitFamilyFilter(u.id)}
                className={`px-2.5 py-1 rounded-md font-mono font-semibold text-[11px] cursor-pointer ${
                  unitFamilyFilter === u.id
                    ? 'bg-white text-blue-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {u.label}
              </button>
            ))}
          </div>

          <select
            value={groupByField}
            onChange={(e) => setGroupByField(e.target.value as any)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
          >
            <option value="Department">Analyze By: Department</option>
            <option value="Machine">Analyze By: Machine</option>
            <option value="SHIFT">Analyze By: Shift (DAY/NIGHT)</option>
            <option value="Status">Analyze By: Job Status</option>
            <option value="RM Supplier">Analyze By: Brand / Supplier</option>
          </select>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {(
              [
                { id: 'SPLIT', label: 'Charts + Table' },
                { id: 'CHARTS', label: 'Charts Only' },
                { id: 'TABLE', label: 'Table Only' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewLayout(m.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  viewLayout === m.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Unit-Safe KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 shrink-0">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Output (PCS / NOS)
          </div>
          <div className="text-lg font-mono font-extrabold text-slate-900 mt-1">
            {unitTotals.pcsNos.toLocaleString()} <span className="text-xs font-normal text-slate-500">PCS/NOS</span>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Output (Cartons)
          </div>
          <div className="text-lg font-mono font-extrabold text-blue-700 mt-1">
            {unitTotals.ctn.toLocaleString()} <span className="text-xs font-normal text-slate-500">CTN</span>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Output (Weight)
          </div>
          <div className="text-lg font-mono font-extrabold text-emerald-700 mt-1">
            {unitTotals.kg.toLocaleString()} <span className="text-xs font-normal text-slate-500">KG</span>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            RM Used / Consumed
          </div>
          <div className="text-lg font-mono font-extrabold text-amber-700 mt-1">
            {unitTotals.usedRm.toLocaleString()}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Active Jobs Logged
          </div>
          <div className="text-lg font-mono font-extrabold text-slate-900 mt-1">
            {unitTotals.jobCount} <span className="text-xs font-normal text-slate-500">({filtered.length} entries)</span>
          </div>
        </div>
      </div>

      {/* Visual Charts & Pivot Analyzer Section */}
      {viewLayout !== 'TABLE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 shrink-0">
          {/* Left 7 Cols: Interactive SVG Grouped Bar Chart (Output vs RM Used) */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Production Output vs. RM Used by {groupByField} ({unitLabel})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Strictly filtered to {unitLabel} unit family — click unit tabs above to inspect other units
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-medium">
                <span className="flex items-center gap-1.5 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
                  Produced ({unitLabel})
                </span>
                <span className="flex items-center gap-1.5 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                  RM Used
                </span>
              </div>
            </div>

            {pivotBars.items.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                No production entries in unit family {unitLabel} for current filter. Switch unit tab (PCS/NOS, CTN, KG) above.
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                {pivotBars.items.map((item, idx) => {
                  const outPct = Math.max(4, Math.round((item.outputQty / pivotBars.maxVal) * 100));
                  const rmPct = Math.max(4, Math.round((item.usedRmQty / pivotBars.maxVal) * 100));
                  return (
                    <div key={item.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800 flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full inline-block"
                            style={{ backgroundColor: chartColors[idx % chartColors.length] }}
                          />
                          {item.label}
                          <span className="text-[10px] font-mono text-slate-400">
                            ({item.jobsCount} runs)
                          </span>
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-900">
                          Out: {item.outputQty.toLocaleString()} {unitLabel} • RM: {item.usedRmQty.toLocaleString()}
                        </span>
                      </div>
                      <div className="space-y-1 bg-slate-50 p-1.5 rounded-lg border border-slate-100">
                        <div className="flex items-center gap-2">
                          <div
                            className="h-3 rounded bg-blue-600 transition-all"
                            style={{ width: `${outPct}%` }}
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <div
                            className="h-2.5 rounded bg-amber-500 transition-all"
                            style={{ width: `${rmPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right 5 Cols: SVG Share Distribution & Pivot Summary Table */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between space-y-3">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                {groupByField} Share Breakdown ({unitLabel})
              </h3>
              <p className="text-[11px] text-slate-500">
                Proportional contribution to total {unitLabel} output
              </p>
            </div>

            {/* Horizontal Stacked Distribution Bar */}
            <div className="h-6 w-full rounded-lg overflow-hidden bg-slate-100 flex border border-slate-200">
              {pivotBars.items.map((item, idx) => {
                const share =
                  pivotBars.totalVal > 0
                    ? Math.max(3, Math.round((item.outputQty / pivotBars.totalVal) * 100))
                    : 0;
                return (
                  <div
                    key={item.label}
                    style={{
                      width: `${share}%`,
                      backgroundColor: chartColors[idx % chartColors.length],
                    }}
                    title={`${item.label}: ${item.outputQty.toLocaleString()} ${unitLabel} (${share}%)`}
                    className="h-full transition-all"
                  />
                );
              })}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[10px] uppercase text-slate-400">
                    <th className="py-1.5">{groupByField}</th>
                    <th className="py-1.5 text-right">Runs</th>
                    <th className="py-1.5 text-right">Output ({unitLabel})</th>
                    <th className="py-1.5 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pivotBars.items.map((item, idx) => {
                    const share =
                      pivotBars.totalVal > 0
                        ? ((item.outputQty / pivotBars.totalVal) * 100).toFixed(1)
                        : '0.0';
                    return (
                      <tr key={item.label}>
                        <td className="py-1.5 font-semibold text-slate-800 flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full inline-block"
                            style={{ backgroundColor: chartColors[idx % chartColors.length] }}
                          />
                          {item.label}
                        </td>
                        <td className="py-1.5 text-right font-mono text-slate-600">
                          {item.jobsCount}
                        </td>
                        <td className="py-1.5 text-right font-mono font-bold text-slate-900">
                          {item.outputQty.toLocaleString()}
                        </td>
                        <td className="py-1.5 text-right font-mono text-blue-700 font-semibold">
                          {share}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Synchronized Production Output Data Table */}
      {viewLayout !== 'CHARTS' && (
        <div className="flex-1 min-h-[320px] flex flex-col">
          <SyncedTable
            tableName="production_entry"
            dashboardId="production_summary"
            title="Production Output Records"
            side="PRODUCTION"
            rows={filtered as unknown as Array<Record<string, unknown>>}
            rowKey={(r) => String(r.ID)}
            onDeleteRow={(id) => deleteRecord('production_entry', id)}
          />
        </div>
      )}
    </div>
  );
};

/**
 * 3. Mismatch Report, Visual Variance Analyzer & Shop-Floor Chat
 */
export const MismatchReportModule: React.FC = () => {
  const { productionEntries, jobReceipts, chatMessages, insertChatMessage } =
    useErpData();
  const [selectedJobNo, setSelectedJobNo] = useState<string>('2604101');
  const [msgInput, setMsgInput] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'MISMATCH_ONLY' | 'MATCHED'>('ALL');

  const variances = useMemo(() => {
    const jobSet = new Set<number>();
    productionEntries.forEach((p) => {
      if (p['Job Number']) jobSet.add(Number(p['Job Number']));
    });
    jobReceipts.forEach((r) => {
      if (r['Job Number']) jobSet.add(Number(r['Job Number']));
    });

    return Array.from(jobSet).map((jn) => {
      const prodRows = productionEntries.filter(
        (p) => Number(p['Job Number']) === jn
      );
      const recRows = jobReceipts.filter((r) => Number(r['Job Number']) === jn);
      const prodQty = prodRows.reduce((s, r) => s + (Number(r.Qty) || 0), 0);
      const recQty = recRows.reduce((s, r) => s + (Number(r.Qty) || 0), 0);
      const sample = prodRows[0] || recRows[0];
      const diff = prodQty - recQty;
      return {
        ID: `VAR-${jn}`,
        'Job Number': jn,
        'Product Code': sample?.['Product Code'] || '—',
        Brand: (sample as Record<string, unknown>)?.['RM Supplier'] || 'HOTPACK',
        Description: sample?.Description || '—',
        Unit: sample?.Unit || 'CTN',
        Qty: diff,
        prodQty,
        recQty,
        status: Math.abs(diff) < 0.01 ? 'MATCHED' : diff > 0 ? 'PENDING_RECEIPT' : 'OVER_RECEIVED',
      };
    });
  }, [productionEntries, jobReceipts]);

  const filteredVariances = useMemo(() => {
    return variances.filter((v) => {
      if (statusFilter === 'MISMATCH_ONLY') return Math.abs(v.Qty) >= 0.01;
      if (statusFilter === 'MATCHED') return Math.abs(v.Qty) < 0.01;
      return true;
    });
  }, [variances, statusFilter]);

  const maxJobQty = useMemo(
    () => Math.max(1, ...variances.map((v) => Math.max(v.prodQty, v.recQty))),
    [variances]
  );

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgInput.trim()) return;
    await insertChatMessage(selectedJobNo, msgInput.trim());
    setMsgInput('');
  };

  return (
    <div
      data-testid="mismatch-report-analyzer"
      className="flex flex-col h-[calc(100vh-84px)] overflow-y-auto gap-4 pr-1"
    >
      {/* Top Visual Variance Chart & KPI Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Production vs. FG Receipt Variance Analyzer
            </h2>
            <p className="text-[11px] text-slate-500">
              Visual comparison of Shop-Floor Production Output against FG Warehouse Receipts per Job #
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: `All Jobs (${variances.length})` },
                {
                  id: 'MISMATCH_ONLY',
                  label: `Mismatches (${variances.filter((v) => Math.abs(v.Qty) >= 0.01).length})`,
                },
                {
                  id: 'MATCHED',
                  label: `Matched (${variances.filter((v) => Math.abs(v.Qty) < 0.01).length})`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Visual Bar Comparison Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-48 overflow-y-auto pr-1">
          {filteredVariances.slice(0, 9).map((v) => {
            const prodPct = Math.max(4, Math.round((v.prodQty / maxJobQty) * 100));
            const recPct = Math.max(4, Math.round((v.recQty / maxJobQty) * 100));
            const isMismatch = Math.abs(v.Qty) >= 0.01;
            return (
              <div
                key={v.ID}
                onClick={() => setSelectedJobNo(String(v['Job Number']))}
                className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                  isMismatch
                    ? 'bg-amber-50/40 border-amber-200 hover:bg-amber-50'
                    : 'bg-emerald-50/30 border-emerald-200 hover:bg-emerald-50'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-mono font-bold text-slate-900">
                    Job #{v['Job Number']} • {v['Product Code']}
                  </span>
                  <span
                    className={`font-mono font-bold text-[11px] ${
                      isMismatch ? 'text-amber-800' : 'text-emerald-700'
                    }`}
                  >
                    Var: {v.Qty > 0 ? `+${v.Qty.toLocaleString()}` : v.Qty.toLocaleString()} {v.Unit}
                  </span>
                </div>
                <div className="space-y-1 text-[10px]">
                  <div className="flex items-center gap-2">
                    <span className="w-14 text-slate-500">Produced:</span>
                    <div className="flex-1 bg-slate-100 h-2 rounded overflow-hidden">
                      <div className="bg-blue-600 h-full" style={{ width: `${prodPct}%` }} />
                    </div>
                    <span className="font-mono font-semibold w-14 text-right">
                      {v.prodQty.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-14 text-slate-500">Received:</span>
                    <div className="flex-1 bg-slate-100 h-2 rounded overflow-hidden">
                      <div className="bg-emerald-500 h-full" style={{ width: `${recPct}%` }} />
                    </div>
                    <span className="font-mono font-semibold w-14 text-right">
                      {v.recQty.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 min-h-[340px]">
        <div className="lg:col-span-7 h-full min-h-0 flex flex-col">
          <SyncedTable
            tableName="Mismatch_Report"
            dashboardId="mismatch_report"
            title="Mismatch Report"
            side="PRODUCTION"
            rows={filteredVariances as unknown as Array<Record<string, unknown>>}
            rowKey={(r) => String(r.ID)}
          />
        </div>

        <div className="lg:col-span-5 h-full min-h-0 flex flex-col">
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs flex flex-col h-full min-h-0 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                <AlertOctagon className="w-4 h-4 text-amber-600" />
                Job Notes (#{selectedJobNo})
              </h3>
              <select
                value={selectedJobNo}
                onChange={(e) => setSelectedJobNo(e.target.value)}
                className="px-2 py-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded"
              >
                {variances.map((v) => (
                  <option key={v['Job Number']} value={String(v['Job Number'])}>
                    #{v['Job Number']}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 min-h-0 p-4 overflow-y-auto space-y-2.5 bg-slate-50/50">
              {chatMessages.map((m) => (
                <div
                  key={m.Message_ID}
                  className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-2xs"
                >
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-bold text-slate-900">{m.User_Name}</span>
                    <span className="font-mono text-slate-400">#{m.Job_No}</span>
                  </div>
                  <p className="text-xs text-slate-700">{m.Message}</p>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleSendChat}
              className="p-3 border-t border-slate-200 bg-white flex gap-2 shrink-0"
            >
              <input
                type="text"
                value={msgInput}
                onChange={(e) => setMsgInput(e.target.value)}
                placeholder={`Note for Job #${selectedJobNo}...`}
                className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

const KNOWN_QC_COLS = [
  'UID',
  'Timestamp',
  'Usermail',
  'DEPARTMENT',
  'JOB ID',
  'PRODUCT CODE',
  'PRODUCT DESCRIPTION',
  'RM',
  'PRODUCT SIZE',
  'PAPER SHADE',
  'PAPER SUPPLIER',
  'BATCH NO',
  'BAG TYPE',
  'NET WEIGHT/PCS (gm)',
  'GROSS WEIGHT (kg)',
  'PACKING',
  'MACHINE',
  'OPERATOR',
  'VERIFIED BY',
  'REMARKS/COMPLAINT',
  'REPORT A COMPLAINT',
  'Brand',
  'Unit',
];

/**
 * 4. QC Spec Entry Module (QC_DATA)
 */
export const QcSpecEntryModule: React.FC = () => {
  const { jobFalReport, qcData, insertQcData, deleteRecord, getPermissionsForSide } =
    useErpData();
  const perms = getPermissionsForSide('QC');
  const { getColOptions, designFieldClass } = useTableMetadata(
    'QC_DATA',
    'VIEW-QC-SPEC'
  );

  const [department, setDepartment] = useState<string>('PAPER BAG');
  const [jobId, setJobId] = useState<number>(2604101);
  const [batchNo, setBatchNo] = useState<string>('SAPPI-R-4399');
  const [gsm, setGsm] = useState<string>('100');
  const [netWeight, setNetWeight] = useState<string>('35.2');
  const [grossWeight, setGrossWeight] = useState<string>('9.4');
  const [verifiedBy, setVerifiedBy] = useState<string>('CHANDRU V');
  const [remarks, setRemarks] = useState<string>('Glue seam pull test passed');
  const [complaint, setComplaint] = useState<boolean>(false);
  const [extraValues, setExtraValues] = useState<Record<string, any>>({});
  const [savedToast, setSavedToast] = useState<boolean>(false);

  const deptOptions = useMemo(
    () =>
      getColOptions('DEPARTMENT', [
        'PAPER BAG',
        'ALUMINIUM & CLING FILM',
        'STRAW',
        'INJECTION',
      ]),
    [getColOptions]
  );

  const selectedJob = useMemo(
    () => jobFalReport.find((j) => Number(j.doc_no) === Number(jobId)),
    [jobFalReport, jobId]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!perms.canEdit) return;
    await insertQcData({
      DEPARTMENT: department,
      'JOB ID': jobId,
      'PRODUCT CODE': selectedJob?.part_no || '',
      'PRODUCT DESCRIPTION': selectedJob?.des || '',
      RM: 'RMAC100X394',
      'PRODUCT SIZE': '18x11x35 CM',
      'PAPER SHADE': 'BROWN',
      'PAPER SUPPLIER': selectedJob?.suppl || 'HOTPACK',
      'BATCH NO': batchNo,
      'BAG TYPE': 'SQUARE BOTTOM',
      'NET WEIGHT/PCS (gm)': netWeight,
      'GROSS WEIGHT (kg)': grossWeight,
      PACKING: '250',
      MACHINE: 'MC-PB-01',
      OPERATOR: 'EMP-101',
      'VERIFIED BY': verifiedBy,
      'REMARKS/COMPLAINT': remarks,
      'REPORT A COMPLAINT': complaint,
      ...extraValues,
    } as any);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-84px)] overflow-hidden">
      <div className="lg:col-span-5 h-full min-h-0 flex flex-col">
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col h-full min-h-0">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              QC Spec Entry
            </h2>
            <ErpModuleHeaderConfigButton
              tableName="QC_DATA"
              viewId="VIEW-QC-SPEC"
            />
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-3.5 flex-1 min-h-0 overflow-y-auto">
            <div className="grid grid-cols-2 gap-3">
              <div
                data-erp-table="QC_DATA"
                data-erp-column="DEPARTMENT"
                data-erp-view="VIEW-QC-SPEC"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="QC_DATA"
                  columnName="DEPARTMENT"
                  fallbackLabel="Department"
                  viewId="VIEW-QC-SPEC"
                />
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                >
                  {deptOptions.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div
                data-erp-table="QC_DATA"
                data-erp-column="JOB ID"
                data-erp-view="VIEW-QC-SPEC"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="QC_DATA"
                  columnName="JOB ID"
                  fallbackLabel="Job ID"
                  viewId="VIEW-QC-SPEC"
                />
                <select
                  value={jobId}
                  onChange={(e) => setJobId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                >
                  {jobFalReport.map((j) => (
                    <option key={j.doc_no} value={j.doc_no}>
                      #{j.doc_no} — {j.part_no}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div
                data-erp-table="QC_DATA"
                data-erp-column="RM"
                data-erp-view="VIEW-QC-SPEC"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="QC_DATA"
                  columnName="RM"
                  fallbackLabel="GSM"
                  viewId="VIEW-QC-SPEC"
                />
                <input
                  type="text"
                  value={gsm}
                  onChange={(e) => setGsm(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div
                data-erp-table="QC_DATA"
                data-erp-column="NET WEIGHT/PCS (gm)"
                data-erp-view="VIEW-QC-SPEC"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="QC_DATA"
                  columnName="NET WEIGHT/PCS (gm)"
                  fallbackLabel="Net Wt (gm)"
                  viewId="VIEW-QC-SPEC"
                />
                <input
                  type="text"
                  value={netWeight}
                  onChange={(e) => setNetWeight(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div
                data-erp-table="QC_DATA"
                data-erp-column="GROSS WEIGHT (kg)"
                data-erp-view="VIEW-QC-SPEC"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="QC_DATA"
                  columnName="GROSS WEIGHT (kg)"
                  fallbackLabel="Gross (kg)"
                  viewId="VIEW-QC-SPEC"
                />
                <input
                  type="text"
                  value={grossWeight}
                  onChange={(e) => setGrossWeight(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div
                data-erp-table="QC_DATA"
                data-erp-column="VERIFIED BY"
                data-erp-view="VIEW-QC-SPEC"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="QC_DATA"
                  columnName="VERIFIED BY"
                  fallbackLabel="Verified By"
                  viewId="VIEW-QC-SPEC"
                />
                <input
                  type="text"
                  value={verifiedBy}
                  onChange={(e) => setVerifiedBy(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div
                data-erp-table="QC_DATA"
                data-erp-column="REMARKS/COMPLAINT"
                data-erp-view="VIEW-QC-SPEC"
                className={designFieldClass}
              >
                <ErpFieldLabel
                  tableName="QC_DATA"
                  columnName="REMARKS/COMPLAINT"
                  fallbackLabel="Remarks"
                  viewId="VIEW-QC-SPEC"
                />
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <ErpExtraColumnsFormSection
              tableName="QC_DATA"
              knownColumns={KNOWN_QC_COLS}
              values={extraValues}
              onChange={(col, val) =>
                setExtraValues((prev) => ({ ...prev, [col]: val }))
              }
              recordContext={{
                DEPARTMENT: department,
                'JOB ID': jobId,
                'PRODUCT CODE': selectedJob?.part_no,
                'PRODUCT DESCRIPTION': selectedJob?.des,
              }}
              viewId="VIEW-QC-SPEC"
            />

            {savedToast && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                QC Spec saved.
              </div>
            )}

            <button
              type="submit"
              disabled={!perms.canEdit}
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-sm rounded-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4" />
              Save QC Spec
            </button>
          </form>
        </div>
      </div>

      <div className="lg:col-span-7 h-full min-h-0 flex flex-col">
        <SyncedTable
          tableName="QC_DATA"
          dashboardId="qc_spec"
          title="QC Spec Records"
          side="QC"
          rows={qcData as unknown as Array<Record<string, unknown>>}
          rowKey={(r) => String(r.UID)}
          onDeleteRow={(id) => deleteRecord('QC_DATA', id)}
        />
      </div>
    </div>
  );
};

export const FgReceiptView = FgReceiptModule;
export const ProductionSummaryView = ProductionSummaryModule;
export const MismatchReportView = MismatchReportModule;
export const QcSpecEntryView = QcSpecEntryModule;

