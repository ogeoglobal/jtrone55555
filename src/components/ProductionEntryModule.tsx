import React, { useMemo, useState, useEffect } from 'react';
import {
  Factory,
  Plus,
  Trash2,
  CheckCircle2,
  Sliders,
  MoreVertical,
  Layers,
  PackageCheck,
  Clock,
  AlertTriangle,
  Wrench,
  FileSpreadsheet,
  MessageSquare,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { useErpData } from '../lib/supabase';
import {
  computeParentProductionSummaries,
  lookupWipByBatchScan,
  validateRmConsumptionRoll,
} from '../lib/triggers';
import { ProductionEntryRow } from '../types/database';
import { ScannerInput } from './ScannerInput';
import { SyncedTable } from './SyncedTable';
import {
  resolveColumnDisplayLabel,
  resolveDropdownOptionsForColumn,
} from '../lib/metadataEngine';
import { useColumnContextMenu } from './GlobalColumnContextMenu';
import { ErpExtraColumnsFormSection } from './ErpMetadataFields';
import {
  executePartialPalletContinuation,
  syncProductionForeignKeys,
  type PalletStatus,
  type ProductionFgPalletRow,
} from '../lib/erpEngine';

const KNOWN_PROD_ENTRY_COLS = [
  'ID',
  'production_id',
  'job_entry_uid',
  'Timestamp',
  'Production Date',
  'Usermail',
  'Status',
  'SHIFT',
  'Department',
  'Machine',
  'Operator',
  'Job Number',
  'Product Code',
  'Description',
  'Unit',
  'Qty',
  'TOTAL_PRODUCED_QTY',
  'Remarks',
  'RM Supplier',
  'RM Code',
  'Used Qty',
  'Used_RM_Batch',
  'Brand',
];

const SHOPFLOOR_SESSION_KEY = 'jtrone6_shopfloor_session_v1';
const ENTERPRISE_STORAGE_KEY = 'jtrone6_lite_enterprise_records_v1';

interface DraftRmRoll {
  consumption_uid: string;
  production_id: string;
  job_entry_uid: string;
  Used_RM_Batch: string;
  Batch_No: string;
  RM_Product_Code: string;
  Brand: string;
  Description: string;
  UNIT: string;
  WIP_BIN: string;
  RM_Available_Qty: number;
  RM_Consumed_Qty: number;
}

interface DowntimeLogItem {
  downtime_id: string;
  production_id: string;
  reason_code: string;
  duration_minutes: number;
  remarks: string;
  timestamp: string;
}

interface ProductionSpecificationRecipe {
  spec_version: string;
  micron_thickness: number;
  width_mm: number;
  core_weight_kg: number;
  boxes_per_pallet: number;
  rolls_per_carton: number;
  target_speed_mpm: number;
  scrap_tolerance_pct: number;
}

function loadEnterprisePallets(): ProductionFgPalletRow[] {
  try {
    const raw = localStorage.getItem(ENTERPRISE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.pallets)) {
        return parsed.pallets.map((p: ProductionFgPalletRow) => ({
          ...p,
          pallet_id: p.pallet_id || p.pallet_uid,
          pallet_status: p.pallet_status || 'CLOSED_FULL',
        }));
      }
    }
  } catch {
    // ignore
  }
  return [
    {
      pallet_uid: 'PLT-180720-01',
      pallet_id: 'PLT-180720-01',
      production_id: '268cb3d0',
      ID: '268cb3d0',
      job_entry_uid: '268cb3d0',
      'Job Number': 180720,
      job_no: 180720,
      Product_ID: 6,
      'Product Code': '02PCBWTH301833MAWJAN',
      product_code: '02PCBWTH301833MAWJAN',
      Brand: 'MAWJAN',
      brand: 'MAWJAN',
      Description: 'SEVEN PB MAWJAN WTH 30X18X33.5CM 250PCS',
      description: 'SEVEN PB MAWJAN WTH 30X18X33.5CM 250PCS',
      Machine: 'STCRDT02',
      machine: 'STCRDT02',
      Department: 'STRAW',
      department: 'STRAW',
      Pallet_No: 'Pallet 1',
      pallet_no: 'Pallet 1',
      Box_From: 1,
      box_no_from: 1,
      Box_To: 2,
      box_no_to: 2,
      Unit: 'PCS',
      unit: 'PCS',
      Base_Unit: 'PCS',
      Secondary_Unit: 'CTN',
      Conversion_Factor: 250,
      produced_qty: 500,
      produced_base_qty: 500,
      received_qty: 500,
      variation_qty: 0,
      pallet_status: 'CLOSED_FULL',
      receipt_status: 'RECEIVED',
      pallet_label: 'Pallet 1 | Boxes 1-2 | Job #180720 | 02PCBWTH301833MAWJAN | 500 PCS | CLOSED_FULL',
      LABEL: 'Pallet 1 | Boxes 1-2 | Job #180720 | 02PCBWTH301833MAWJAN | 500 PCS | CLOSED_FULL',
      Operator: 'HPUQ0046',
      operator: 'HPUQ0046',
      Timestamp: '2026-10-26T00:14:52+00:00',
    },
    {
      pallet_uid: 'PLT-180657-01',
      pallet_id: 'PLT-180657-01',
      production_id: '43edfb0a',
      ID: '43edfb0a',
      job_entry_uid: '43edfb0a',
      'Job Number': 180657,
      job_no: 180657,
      Product_ID: 10,
      'Product Code': 'MC1500L',
      product_code: 'MC1500L',
      Brand: 'HOTPACK',
      brand: 'HOTPACK',
      Description: 'MIC REC CONT LID 1500ML 1X250PCS',
      description: 'MIC REC CONT LID 1500ML 1X250PCS',
      Machine: 'CFJS02',
      machine: 'CFJS02',
      Department: 'ALUMINIUM & CLING FILM',
      department: 'ALUMINIUM & CLING FILM',
      Pallet_No: 'Pallet 1',
      pallet_no: 'Pallet 1',
      Box_From: 1,
      box_no_from: 1,
      Box_To: 20,
      box_no_to: 20,
      Unit: 'CTN',
      unit: 'CTN',
      Base_Unit: 'PCS',
      Secondary_Unit: 'CTN',
      Conversion_Factor: 250,
      produced_qty: 500,
      produced_base_qty: 125000,
      received_qty: 200,
      variation_qty: 300,
      pallet_status: 'CLOSED_FULL',
      receipt_status: 'PARTIAL',
      pallet_label: 'Pallet 1 | Boxes 1-20 | Job #180657 | MC1500L | 500 CTN | CLOSED_FULL',
      LABEL: 'Pallet 1 | Boxes 1-20 | Job #180657 | MC1500L | 500 CTN | CLOSED_FULL',
      Operator: 'HPD20394',
      operator: 'HPD20394',
      Timestamp: '2026-10-21T20:53:04+00:00',
    },
    {
      pallet_uid: 'PLT-180717-PARTIAL-01',
      pallet_id: 'PLT-180717-PARTIAL-01',
      production_id: '3564d8ef',
      ID: '3564d8ef',
      job_entry_uid: '3564d8ef',
      'Job Number': 180717,
      job_no: 180717,
      Product_ID: 5,
      'Product Code': '02PCBBTH10513PROSOU',
      product_code: '02PCBBTH10513PROSOU',
      Brand: 'PROSOU',
      brand: 'PROSOU',
      Description: 'PRO SOURCE KFT PB TH 10X5X13-250PCS',
      description: 'PRO SOURCE KFT PB TH 10X5X13-250PCS',
      Machine: 'PM15210042',
      machine: 'PM15210042',
      Department: 'PAPER BAG',
      department: 'PAPER BAG',
      Pallet_No: 'Pallet 1',
      pallet_no: 'Pallet 1',
      Box_From: 1,
      box_no_from: 1,
      Box_To: 12,
      box_no_to: 12,
      Unit: 'PCS',
      unit: 'PCS',
      Base_Unit: 'PCS',
      Secondary_Unit: 'CTN',
      Conversion_Factor: 250,
      produced_qty: 160,
      produced_base_qty: 160,
      received_qty: 0,
      variation_qty: 160,
      pallet_status: 'OPEN_PARTIAL',
      receipt_status: 'PENDING',
      pallet_label: 'Pallet 1 | Boxes 1-12 | Job #180717 | 02PCBBTH10513PROSOU | 160 PCS | OPEN_PARTIAL',
      LABEL: 'Pallet 1 | Boxes 1-12 | Job #180717 | 02PCBBTH10513PROSOU | 160 PCS | OPEN_PARTIAL',
      Operator: 'HPD20322',
      operator: 'HPD20322',
      Timestamp: '2026-10-28T06:30:00+00:00',
    },
  ];
}

function saveEnterprisePallets(nextPallets: ProductionFgPalletRow[]) {
  try {
    const raw = localStorage.getItem(ENTERPRISE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    parsed.pallets = nextPallets;
    localStorage.setItem(ENTERPRISE_STORAGE_KEY, JSON.stringify(parsed));
    window.dispatchEvent(new CustomEvent('jtrone6-enterprise-records-updated'));
  } catch {
    // ignore
  }
}

export const ProductionEntryModule: React.FC<{
  onDirtyChange?: (isDirty: boolean) => void;
}> = ({ onDirtyChange }) => {
  const {
    jobFalReport,
    machineMaster,
    employeeMaster,
    wip,
    productionEntries,
    platformMeta,
    liveTablesMap,
    currentUser,
    insertProductionEntryWithConsumptions,
    updateProductionStatus,
    deleteRecord,
    getPermissionsForSide,
  } = useErpData();
  const perms = getPermissionsForSide('PRODUCTION');
  const { isDesignMode, openColumnContextMenu, openInStudioHandler } =
    useColumnContextMenu();
  const isAuthorizedAdmin =
    currentUser.role === 'SUPERADMIN' || currentUser.role === 'ADMIN';

  // Persisted Shop-Floor Workstation Context (Module 1 & 4)
  const savedSession = useMemo(() => {
    try {
      const raw = localStorage.getItem(SHOPFLOOR_SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  // Generate Parent Session ID immediately upon opening so child rows never have NULL FKs
  const [sessionProductionId, setSessionProductionId] = useState<string>(
    () => `PRD-${Date.now().toString(36).slice(-5).toUpperCase()}`
  );
  const [status, setStatus] = useState<ProductionEntryRow['Status']>('RUNNING');
  const [shift, setShift] = useState<ProductionEntryRow['SHIFT']>(
    savedSession?.shift || 'DAY 🌞'
  );
  const [shiftStatus, setShiftStatus] = useState<'PENDING' | 'APPROVED' | 'HANDOVER'>('PENDING');
  const [department, setDepartment] = useState<ProductionEntryRow['Department']>(
    savedSession?.department || 'ALUMINIUM & CLING FILM'
  );
  const [machineId, setMachineId] = useState<string>(
    savedSession?.machineId || 'CFJS02'
  );
  const [operatorId, setOperatorId] = useState<string>(
    savedSession?.operatorId || 'HPD20394'
  );
  const [supportingCrew, setSupportingCrew] = useState<string[]>(['HELPER-01']);
  const [jobNo, setJobNo] = useState<number>(savedSession?.jobNo || 180657);
  const [scrapQty, setScrapQty] = useState<string>('0');
  const [rejectedQty, setRejectedQty] = useState<string>('0');
  const [balanceRollQty, setBalanceRollQty] = useState<string>('0');
  const [remarks, setRemarks] = useState<string>('');
  const [handoverNotes, setHandoverNotes] = useState<string>('');

  // Production Spec Recipe State (Module 2.2)
  const [isSpecEditorOpen, setIsSpecEditorOpen] = useState<boolean>(false);
  const [specRecipe, setSpecRecipe] = useState<ProductionSpecificationRecipe>({
    spec_version: 'v2.4-IND',
    micron_thickness: 14,
    width_mm: 450,
    core_weight_kg: 0.28,
    boxes_per_pallet: 20,
    rolls_per_carton: 6,
    target_speed_mpm: 165,
    scrap_tolerance_pct: 2.0,
  });

  // Child Sub-Module A: Raw Material Consumption State
  const [rollScan, setRollScan] = useState<string>('');
  const [selectedWipUid, setSelectedWipUid] = useState<string>('');
  const [consumeQty, setConsumeQty] = useState<string>('');
  const [childRolls, setChildRolls] = useState<DraftRmRoll[]>([]);

  // Child Sub-Module B: Finished Goods Pallet Output (`production_fg_output`) State
  const [allPallets, setAllPallets] = useState<ProductionFgPalletRow[]>(() =>
    loadEnterprisePallets()
  );
  const [palletEntryMode, setPalletEntryMode] = useState<'FRESH' | 'CONTINUE_PARTIAL'>('FRESH');
  const [existingPalletRef, setExistingPalletRef] = useState<string>('');
  const [palletProducedQty, setPalletProducedQty] = useState<string>('150');
  const [boxFrom, setBoxFrom] = useState<string>('1');
  const [boxTo, setBoxTo] = useState<string>('20');
  const [targetPalletStatus, setTargetPalletStatus] = useState<PalletStatus>('CLOSED_FULL');

  // Child Sub-Module C: Machine Downtime Logs (`production_downtime_logs`)
  const [downtimeLogs, setDowntimeLogs] = useState<DowntimeLogItem[]>([]);
  const [downtimeReason, setDowntimeReason] = useState<string>('ROLL CHANGEOVER');
  const [downtimeMins, setDowntimeMins] = useState<string>('15');

  // Active Right-Pane View Switcher
  const [rightPaneTab, setRightPaneTab] = useState<'PALLETS' | 'RUNS' | 'CHAT'>('PALLETS');
  const [chatInput, setChatInput] = useState<string>('');
  const [chatMessages, setChatMessages] = useState<
    Array<{
      id: string;
      sender: string;
      role: string;
      dept: string;
      jobTag: string;
      palletTag: string;
      text: string;
      time: string;
    }>
  >([
    {
      id: 'MSG-1',
      sender: 'HPD20322 (Day Shift)',
      role: 'OPERATOR',
      dept: 'PAPER BAG',
      jobTag: '#180717',
      palletTag: 'PLT-180717-PARTIAL-01',
      text: 'Left Pallet 1 at 160 PCS (Boxes 1-12) as OPEN_PARTIAL on PM15210042. Next shift please top up remaining 90 PCS and mark CLOSED_FULL.',
      time: '06:32 AM',
    },
    {
      id: 'MSG-2',
      sender: 'PHURBA (Warehouse FG)',
      role: 'WAREHOUSE',
      dept: 'WMS',
      jobTag: '#180657',
      palletTag: 'PLT-180657-01',
      text: 'Received 200 CTN from CLOSED_FULL Pallet 1 into G1AO1002. Remaining 300 CTN staged for next forklift trip.',
      time: '08:15 AM',
    },
  ]);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [hasEditedForm, setHasEditedForm] = useState<boolean>(false);
  const [extraValues, setExtraValues] = useState<Record<string, any>>({});

  // Persist workstation context
  useEffect(() => {
    try {
      localStorage.setItem(
        SHOPFLOOR_SESSION_KEY,
        JSON.stringify({
          department,
          machineId,
          shift,
          operatorId,
          jobNo,
        })
      );
    } catch {
      // ignore
    }
  }, [department, machineId, shift, operatorId, jobNo]);

  // Listen for pallet updates from Warehouse FG Receipt
  useEffect(() => {
    const refresh = () => setAllPallets(loadEnterprisePallets());
    window.addEventListener('jtrone6-enterprise-records-updated', refresh);
    return () => window.removeEventListener('jtrone6-enterprise-records-updated', refresh);
  }, []);

  useEffect(() => {
    const isDirty =
      hasEditedForm || childRolls.length > 0 || remarks.trim().length > 0;
    onDirtyChange?.(isDirty);
  }, [hasEditedForm, childRolls.length, remarks, onDirtyChange]);

  const getColLabel = (colName: string, fallback: string) => {
    const resolved = resolveColumnDisplayLabel(
      'production_entry',
      colName,
      platformMeta.app_column_configs
    );
    return resolved || fallback;
  };

  const getColConfig = (colName: string) =>
    platformMeta.app_column_configs.find(
      (c) =>
        c.table_name.toLowerCase() === 'production_entry' &&
        c.column_name.toLowerCase() === colName.toLowerCase()
    );

  const statusOptions = useMemo(() => {
    const cfg = getColConfig('Status');
    if (cfg) {
      const opts = resolveDropdownOptionsForColumn(
        cfg,
        liveTablesMap,
        platformMeta.app_table_configs
      );
      if (opts.length > 0) return opts.map((o) => o.value);
    }
    return ['RUNNING', 'COMPLETED', 'HOLD'];
  }, [platformMeta.app_column_configs, liveTablesMap, platformMeta.app_table_configs]);

  const departmentOptions = useMemo(() => {
    const cfg = getColConfig('Department');
    if (cfg) {
      const opts = resolveDropdownOptionsForColumn(
        cfg,
        liveTablesMap,
        platformMeta.app_table_configs
      );
      if (opts.length > 0) return opts.map((o) => o.value);
    }
    return ['ALUMINIUM & CLING FILM', 'PAPER BAG', 'STRAW', 'INJECTION', 'THERMOFORMING'];
  }, [platformMeta.app_column_configs, liveTablesMap, platformMeta.app_table_configs]);

  const deptMachines = useMemo(() => {
    const filtered = machineMaster.filter(
      (m) =>
        String(m['Category/ Division'] || '').toUpperCase() ===
        String(department || '').toUpperCase()
    );
    const list = filtered.length > 0 ? filtered : machineMaster;
    return list.map((m) => ({
      'Machine ID': m['Machine ID'],
      label: m['Machine Name']
        ? `${m['Machine ID']} — ${m['Machine Name']}`
        : m['Machine ID'],
    }));
  }, [machineMaster, department]);

  const deptOperators = useMemo(() => {
    const filtered = employeeMaster.filter(
      (e) =>
        String(e.Section || '').toUpperCase() === String(department || '').toUpperCase()
    );
    return filtered.length > 0 ? filtered : employeeMaster;
  }, [employeeMaster, department]);

  const selectedJob = useMemo(
    () =>
      jobFalReport.find((j) => Number(j.doc_no) === Number(jobNo)) ||
      jobFalReport[0],
    [jobFalReport, jobNo]
  );

  // Filter WIP Batches strictly to available balance > 0
  const availableWipRolls = useMemo(
    () =>
      wip.filter(
        (r) =>
          Number(r.Balance_QTY) > 0 &&
          !childRolls.some((c) => c.Used_RM_Batch === r.wip_uid)
      ),
    [wip, childRolls]
  );

  const currentSelectedWip = useMemo(
    () => wip.find((r) => r.wip_uid === selectedWipUid),
    [wip, selectedWipUid]
  );

  const parentSummaries = useMemo(
    () => computeParentProductionSummaries(childRolls),
    [childRolls]
  );

  // Pallets for the currently selected Job OR current Production Session
  const currentJobPallets = useMemo(
    () =>
      allPallets.filter(
        (p) =>
          String(p['Job Number'] ?? p.job_no) === String(jobNo) ||
          p.production_id === sessionProductionId
      ),
    [allPallets, jobNo, sessionProductionId]
  );

  // OPEN_PARTIAL Pallets eligible for continuation in Shift 2 (`existing_pallet_ref` filter)
  const openPartialPalletsForJob = useMemo(
    () =>
      allPallets.filter(
        (p) =>
          !p.is_shift_contribution_only &&
          (p.pallet_status || 'CLOSED_FULL') === 'OPEN_PARTIAL'
      ),
    [allPallets]
  );

  // Automated Rollup Counters (Module 4.1)
  const totalProducedQtyRollup = useMemo(() => {
    const sessionPallets = allPallets.filter(
      (p) =>
        p.production_id === sessionProductionId ||
        (String(p['Job Number'] ?? p.job_no) === String(jobNo) && !p.is_shift_contribution_only)
    );
    const sum = sessionPallets.reduce((acc, p) => acc + (Number(p.produced_qty) || 0), 0);
    return sum > 0 ? sum : Number(palletProducedQty) || 0;
  }, [allPallets, sessionProductionId, jobNo, palletProducedQty]);

  const totalDowntimeMinutes = useMemo(
    () => downtimeLogs.reduce((acc, d) => acc + (Number(d.duration_minutes) || 0), 0),
    [downtimeLogs]
  );

  const calculatedScrapPct = useMemo(() => {
    const prod = totalProducedQtyRollup || 1;
    const sc = (Number(scrapQty) || 0) + (Number(rejectedQty) || 0);
    return Number(((sc / (prod + sc)) * 100).toFixed(2));
  }, [totalProducedQtyRollup, scrapQty, rejectedQty]);

  const handleScanWipRoll = (scanText: string) => {
    setRollScan(scanText);
    const matched = lookupWipByBatchScan(scanText, wip);
    if (matched) {
      setSelectedWipUid(matched.wip_uid);
      setConsumeQty(String(matched.Balance_QTY));
      setErrorMsg(null);
    } else {
      setErrorMsg(`No active WIP roll found with Balance > 0 for "${scanText}".`);
    }
  };

  const handleAddRoll = () => {
    setErrorMsg(null);
    const qtyNum = Number(consumeQty) || 0;
    const check = validateRmConsumptionRoll({
      Used_RM_Batch: selectedWipUid,
      RM_Consumed_Qty: qtyNum,
      wipRow: currentSelectedWip,
      existingWipUidsInEntry: childRolls.map((c) => c.Used_RM_Batch),
    });

    if (!check.valid || !currentSelectedWip) {
      setErrorMsg(check.error || 'Invalid WIP batch selection.');
      return;
    }

    const syncedKeys = syncProductionForeignKeys({}, sessionProductionId);
    setChildRolls((prev) => [
      ...prev,
      {
        consumption_uid: `RMC-${Date.now().toString(36).toUpperCase()}`,
        production_id: syncedKeys.production_id,
        job_entry_uid: syncedKeys.job_entry_uid,
        Used_RM_Batch: currentSelectedWip.wip_uid,
        Batch_No: currentSelectedWip.Batch_No,
        RM_Product_Code: currentSelectedWip.PRODUCT_CODE,
        Brand: currentSelectedWip.Brand || 'HOTPACK',
        Description: currentSelectedWip.Description || '',
        UNIT: currentSelectedWip.UNIT || 'KGS',
        WIP_BIN: currentSelectedWip.WIP_BIN || 'WIP-FLOOR',
        RM_Available_Qty: currentSelectedWip.Balance_QTY,
        RM_Consumed_Qty: qtyNum,
      },
    ]);
    setSelectedWipUid('');
    setConsumeQty('');
    setRollScan('');
  };

  // Module 4.3 — Add Fresh Pallet OR Continue Partial Pallet (`OPEN_PARTIAL` -> `CLOSED_FULL`)
  const handleLogPalletOutput = () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    const qtyNum = Number(palletProducedQty) || 0;
    const bFrom = Number(boxFrom) || 1;
    const bTo = Number(boxTo) || bFrom;

    if (palletEntryMode === 'CONTINUE_PARTIAL' && !existingPalletRef) {
      setErrorMsg('Please select an existing OPEN_PARTIAL pallet to continue.');
      return;
    }

    const result = executePartialPalletContinuation({
      existingPallets: allPallets,
      productionId: sessionProductionId,
      jobNo: selectedJob?.doc_no || jobNo,
      productCode: selectedJob?.part_no || 'CF451P5KGHP',
      brand: selectedJob?.suppl || 'HOTPACK',
      description: selectedJob?.des || 'MANUFACTURED FINISHED GOODS',
      department: String(department),
      machine: machineId,
      unit: selectedJob?.unit || 'CTN',
      addedProducedQty: qtyNum,
      boxFrom: bFrom,
      boxTo: bTo,
      targetPalletStatus,
      existingPalletRef: palletEntryMode === 'CONTINUE_PARTIAL' ? existingPalletRef : null,
      operator: operatorId,
    });

    if (!result.valid) {
      setErrorMsg(result.error || 'Could not log pallet output.');
      return;
    }

    setAllPallets(result.updatedPallets);
    saveEnterprisePallets(result.updatedPallets);

    if (palletEntryMode === 'CONTINUE_PARTIAL' && result.createdOrUpdatedMasterPallet) {
      setSuccessMsg(
        `Continued ${result.createdOrUpdatedMasterPallet.Pallet_No}: Cumulative Qty = ${result.createdOrUpdatedMasterPallet.produced_qty} ${result.createdOrUpdatedMasterPallet.Unit} (Status: ${result.createdOrUpdatedMasterPallet.pallet_status}).`
      );
      setPalletEntryMode('FRESH');
      setExistingPalletRef('');
    } else if (result.createdOrUpdatedMasterPallet) {
      setSuccessMsg(
        `Logged ${result.createdOrUpdatedMasterPallet.Pallet_No} (${qtyNum} ${result.createdOrUpdatedMasterPallet.Unit}) as ${targetPalletStatus}.${
          targetPalletStatus === 'OPEN_PARTIAL'
            ? ' Hidden from Warehouse FG Receipt until closed.'
            : ' Ready in Warehouse FG Receipt queue!'
        }`
      );
      // Advance box numbers for next pallet
      setBoxFrom(String(bTo + 1));
      setBoxTo(String(bTo + (specRecipe.boxes_per_pallet || 20)));
    }
  };

  const handleFlipPartialToClosedFull = (palletUid: string) => {
    const next = allPallets.map((p) => {
      if ((p.pallet_id || p.pallet_uid) !== palletUid) return p;
      const nextLabel = String(p.pallet_label || '').replace('OPEN_PARTIAL', 'CLOSED_FULL');
      return {
        ...p,
        pallet_status: 'CLOSED_FULL' as PalletStatus,
        pallet_label: nextLabel,
        LABEL: nextLabel,
      };
    });
    setAllPallets(next);
    saveEnterprisePallets(next);
    setSuccessMsg(`Pallet ${palletUid} flipped from OPEN_PARTIAL to CLOSED_FULL and released to Warehouse FG Receipt queue.`);
  };

  const handleAddDowntime = () => {
    const mins = Number(downtimeMins) || 0;
    if (mins <= 0) return;
    setDowntimeLogs((prev) => [
      ...prev,
      {
        downtime_id: `DT-${Date.now().toString(36).toUpperCase()}`,
        production_id: sessionProductionId,
        reason_code: downtimeReason,
        duration_minutes: mins,
        remarks: `Machine ${machineId}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setDowntimeMins('10');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!perms.canEdit) {
      setErrorMsg('Edit permission required for Production.');
      return;
    }

    const finalFgQty = totalProducedQtyRollup > 0 ? totalProducedQtyRollup : Number(palletProducedQty) || 0;
    if (finalFgQty <= 0) {
      setErrorMsg('Total Produced Qty must be greater than 0.');
      return;
    }

    const syncedPayload = syncProductionForeignKeys(
      {
        'Production Date': new Date().toISOString().slice(0, 10),
        Usermail: currentUser.email || 'sayooj.k@hotpackglobal.com',
        Status: status,
        SHIFT: shift,
        Department: department,
        Machine: machineId,
        Operator: operatorId,
        'Job Number': Number(jobNo),
        'Product Code': selectedJob?.part_no || 'UNKNOWN',
        Description: selectedJob?.des || '',
        Unit: selectedJob?.unit || 'CTN',
        Qty: finalFgQty,
        TOTAL_PRODUCED_QTY: finalFgQty,
        Remarks: remarks
          ? `${remarks} | Spec ${specRecipe.spec_version} | Downtime ${totalDowntimeMinutes}m`
          : `Spec ${specRecipe.spec_version} | Shift ${shiftStatus}`,
        'RM Supplier': selectedJob?.suppl || 'HOTPACK',
        'RM Code': parentSummaries['RM Code'],
        'Used Qty': parentSummaries['Used Qty'],
        Used_RM_Batch: parentSummaries.Used_RM_Batch,
        ...extraValues,
      },
      sessionProductionId
    );

    const res = await insertProductionEntryWithConsumptions(
      syncedPayload as any,
      childRolls
    );

    setChildRolls([]);
    setHasEditedForm(false);
    setRemarks('');
    // Generate fresh session ID for next run
    setSessionProductionId(`PRD-${Date.now().toString(36).slice(-5).toUpperCase()}`);
    onDirtyChange?.(false);

    if (res.status === 'QUEUED_FOR_APPROVAL') {
      setSuccessMsg('Queued in Approval Master.');
    } else {
      setSuccessMsg(
        `Committed Production Session ${syncedPayload.production_id} (${finalFgQty} ${selectedJob?.unit || 'CTN'}) with synchronized ID / production_id / job_entry_uid.`
      );
    }
  };

  const designFieldClass = isDesignMode
    ? 'p-1.5 -m-1.5 rounded-lg ring-1 ring-blue-300 bg-blue-50/20 hover:ring-2 hover:ring-blue-500 cursor-pointer transition-all'
    : '';

  return (
    <div className="space-y-3 h-[calc(100vh-92px)] overflow-y-auto pr-1">
      {/* Top Workstation & Department/Machine Picker Bar + Live Rollup KPIs (Modules 1, 2 & 4) */}
      <div className="bg-slate-900 text-white rounded-xl p-3.5 shadow-sm border border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-blue-600/20 border border-blue-500/40 text-blue-400">
              <Factory className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 font-bold">
                  JTRONE6 MES WORKSTATION
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-[10px] text-emerald-400">
                  PK Sync: ID = production_id = job_entry_uid = {sessionProductionId}
                </span>
              </div>
              <h2 className="text-sm font-bold text-white">
                {department} • Machine <span className="font-mono text-amber-300">{machineId}</span> •{' '}
                <span>{shift}</span>
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsSpecEditorOpen((prev) => !prev)}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5 text-amber-400" />
              <span>Prod Spec ({specRecipe.spec_version})</span>
            </button>
            {isAuthorizedAdmin && openInStudioHandler && (
              <button
                type="button"
                onClick={() =>
                  openInStudioHandler('production_entry', 'VIEW-PRODUCTION-ENTRY')
                }
                data-testid="configure-production-entry-btn"
                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Configure View</span>
              </button>
            )}
          </div>
        </div>

        {/* 6 Live Automated Rollup Gauges */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
          <div className="bg-slate-800/90 border border-slate-700/80 rounded-lg p-2.5">
            <div className="text-[10px] uppercase text-slate-400 font-semibold">
              TOTAL_PRODUCED_QTY
            </div>
            <div className="text-base font-mono font-extrabold text-emerald-400 mt-0.5">
              {totalProducedQtyRollup.toLocaleString()}{' '}
              <span className="text-xs font-normal text-slate-300">
                {selectedJob?.unit || 'CTN'}
              </span>
            </div>
          </div>

          <div className="bg-slate-800/90 border border-slate-700/80 rounded-lg p-2.5">
            <div className="text-[10px] uppercase text-slate-400 font-semibold">
              RM Used Qty (Rollup)
            </div>
            <div className="text-base font-mono font-extrabold text-blue-400 mt-0.5">
              {parentSummaries['Used Qty'].toLocaleString()}{' '}
              <span className="text-xs font-normal text-slate-300">KGS</span>
            </div>
          </div>

          <div className="bg-slate-800/90 border border-slate-700/80 rounded-lg p-2.5">
            <div className="text-[10px] uppercase text-slate-400 font-semibold">
              CLOSED_FULL Pallets
            </div>
            <div className="text-base font-mono font-extrabold text-white mt-0.5">
              {
                allPallets.filter(
                  (p) => !p.is_shift_contribution_only && (p.pallet_status || 'CLOSED_FULL') === 'CLOSED_FULL'
                ).length
              }{' '}
              <span className="text-[10px] text-emerald-400 font-normal">Ready for WMS</span>
            </div>
          </div>

          <div className="bg-slate-800/90 border border-slate-700/80 rounded-lg p-2.5">
            <div className="text-[10px] uppercase text-slate-400 font-semibold">
              OPEN_PARTIAL Pallets
            </div>
            <div className="text-base font-mono font-extrabold text-amber-400 mt-0.5">
              {openPartialPalletsForJob.length}{' '}
              <span className="text-[10px] text-amber-300 font-normal">Floor Continuation</span>
            </div>
          </div>

          <div className="bg-slate-800/90 border border-slate-700/80 rounded-lg p-2.5">
            <div className="text-[10px] uppercase text-slate-400 font-semibold">
              Scrap / Tolerance
            </div>
            <div
              className={`text-base font-mono font-extrabold mt-0.5 ${
                calculatedScrapPct > specRecipe.scrap_tolerance_pct
                  ? 'text-rose-400'
                  : 'text-slate-200'
              }`}
            >
              {calculatedScrapPct}%{' '}
              <span className="text-[10px] text-slate-400 font-normal">
                (Max {specRecipe.scrap_tolerance_pct}%)
              </span>
            </div>
          </div>

          <div className="bg-slate-800/90 border border-slate-700/80 rounded-lg p-2.5">
            <div className="text-[10px] uppercase text-slate-400 font-semibold">
              BREAKDOWN_TIME
            </div>
            <div className="text-base font-mono font-extrabold text-amber-300 mt-0.5">
              {totalDowntimeMinutes} <span className="text-xs font-normal text-slate-400">mins</span>
            </div>
          </div>
        </div>

        {/* Collapsible Production Specification Recipe Drawer (PROD SPEC ENTRY) */}
        {isSpecEditorOpen && (
          <div className="p-3 rounded-lg bg-slate-800 border border-slate-700 grid grid-cols-2 sm:grid-cols-7 gap-2.5 text-xs">
            <div>
              <label className="block text-[10px] uppercase text-slate-400 mb-0.5">Spec Version</label>
              <input
                type="text"
                value={specRecipe.spec_version}
                onChange={(e) => setSpecRecipe((s) => ({ ...s, spec_version: e.target.value }))}
                className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-600 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-slate-400 mb-0.5">Micron (µm)</label>
              <input
                type="number"
                value={specRecipe.micron_thickness}
                onChange={(e) =>
                  setSpecRecipe((s) => ({ ...s, micron_thickness: Number(e.target.value) || 0 }))
                }
                className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-600 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-slate-400 mb-0.5">Width (mm)</label>
              <input
                type="number"
                value={specRecipe.width_mm}
                onChange={(e) =>
                  setSpecRecipe((s) => ({ ...s, width_mm: Number(e.target.value) || 0 }))
                }
                className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-600 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-slate-400 mb-0.5">Core Wt (KG)</label>
              <input
                type="number"
                step="0.01"
                value={specRecipe.core_weight_kg}
                onChange={(e) =>
                  setSpecRecipe((s) => ({ ...s, core_weight_kg: Number(e.target.value) || 0 }))
                }
                className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-600 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-slate-400 mb-0.5">Boxes / Pallet</label>
              <input
                type="number"
                value={specRecipe.boxes_per_pallet}
                onChange={(e) =>
                  setSpecRecipe((s) => ({ ...s, boxes_per_pallet: Number(e.target.value) || 1 }))
                }
                className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-600 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-slate-400 mb-0.5">Target MPM</label>
              <input
                type="number"
                value={specRecipe.target_speed_mpm}
                onChange={(e) =>
                  setSpecRecipe((s) => ({ ...s, target_speed_mpm: Number(e.target.value) || 0 }))
                }
                className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-600 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-slate-400 mb-0.5">Max Scrap %</label>
              <input
                type="number"
                step="0.1"
                value={specRecipe.scrap_tolerance_pct}
                onChange={(e) =>
                  setSpecRecipe((s) => ({
                    ...s,
                    scrap_tolerance_pct: Number(e.target.value) || 0,
                  }))
                }
                className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-600 font-mono text-white"
              />
            </div>
          </div>
        )}
      </div>

      {/* Main Two-Column Shop-Floor Execution Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left 6 Columns: Parent Production Session + Child Sub-Module A (RM Consumption) + Child Sub-Module B (FG Pallets) */}
        <div className="lg:col-span-6 space-y-4">
          <div
            className={`bg-white rounded-xl border shadow-xs overflow-hidden ${
              isDesignMode ? 'border-blue-400 ring-2 ring-blue-100' : 'border-slate-200/80'
            }`}
          >
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  1. Parent Session & Workstation Assignment
                </span>
                <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-mono text-[10px] font-bold">
                  {sessionProductionId}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {(['PENDING', 'APPROVED', 'HANDOVER'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setShiftStatus(st)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                      shiftStatus === st
                        ? 'bg-slate-900 text-amber-400'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="p-4 space-y-4">
              {/* Row 1: Job Status & Shift */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  data-erp-table="production_entry"
                  data-erp-column="Status"
                  data-erp-view="VIEW-PRODUCTION-ENTRY"
                  className={designFieldClass}
                >
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      {getColLabel('Status', 'Machine / Job Status')}
                    </label>
                    {isAuthorizedAdmin && (
                      <button
                        type="button"
                        onClick={(e) =>
                          openColumnContextMenu(
                            e,
                            'production_entry',
                            'Status',
                            'VIEW-PRODUCTION-ENTRY'
                          )
                        }
                        className="p-0.5 text-slate-400 hover:text-blue-600 cursor-pointer"
                      >
                        <MoreVertical className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {statusOptions.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setStatus(st as ProductionEntryRow['Status']);
                          setHasEditedForm(true);
                        }}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                          status === st
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  data-erp-table="production_entry"
                  data-erp-column="SHIFT"
                  data-erp-view="VIEW-PRODUCTION-ENTRY"
                  className={designFieldClass}
                >
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    {getColLabel('SHIFT', 'Shift')}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['DAY 🌞', 'NIGHT 🌜'] as const).map((sh) => (
                      <button
                        key={sh}
                        type="button"
                        onClick={() => {
                          setShift(sh);
                          setHasEditedForm(true);
                        }}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                          shift === sh
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {sh}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Row 2: Department -> Machine -> Operator Picker */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    1. Select Dept
                  </label>
                  <select
                    value={department}
                    onChange={(e) => {
                      const dept = e.target.value as ProductionEntryRow['Department'];
                      setDepartment(dept);
                      setHasEditedForm(true);
                      const firstMac = machineMaster.find(
                        (m) =>
                          String(m['Category/ Division'] || '').toUpperCase() ===
                          String(dept).toUpperCase()
                      );
                      if (firstMac) setMachineId(firstMac['Machine ID']);
                    }}
                    className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                  >
                    {departmentOptions.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    2. Choose Machine
                  </label>
                  <select
                    value={machineId}
                    onChange={(e) => {
                      setMachineId(e.target.value);
                      setHasEditedForm(true);
                    }}
                    className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                  >
                    {deptMachines.map((m) => (
                      <option key={m['Machine ID']} value={m['Machine ID']}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    3. Lead Operator
                  </label>
                  <select
                    value={operatorId}
                    onChange={(e) => {
                      setOperatorId(e.target.value);
                      setHasEditedForm(true);
                    }}
                    className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-medium"
                  >
                    {deptOperators.map((op) => (
                      <option key={op['Employee ID']} value={op['Employee ID']}>
                        {op['EMPLOYEE NAME']} ({op['Employee ID']})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 3: Job Number & Scrap/Return Counters */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Active Job Order *
                  </label>
                  <select
                    value={jobNo}
                    onChange={(e) => {
                      setJobNo(Number(e.target.value));
                      setHasEditedForm(true);
                    }}
                    className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-blue-900"
                  >
                    {jobFalReport.map((j) => (
                      <option key={j.doc_no} value={j.doc_no}>
                        #{j.doc_no} — {j.part_no} ({j.suppl || 'HOTPACK'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                    Scrap Qty (KG)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={scrapQty}
                    onChange={(e) => setScrapQty(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                    Balance Roll Return
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={balanceRollQty}
                    onChange={(e) => setBalanceRollQty(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              {selectedJob && (
                <div className="grid grid-cols-4 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase block">Product Code</span>
                    <span className="font-mono font-bold text-slate-900">{selectedJob.part_no}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase block">Brand / Suppl</span>
                    <span className="font-semibold text-slate-800">{selectedJob.suppl || 'HOTPACK'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase block">Unit</span>
                    <span className="font-mono font-bold text-blue-700">{selectedJob.unit}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase block">Spec Recipe</span>
                    <span className="font-mono text-slate-700">
                      {specRecipe.micron_thickness}µm • {specRecipe.boxes_per_pallet} bx/plt
                    </span>
                  </div>
                  <div className="col-span-4 pt-1 border-t border-slate-200/60 text-slate-700 font-medium">
                    {selectedJob.des}
                  </div>
                </div>
              )}

              {/* ================================================================= */}
              {/* CHILD SUB-MODULE B: FINISHED GOODS PALLET OUTPUT (`production_fg_output`) */}
              {/* ================================================================= */}
              <div
                data-testid="fg-pallet-subform"
                className="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-950 flex items-center gap-1.5">
                      <PackageCheck className="w-4 h-4 text-blue-600" />
                      <span>2. Child Sub-Module B: FG Pallet Output (production_fg_output)</span>
                    </span>
                    <p className="text-[10px] text-slate-600">
                      Log new pallets or continue an existing <code className="font-mono font-bold">OPEN_PARTIAL</code> pallet from the previous shift
                    </p>
                  </div>

                  <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-blue-200">
                    <button
                      type="button"
                      onClick={() => setPalletEntryMode('FRESH')}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        palletEntryMode === 'FRESH'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      + New Pallet
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPalletEntryMode('CONTINUE_PARTIAL');
                        if (openPartialPalletsForJob[0]) {
                          setExistingPalletRef(
                            openPartialPalletsForJob[0].pallet_id ||
                              openPartialPalletsForJob[0].pallet_uid
                          );
                        }
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        palletEntryMode === 'CONTINUE_PARTIAL'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Continue OPEN_PARTIAL ({openPartialPalletsForJob.length})
                    </button>
                  </div>
                </div>

                {palletEntryMode === 'CONTINUE_PARTIAL' && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 space-y-1.5">
                    <label className="block text-[10px] font-bold uppercase text-amber-950">
                      Select Existing OPEN_PARTIAL Pallet to Top Up (existing_pallet_ref)
                    </label>
                    <select
                      value={existingPalletRef}
                      onChange={(e) => setExistingPalletRef(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-amber-400 rounded font-mono font-semibold text-slate-900"
                    >
                      <option value="">-- Choose OPEN_PARTIAL Pallet --</option>
                      {openPartialPalletsForJob.map((op) => (
                        <option
                          key={op.pallet_id || op.pallet_uid}
                          value={op.pallet_id || op.pallet_uid}
                        >
                          {op.Pallet_No} ({op.pallet_id || op.pallet_uid}) — Job #{op['Job Number']} •{' '}
                          {op['Product Code']} • Current Qty: {op.produced_qty} {op.Unit} (Boxes {op.Box_From}-{op.Box_To})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
                      {palletEntryMode === 'CONTINUE_PARTIAL' ? 'Top-Up Qty' : 'Produced Qty'} ({selectedJob?.unit || 'CTN'})
                    </label>
                    <input
                      type="number"
                      value={palletProducedQty}
                      onChange={(e) => setPalletProducedQty(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-mono font-bold text-slate-900"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
                      Box From
                    </label>
                    <input
                      type="number"
                      value={boxFrom}
                      onChange={(e) => setBoxFrom(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
                      Box To
                    </label>
                    <input
                      type="number"
                      value={boxTo}
                      onChange={(e) => setBoxTo(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
                      Pallet Status
                    </label>
                    <select
                      value={targetPalletStatus}
                      onChange={(e) => setTargetPalletStatus(e.target.value as PalletStatus)}
                      className={`w-full px-2 py-1.5 text-xs rounded-lg font-mono font-bold border ${
                        targetPalletStatus === 'CLOSED_FULL'
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                          : 'bg-amber-50 text-amber-900 border-amber-300'
                      }`}
                    >
                      <option value="CLOSED_FULL">CLOSED_FULL (Send to WMS)</option>
                      <option value="OPEN_PARTIAL">OPEN_PARTIAL (Half Full)</option>
                    </select>
                  </div>

                  <div className="col-span-2 sm:col-span-2">
                    <button
                      type="button"
                      onClick={handleLogPalletOutput}
                      className="w-full py-1.5 px-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1 cursor-pointer shadow-2xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Log Pallet</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* ================================================================= */}
              {/* CHILD SUB-MODULE A: RAW MATERIAL CONSUMPTION (`production_rm_consumption`) */}
              {/* ================================================================= */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    3. Child Sub-Module A: RM Consumption (WIP Batches)
                  </span>
                  <span className="text-xs font-mono font-bold text-blue-700">
                    Total Used: {parentSummaries['Used Qty']} KGS
                  </span>
                </div>

                <ScannerInput
                  label="Scan Issued WIP Roll / Batch Barcode"
                  value={rollScan}
                  onChange={setRollScan}
                  onScan={handleScanWipRoll}
                  placeholder="Scan WIP Batch or Product Code..."
                />

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-7">
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                      Available WIP Batch (RM_Available_Qty &gt; 0)
                    </label>
                    <select
                      value={selectedWipUid}
                      onChange={(e) => {
                        setSelectedWipUid(e.target.value);
                        const found = wip.find((r) => r.wip_uid === e.target.value);
                        if (found) setConsumeQty(String(found.Balance_QTY));
                      }}
                      className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono"
                    >
                      <option value="">-- Select Active WIP Batch --</option>
                      {availableWipRolls.map((r) => (
                        <option key={r.wip_uid} value={r.wip_uid}>
                          {r.PRODUCT_CODE} • {r.Brand || 'HOTPACK'} • Avail: {r.Balance_QTY}{' '}
                          {r.UNIT} ({r.WIP_BIN || 'WIP'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                      Consumed Qty
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={consumeQty}
                      onChange={(e) => setConsumeQty(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono font-bold"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={handleAddRoll}
                      className="w-full py-2 px-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add RM
                    </button>
                  </div>
                </div>

                {childRolls.length > 0 && (
                  <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                        <tr>
                          <th className="py-1.5 px-2.5">FK (production_id)</th>
                          <th className="py-1.5 px-2.5">RM Code</th>
                          <th className="py-1.5 px-2.5">Brand</th>
                          <th className="py-1.5 px-2.5 text-right">Avail</th>
                          <th className="py-1.5 px-2.5 text-right">Consumed</th>
                          <th className="py-1.5 px-2"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {childRolls.map((c) => (
                          <tr key={c.Used_RM_Batch}>
                            <td className="py-1.5 px-2.5 font-mono text-[10px] text-blue-700">
                              {c.production_id}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono font-semibold text-slate-900">
                              {c.RM_Product_Code}
                            </td>
                            <td className="py-1.5 px-2.5 text-slate-700">{c.Brand}</td>
                            <td className="py-1.5 px-2.5 text-right font-mono text-slate-500">
                              {c.RM_Available_Qty}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono font-bold text-slate-900">
                              {c.RM_Consumed_Qty} {c.UNIT}
                            </td>
                            <td className="py-1.5 px-2 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setChildRolls((prev) =>
                                    prev.filter(
                                      (item) => item.Used_RM_Batch !== c.Used_RM_Batch
                                    )
                                  )
                                }
                                className="text-rose-500 hover:text-rose-700 cursor-pointer"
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

              {/* ================================================================= */}
              {/* CHILD SUB-MODULE C: DOWNTIME LOGS (`production_downtime_logs`)    */}
              {/* ================================================================= */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>4. Machine Downtime Log (BREAKDOWN_TIME: {totalDowntimeMinutes} mins)</span>
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-2 items-center">
                  <select
                    value={downtimeReason}
                    onChange={(e) => setDowntimeReason(e.target.value)}
                    className="col-span-6 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="ROLL CHANGEOVER">ROLL CHANGEOVER</option>
                    <option value="BLADE / SLITTER REPLACEMENT">BLADE / SLITTER REPLACEMENT</option>
                    <option value="DIE / MOLD CHANGE">DIE / MOLD CHANGE</option>
                    <option value="ELECTRICAL / SENSOR FAULT">ELECTRICAL / SENSOR FAULT</option>
                    <option value="QUALITY CALIBRATION">QUALITY CALIBRATION</option>
                  </select>
                  <input
                    type="number"
                    value={downtimeMins}
                    onChange={(e) => setDowntimeMins(e.target.value)}
                    placeholder="Mins"
                    className="col-span-3 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-mono font-bold"
                  />
                  <button
                    type="button"
                    onClick={handleAddDowntime}
                    className="col-span-3 py-1.5 px-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    + Log Mins
                  </button>
                </div>
                {downtimeLogs.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {downtimeLogs.map((d) => (
                      <span
                        key={d.downtime_id}
                        className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-mono text-[10px]"
                      >
                        {d.reason_code}: {d.duration_minutes}m ({d.timestamp})
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <ErpExtraColumnsFormSection
                tableName="production_entry"
                knownColumns={KNOWN_PROD_ENTRY_COLS}
                values={extraValues}
                onChange={(col, val) => {
                  setExtraValues((prev) => ({ ...prev, [col]: val }));
                  setHasEditedForm(true);
                }}
                recordContext={{
                  ID: sessionProductionId,
                  production_id: sessionProductionId,
                  job_entry_uid: sessionProductionId,
                  Status: status,
                  SHIFT: shift,
                  Department: department,
                  Machine: machineId,
                  Operator: operatorId,
                  'Job Number': Number(jobNo),
                  'Product Code': selectedJob?.part_no,
                  Description: selectedJob?.des,
                  Unit: selectedJob?.unit || 'CTN',
                  Qty: totalProducedQtyRollup,
                  'Used Qty': parentSummaries['Used Qty'],
                }}
                viewId="VIEW-PRODUCTION-ENTRY"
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
                <Factory className="w-4 h-4" />
                Save & Commit Shift Production Entry ({sessionProductionId})
              </button>
            </form>
          </div>
        </div>

        {/* Right 6 Columns: Live Inline Pallets Grid (`production_fg_output`), Production Runs Table, & Shift Chat Room */}
        <div className="lg:col-span-6 flex flex-col gap-3">
          <div className="bg-white rounded-xl border border-slate-200/80 p-2.5 flex items-center justify-between">
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setRightPaneTab('PALLETS')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                  rightPaneTab === 'PALLETS'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                FG Output Pallets ({allPallets.length})
              </button>
              <button
                type="button"
                onClick={() => setRightPaneTab('RUNS')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                  rightPaneTab === 'RUNS'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Production Sessions ({productionEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setRightPaneTab('CHAT')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer flex items-center gap-1 ${
                  rightPaneTab === 'CHAT'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Shift Chat ({chatMessages.length})</span>
              </button>
            </div>
          </div>

          {rightPaneTab === 'PALLETS' && (
            <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Real-Time Finished Goods Pallets (production_fg_output)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Only <span className="font-mono font-bold text-emerald-700">CLOSED_FULL</span> pallets are visible to Warehouse FG Receipt. <span className="font-mono font-bold text-amber-700">OPEN_PARTIAL</span> pallets stay on the shop floor for shift continuation.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-2.5">Pallet ID / No</th>
                      <th className="py-2 px-2.5">Job & Product</th>
                      <th className="py-2 px-2.5">Boxes</th>
                      <th className="py-2 px-2.5 text-right">Produced</th>
                      <th className="py-2 px-2.5 text-right">Received</th>
                      <th className="py-2 px-2.5">Pallet Status</th>
                      <th className="py-2 px-2.5">WMS Intake</th>
                      <th className="py-2 px-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allPallets.map((plt) => {
                      const pStatus = plt.pallet_status || 'CLOSED_FULL';
                      const isPartial = pStatus === 'OPEN_PARTIAL';
                      return (
                        <tr
                          key={plt.pallet_id || plt.pallet_uid}
                          className={
                            plt.is_shift_contribution_only
                              ? 'bg-slate-50/70 text-slate-500'
                              : isPartial
                              ? 'bg-amber-50/40 hover:bg-amber-50/70'
                              : 'hover:bg-slate-50'
                          }
                        >
                          <td className="py-2 px-2.5">
                            <div className="font-mono font-bold text-slate-900">
                              {plt.Pallet_No}
                            </div>
                            <div className="font-mono text-[10px] text-slate-500">
                              {plt.pallet_id || plt.pallet_uid}
                            </div>
                          </td>
                          <td className="py-2 px-2.5">
                            <div className="font-mono font-bold text-blue-700">
                              #{plt['Job Number']} • {plt['Product Code']}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate max-w-[170px]">
                              {plt.Brand} — {plt.Description}
                            </div>
                          </td>
                          <td className="py-2 px-2.5 font-mono text-slate-700">
                            {plt.Box_From}–{plt.Box_To}
                          </td>
                          <td className="py-2 px-2.5 font-mono font-bold text-right text-slate-900">
                            {Number(plt.produced_qty).toLocaleString()} {plt.Unit}
                          </td>
                          <td className="py-2 px-2.5 font-mono text-right text-slate-700">
                            {Number(plt.received_qty).toLocaleString()} {plt.Unit}
                          </td>
                          <td className="py-2 px-2.5">
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${
                                isPartial
                                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                                  : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                              }`}
                            >
                              {pStatus}
                            </span>
                          </td>
                          <td className="py-2 px-2.5">
                            <span
                              className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${
                                plt.receipt_status === 'RECEIVED'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : plt.receipt_status === 'PARTIAL'
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {plt.is_shift_contribution_only ? 'SHIFT-CREDIT' : plt.receipt_status}
                            </span>
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            {isPartial && !plt.is_shift_contribution_only && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleFlipPartialToClosedFull(
                                    plt.pallet_id || plt.pallet_uid
                                  )
                                }
                                className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                              >
                                Close Full →
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {rightPaneTab === 'RUNS' && (
            <div className="flex-1 min-h-[460px] flex flex-col">
              <SyncedTable
                tableName="production_entry"
                dashboardId="production_entry"
                viewId="VIEW-PRODUCTION-ENTRY"
                title="Production Runs"
                side="PRODUCTION"
                rows={productionEntries as unknown as Array<Record<string, unknown>>}
                rowKey={(r) => String(r.ID)}
                onDeleteRow={(id) => deleteRecord('production_entry', id)}
                extraColumns={[
                  {
                    header: 'Status',
                    align: 'right',
                    render: (row) => (
                      <select
                        value={String(row.Status || 'RUNNING')}
                        onChange={(e) =>
                          updateProductionStatus(
                            String(row.ID),
                            e.target.value as ProductionEntryRow['Status']
                          )
                        }
                        className="text-[11px] font-bold px-2 py-1 rounded border bg-slate-50 text-slate-700 border-slate-200"
                      >
                        {statusOptions.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    ),
                  },
                ]}
              />
            </div>
          )}

          {rightPaneTab === 'CHAT' && (
            <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Shop-Floor & Warehouse Shift Communication (chat_messages)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Tag active <code className="font-mono">#job_no</code> and <code className="font-mono">@pallet_id</code> for shift handovers and forklift intake alerts
                  </p>
                </div>
              </div>

              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {chatMessages.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{m.sender}</span>
                      <span className="text-[10px] font-mono text-slate-400">{m.time}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-mono text-[10px] font-bold">
                        {m.jobTag}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 font-mono text-[10px] font-bold">
                        {m.palletTag}
                      </span>
                    </div>
                    <p className="text-slate-700">{m.text}</p>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={`Message floor regarding Job #${jobNo}...`}
                  className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!chatInput.trim()) return;
                    setChatMessages((prev) => [
                      {
                        id: `MSG-${Date.now()}`,
                        sender: `${operatorId} (${shift})`,
                        role: 'OPERATOR',
                        dept: String(department),
                        jobTag: `#${jobNo}`,
                        palletTag: currentJobPallets[0]?.pallet_uid || 'PLT-NEW',
                        text: chatInput.trim(),
                        time: new Date().toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        }),
                      },
                      ...prev,
                    ]);
                    setChatInput('');
                  }}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer"
                >
                  Send
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
