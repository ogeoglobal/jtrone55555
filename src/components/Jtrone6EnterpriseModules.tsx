import React, { useState, useMemo, useEffect } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Boxes,
  CheckCircle2,
  Clock,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  Filter,
  Factory,
  Layers,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Truck,
  Warehouse,
  Wrench,
  X,
} from 'lucide-react';
import { useErpData } from '../lib/supabase';
import {
  aggregateQuantitiesByUnitFamily,
  calculateDualUnitQuantities,
  calculatePalletReceiptTransition,
  calculateStockAndBinAging,
  classifyWarehouseBin,
  DEFAULT_AGING_THRESHOLDS,
  formatDualUnitBalance,
  normalizeBinCode,
  normalizeUnitFamily,
  type AgingThresholds,
  type ErpProductMasterRecord,
  type ProductionFgPalletRow,
  type StockLedgerEntry,
} from '../lib/erpEngine';
import {
  UniversalProductSelector,
  DualUnitQuantityInput,
  type SelectedProductSnapshot,
} from './UniversalProductSelector';
import { WarehouseRackSeatMap } from './WarehouseRackSeatMap';

// ============================================================================
// PERSISTENT COMMERCIAL, PALLET, AND QUALITY STATE (LOCAL + SERVER SYNCED)
// ============================================================================
export interface QuotationLineItem {
  lineId: string;
  category: string;
  jobTitle: string;
  productCode: string;
  brand: string;
  description: string;
  quantity: number;
  uom: string;
  price: number;
  currency: string;
  mockupStatus: 'PENDING' | 'IN_PROGRESS' | 'APPROVED' | 'REVISION_REQUIRED';
  salesFeedback: string;
  jobConfirmationStatus: 'PENDING' | 'CONFIRMED' | 'HOLD';
}

export interface QuotationRecord {
  quoteId: string;
  quoteNo: string;
  submittedDate: string;
  customerName: string;
  salesPerson: string;
  requestedBy: string;
  currency: string;
  status: 'DRAFT' | 'SUBMITTED' | 'FOLLOW_UP' | 'ACCEPTED' | 'REJECTED';
  followUpDueDate: string;
  mailSentStatus: 'NOT_SENT' | 'SENT';
  remarks: string;
  internalRemarks: string;
  items: QuotationLineItem[];
}

export interface MockupRequestRecord {
  mockupId: string;
  quoteId: string;
  quoteNo: string;
  quoteLineId: string;
  customerName: string;
  jobTitle: string;
  productDescription: string;
  versionNo: number;
  requestedDate: string;
  dueDate: string;
  responsiblePerson: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'SUBMITTED' | 'APPROVED' | 'REVISION_REQUIRED';
  salesFeedback: string;
  customerFeedback: string;
  attachmentName: string;
  revisionNotes: string;
}

export interface SalesOrderRecord {
  soId: string;
  soNumber: string;
  externalErpId: string;
  quoteNo: string;
  quoteLineId: string;
  mockupId: string;
  customerName: string;
  productCode: string;
  brand: string;
  description: string;
  orderedQty: number;
  unit: string;
  promisedDate: string;
  syncStatus: 'SYNCED' | 'PENDING_REVIEW';
  status: 'OPEN' | 'IN_PRODUCTION' | 'DISPATCHED';
}

export interface QualityInspectionRecord {
  inspectionId: string;
  stage: 'INCOMING' | 'IN_PROCESS' | 'FINISHED_GOODS';
  referenceNo: string;
  jobNumber: string;
  productCode: string;
  brand: string;
  description: string;
  batchOrPallet: string;
  inspectedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  quarantinedQty: number;
  unit: string;
  defectType: string;
  decision: 'ACCEPTED' | 'REJECTED' | 'QUARANTINE_HOLD';
  correctiveAction: string;
  inspector: string;
  timestamp: string;
}

const ENTERPRISE_STORAGE_KEY = 'jtrone6_lite_enterprise_records_v1';

function loadEnterpriseRecords() {
  try {
    const raw = localStorage.getItem(ENTERPRISE_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return null;
}

function getDefaultEnterpriseRecords() {
  const saved = loadEnterpriseRecords();
  if (saved) return saved;
  return {
    quotations: [
      {
        quoteId: 'QT-1001',
        quoteNo: 'QT-2026-0101',
        submittedDate: '2026-10-20',
        customerName: 'SEVEN EMIRATES SUPERMARKET',
        salesPerson: 'ZIYARD',
        requestedBy: 'MAWJAN PROCUREMENT',
        currency: 'AED',
        status: 'ACCEPTED',
        followUpDueDate: '2026-10-29',
        mailSentStatus: 'NOT_SENT',
        remarks: 'Custom printed paper bag order for Mawjan & Transf series',
        internalRemarks: 'Approved artwork v2 linked to Job #180720',
        items: [
          {
            lineId: 'QL-1',
            category: 'PAPER BAG',
            jobTitle: 'SEVEN PB MAWJAN WTH 30X18X33.5CM',
            productCode: '02PCBWTH301833MAWJAN',
            brand: 'MAWJAN',
            description: 'SEVEN PB MAWJAN WTH 30X18X33.5CM 250PCS',
            quantity: 500,
            uom: 'PCS',
            price: 0.45,
            currency: 'AED',
            mockupStatus: 'APPROVED',
            salesFeedback: 'Customer approved Pantone spot color proof',
            jobConfirmationStatus: 'CONFIRMED',
          },
          {
            lineId: 'QL-2',
            category: 'PAPER BAG',
            jobTitle: 'SEVEN PB TRANSF WHT TH 30X18X33.5CM',
            productCode: '02PCBWTH301833TRANSF',
            brand: 'HOTPACK',
            description: 'SEVEN PB TRANSF WHT TH 30X18X33.5CM 250P',
            quantity: 500,
            uom: 'PCS',
            price: 0.42,
            currency: 'AED',
            mockupStatus: 'APPROVED',
            salesFeedback: 'Ready for production',
            jobConfirmationStatus: 'CONFIRMED',
          },
        ],
      },
      {
        quoteId: 'QT-1002',
        quoteNo: 'QT-2026-0102',
        submittedDate: '2026-10-22',
        customerName: 'LOST BREAD BAKERY LLC',
        salesPerson: 'ZIYARD',
        requestedBy: 'LOST BREAD OPS',
        currency: 'AED',
        status: 'FOLLOW_UP',
        followUpDueDate: '2026-10-30',
        mailSentStatus: 'NOT_SENT',
        remarks: 'Printed brown napkin replenishment',
        internalRemarks: 'Matches Product_ID #1 in product_master',
        items: [
          {
            lineId: 'QL-3',
            category: 'TISSUE & NAPKIN',
            jobTitle: 'LOST BREAD BROWN NAPKIN 33X33CM',
            productCode: '01PN3333LOSTBD',
            brand: 'LOSTBD',
            description: 'LOST BREAD BROWN NAPKIN 33X33CM-50X40PKT',
            quantity: 2000,
            uom: 'NOS',
            price: 0.08,
            currency: 'AED',
            mockupStatus: 'APPROVED',
            salesFeedback: 'Standard repeat print die',
            jobConfirmationStatus: 'CONFIRMED',
          },
        ],
      },
    ] as QuotationRecord[],
    mockups: [
      {
        mockupId: 'MK-2001',
        quoteId: 'QT-1001',
        quoteNo: 'QT-2026-0101',
        quoteLineId: 'QL-1',
        customerName: 'SEVEN EMIRATES SUPERMARKET',
        jobTitle: 'SEVEN PB MAWJAN WTH 30X18X33.5CM',
        productDescription: 'SEVEN PB MAWJAN WTH 30X18X33.5CM 250PCS',
        versionNo: 2,
        requestedDate: '2026-10-20',
        dueDate: '2026-10-22',
        responsiblePerson: 'DESIGN-STUDIO-DXB',
        status: 'APPROVED',
        salesFeedback: 'Logo centered, handle reinforcement confirmed',
        customerFeedback: 'Approved for mass run',
        attachmentName: 'MAWJAN_30X18X33_AW_V2.pdf',
        revisionNotes: 'Adjusted gusset bleed by 2mm',
      },
    ] as MockupRequestRecord[],
    salesOrders: [
      {
        soId: 'SO-3001',
        soNumber: 'SO-DXB-88410',
        externalErpId: 'ERP-SO-180720',
        quoteNo: 'QT-2026-0101',
        quoteLineId: 'QL-1',
        mockupId: 'MK-2001',
        customerName: 'SEVEN EMIRATES SUPERMARKET',
        productCode: '02PCBWTH301833MAWJAN',
        brand: 'MAWJAN',
        description: 'SEVEN PB MAWJAN WTH 30X18X33.5CM 250PCS',
        orderedQty: 500,
        unit: 'PCS',
        promisedDate: '2026-10-28',
        syncStatus: 'SYNCED',
        status: 'DISPATCHED',
      },
      {
        soId: 'SO-3002',
        soNumber: 'SO-DXB-88411',
        externalErpId: 'ERP-SO-180717',
        quoteNo: 'QT-2026-0101',
        quoteLineId: 'QL-2',
        mockupId: 'MK-2001',
        customerName: 'PRO SOURCE TRADING',
        productCode: '02PCBBTH10513PROSOU',
        brand: 'PROSOU',
        description: 'PRO SOURCE KFT PB TH 10X5X13-250PCS',
        orderedQty: 400,
        unit: 'PCS',
        promisedDate: '2026-10-29',
        syncStatus: 'SYNCED',
        status: 'IN_PRODUCTION',
      },
    ] as SalesOrderRecord[],
    pallets: [
      {
        pallet_uid: 'PLT-180720-01',
        production_id: '268cb3d0',
        'Job Number': 180720,
        Product_ID: 6,
        'Product Code': '02PCBWTH301833MAWJAN',
        Brand: 'MAWJAN',
        Description: 'SEVEN PB MAWJAN WTH 30X18X33.5CM 250PCS',
        Machine: 'STCRDT02',
        Department: 'STRAW',
        Pallet_No: 'PLT-01',
        Box_From: 1,
        Box_To: 2,
        Unit: 'PCS',
        Base_Unit: 'PCS',
        Secondary_Unit: 'CTN',
        Conversion_Factor: 250,
        produced_qty: 500,
        produced_base_qty: 500,
        received_qty: 500,
        variation_qty: 0,
        receipt_status: 'RECEIVED',
        pallet_label: 'PLT-01 | Boxes 1-2 | Job #180720 | 02PCBWTH301833MAWJAN | Rem: 0 PCS | RECEIVED',
        Operator: 'HPUQ0046',
        Timestamp: '2026-10-26T00:14:52+00:00',
      },
      {
        pallet_uid: 'PLT-180657-01',
        production_id: '43edfb0a',
        'Job Number': 180657,
        Product_ID: 10,
        'Product Code': 'MC1500L',
        Brand: 'HOTPACK',
        Description: 'MIC REC CONT LID 1500ML 1X250PCS',
        Machine: 'CFJS02',
        Department: 'ALUMINIUM & CLING FILM',
        Pallet_No: 'PLT-MC-01',
        Box_From: 1,
        Box_To: 20,
        Unit: 'CTN',
        Base_Unit: 'PCS',
        Secondary_Unit: 'CTN',
        Conversion_Factor: 250,
        produced_qty: 500,
        produced_base_qty: 125000,
        received_qty: 200,
        variation_qty: 300,
        receipt_status: 'PARTIAL',
        pallet_label: 'PLT-MC-01 | Boxes 1-20 | Job #180657 | MC1500L | Rem: 300 CTN | PARTIAL',
        Operator: 'HPD20394',
        Timestamp: '2026-10-21T20:53:04+00:00',
      },
    ] as ProductionFgPalletRow[],
    inspections: [
      {
        inspectionId: 'QI-901',
        stage: 'INCOMING',
        referenceNo: '1a3d7649',
        jobNumber: '—',
        productCode: '02PBBFH321638CFUAE',
        brand: 'CARRE4',
        description: 'CARRE4(UAE)-PAPER BAG 32X16X38.5CM-1X250',
        batchOrPallet: 'SFKJDSKHS',
        inspectedQty: 30,
        acceptedQty: 30,
        rejectedQty: 0,
        quarantinedQty: 0,
        unit: 'CTN',
        defectType: 'NONE',
        decision: 'ACCEPTED',
        correctiveAction: 'Released to Bin G1AO1002',
        inspector: 'PUSHPA',
        timestamp: '2026-08-18T21:55:00Z',
      },
      {
        inspectionId: 'QI-902',
        stage: 'FINISHED_GOODS',
        referenceNo: '3564d8ef',
        jobNumber: '180717',
        productCode: '02PCBBTH10513PROSOU',
        brand: 'PROSOU',
        description: 'PRO SOURCE KFT PB TH 10X5X13-250PCS',
        batchOrPallet: 'BC-EW',
        inspectedQty: 400,
        acceptedQty: 400,
        rejectedQty: 0,
        quarantinedQty: 0,
        unit: 'PCS',
        defectType: 'NONE',
        decision: 'ACCEPTED',
        correctiveAction: 'Approved for GFG Staging & Dispatch',
        inspector: 'PHURBA',
        timestamp: '2026-10-26T00:25:00Z',
      },
    ] as QualityInspectionRecord[],
  };
}

// ============================================================================
// 1. EXECUTIVE DASHBOARD & POWER BI-STYLE ANALYTICS HUB (SECTIONS 7 & 8)
// ============================================================================
export const ExecutiveAnalyticsHub: React.FC<{
  initialTab?: 'OVERVIEW' | 'PRODUCTION' | 'CONSUMPTION' | 'AGING' | 'DISPATCH' | 'QUALITY' | 'BIN_MAP';
  onNavigateModule?: (mod: string) => void;
}> = ({ initialTab = 'OVERVIEW', onNavigateModule }) => {
  const {
    wms,
    wip,
    gfg,
    rackMaster,
    binTransfers,
    materialIssues,
    productionEntries,
    productionRmConsumptions,
    jobReceipts,
    gfgDispatch,
    loadingMaster,
    productMaster,
  } = useErpData();

  const normalizedInitialTab = initialTab === ('EXECUTIVE' as any) ? 'OVERVIEW' : initialTab || 'OVERVIEW';
  const [activeTab, setActiveTab] = useState(normalizedInitialTab);
  const [dateFilter, setDateFilter] = useState<'ALL' | 'TODAY' | 'WEEK' | 'MONTH'>('ALL');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [machineFilter, setMachineFilter] = useState<string>('ALL');
  const [brandFilter, setBrandFilter] = useState<string>('ALL');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedBinDrawer, setSelectedBinDrawer] = useState<string | null>(null);
  const [agingThresholds, setAgingThresholds] = useState<AgingThresholds>(DEFAULT_AGING_THRESHOLDS);

  useEffect(() => {
    setActiveTab(initialTab === ('EXECUTIVE' as any) ? 'OVERVIEW' : initialTab || 'OVERVIEW');
  }, [initialTab]);

  const catalog: ErpProductMasterRecord[] = useMemo(
    () =>
      productMaster.map((p, idx) => ({
        Product_ID: p.Product_ID || idx + 1,
        'Product Code': p['Product Code'],
        PRODUCT_CODE: p['Product Code'],
        suppl: p.suppl || p.Brand || 'HOTPACK',
        Brand: p.Brand || p.suppl || 'HOTPACK',
        des: p.des || p.Description || p['Product Code'],
        Description: p.Description || p.des || p['Product Code'],
        unit: p.unit || p.UNIT || 'PCS',
        UNIT: p.UNIT || p.unit || 'PCS',
        df_unit: p.df_unit || null,
        deffr: Number(p.deffr || 1),
        product_group: p.product_group || p.dept || 'PAPER BAG',
        SEARCH_LABEL: p.SEARCH_LABEL || `${p['Product Code']} | ${p.Brand} | ${p.Description}`,
      })),
    [productMaster]
  );

  const productGroupByCode = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of catalog) {
      m.set(p['Product Code'].toUpperCase(), p.product_group || 'PAPER BAG');
    }
    return m;
  }, [catalog]);

  // Filter helpers
  const matchesFilters = (item: {
    code?: string;
    brand?: string;
    dept?: string;
    machine?: string;
    timestamp?: string;
  }) => {
    const code = String(item.code || '').toUpperCase();
    const brand = String(item.brand || '').toUpperCase();
    const dept = String(item.dept || '').toUpperCase();
    const machine = String(item.machine || '').toUpperCase();
    const grp = (productGroupByCode.get(code) || 'PAPER BAG').toUpperCase();

    if (deptFilter !== 'ALL' && dept !== deptFilter.toUpperCase()) return false;
    if (machineFilter !== 'ALL' && machine !== machineFilter.toUpperCase()) return false;
    if (brandFilter !== 'ALL' && brand !== brandFilter.toUpperCase()) return false;
    if (groupFilter !== 'ALL' && grp !== groupFilter.toUpperCase()) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toUpperCase();
      if (!code.includes(q) && !brand.includes(q) && !dept.includes(q) && !machine.includes(q)) {
        return false;
      }
    }
    if (dateFilter !== 'ALL' && item.timestamp) {
      const ts = Date.parse(item.timestamp);
      if (!Number.isNaN(ts)) {
        const now = Date.now();
        const diffDays = (now - ts) / (1000 * 60 * 60 * 24);
        if (dateFilter === 'TODAY' && diffDays > 1.5) return false;
        if (dateFilter === 'WEEK' && diffDays > 7) return false;
        if (dateFilter === 'MONTH' && diffDays > 31) return false;
      }
    }
    return true;
  };

  // Unit-Normalized Stock & Production Aggregations (Never mixing incompatible units!)
  const wmsUnitTotals = useMemo(
    () =>
      aggregateQuantitiesByUnitFamily(
        wms.filter((w) =>
          matchesFilters({
            code: w.PRODUCT_CODE,
            brand: w.Brand,
            timestamp: w.Timestamp,
          })
        ),
        (w) => Number(w.Balance_QTY || 0),
        (w) => w.UNIT
      ),
    [wms, deptFilter, machineFilter, brandFilter, groupFilter, searchQuery, dateFilter]
  );

  const wipUnitTotals = useMemo(
    () =>
      aggregateQuantitiesByUnitFamily(
        wip.filter((w) =>
          matchesFilters({
            code: w.PRODUCT_CODE,
            brand: w.Brand,
            timestamp: w.Timestamp,
          })
        ),
        (w) => Number(w.Balance_QTY || 0),
        (w) => w.UNIT
      ),
    [wip, deptFilter, machineFilter, brandFilter, groupFilter, searchQuery, dateFilter]
  );

  const gfgPositiveRows = useMemo(
    () =>
      gfg.filter(
        (g) =>
          Number(g.BALANCE ?? g.Balance_QTY ?? 0) > 0 &&
          matchesFilters({
            code: g['Product Code'],
            brand: g.Brand || 'HOTPACK',
          })
      ),
    [gfg, deptFilter, machineFilter, brandFilter, groupFilter, searchQuery, dateFilter]
  );

  const gfgAnomalyRows = useMemo(
    () => gfg.filter((g) => Number(g.BALANCE ?? g.Balance_QTY ?? 0) < 0),
    [gfg]
  );

  const gfgUnitTotals = useMemo(
    () =>
      aggregateQuantitiesByUnitFamily(
        gfgPositiveRows,
        (g) => Number(g.BALANCE ?? g.Balance_QTY ?? 0),
        (g) => g.UNIT
      ),
    [gfgPositiveRows]
  );

  const filteredProdEntries = useMemo(
    () =>
      productionEntries.filter((pe) =>
        matchesFilters({
          code: pe['Product Code'],
          brand: pe['RM Supplier'] || 'HOTPACK',
          dept: pe.Department,
          machine: pe.Machine,
          timestamp: pe.Timestamp || pe['Production Date'],
        })
      ),
    [productionEntries, deptFilter, machineFilter, brandFilter, groupFilter, searchQuery, dateFilter]
  );

  const prodOutputUnitTotals = useMemo(
    () =>
      aggregateQuantitiesByUnitFamily(
        filteredProdEntries,
        (pe) => Number(pe.Qty || 0),
        (pe) => pe.Unit
      ),
    [filteredProdEntries]
  );

  // Bin Map Occupancy Calculations from real racm_master (230 bins) + wms
  const binOccupancyMap = useMemo(() => {
    const map = new Map<
      string,
      {
        binCode: string;
        area: string;
        activeBatches: typeof wms;
        totalItemsCount: number;
      }
    >();

    for (const r of rackMaster) {
      const code = normalizeBinCode(r['RACK ID'] || r.BIN || r.RACK_ID);
      if (!code) continue;
      map.set(code, {
        binCode: code,
        area: r.Area || code.slice(0, 4),
        activeBatches: [],
        totalItemsCount: 0,
      });
    }

    for (const w of wms) {
      const code = normalizeBinCode(w.BIN || w.RACK_ID);
      if (!code) continue;
      const entry = map.get(code) || {
        binCode: code,
        area: code.slice(0, 4),
        activeBatches: [],
        totalItemsCount: 0,
      };
      if (Number(w.Balance_QTY || 0) > 0) {
        entry.activeBatches.push(w);
        entry.totalItemsCount += 1;
      }
      map.set(code, entry);
    }

    return Array.from(map.values());
  }, [rackMaster, wms]);

  const occupiedBinsCount = useMemo(
    () => binOccupancyMap.filter((b) => b.activeBatches.length > 0).length,
    [binOccupancyMap]
  );

  const multiBatchBinsCount = useMemo(
    () => binOccupancyMap.filter((b) => b.activeBatches.length > 1).length,
    [binOccupancyMap]
  );

  // Stock & Bin Aging Records
  const agingRecords = useMemo(() => {
    return wms.map((w) => {
      const normBin = normalizeBinCode(w.BIN || w.RACK_ID);
      // Find latest bin transfer into this bin for this product/stock_uid
      const lastTransfer = binTransfers.find(
        (bt) =>
          bt.bin_stock_uid === w.wms_uid ||
          bt.stock_uid === w.wms_uid ||
          (normalizeBinCode(bt.To_Location) === normBin &&
            bt['Product Code'] === w.PRODUCT_CODE)
      );
      const aging = calculateStockAndBinAging({
        originalReceiptTimestamp: w.Timestamp || '2026-10-01T00:00:00Z',
        currentBinPlacementTimestamp: lastTransfer?.TIMESTAMP || w.Timestamp,
        thresholds: agingThresholds,
      });
      const prod = catalog.find((p) => p['Product Code'] === w.PRODUCT_CODE);
      const dual = formatDualUnitBalance(Number(w.Balance_QTY || 0), w.UNIT, prod);
      return {
        wms_uid: w.wms_uid,
        productCode: w.PRODUCT_CODE,
        brand: w.Brand || 'HOTPACK',
        description: w.Description || w.PRODUCT_CODE,
        productGroup: prod?.product_group || 'PAPER BAG',
        bin: normBin,
        batchNo: w.Batch_No || '—',
        receiptTimestamp: w.Timestamp,
        binPlacementTimestamp: lastTransfer?.TIMESTAMP || w.Timestamp,
        balanceQty: Number(w.Balance_QTY || 0),
        unit: w.UNIT,
        dualFormatted: dual.formatted,
        ...aging,
      };
    });
  }, [wms, binTransfers, catalog, agingThresholds]);

  const uniqueDepartments = useMemo(
    () =>
      Array.from(
        new Set(
          productionEntries
            .map((p) => String(p.Department || '').trim().toUpperCase())
            .filter(Boolean)
        )
      ),
    [productionEntries]
  );

  const uniqueMachines = useMemo(
    () =>
      Array.from(
        new Set(
          productionEntries
            .map((p) => String(p.Machine || '').trim().toUpperCase())
            .filter(Boolean)
        )
      ),
    [productionEntries]
  );

  const uniqueBrands = useMemo(
    () =>
      Array.from(
        new Set(
          catalog.map((p) => String(p.Brand || '').trim().toUpperCase()).filter(Boolean)
        )
      ),
    [catalog]
  );

  const uniqueGroups = useMemo(
    () =>
      Array.from(
        new Set(
          catalog
            .map((p) => String(p.product_group || '').trim().toUpperCase())
            .filter(Boolean)
        )
      ),
    [catalog]
  );

  const runningJobs = useMemo(
    () =>
      filteredProdEntries.filter(
        (p) => String(p.Status || '').toUpperCase().includes('RUN')
      ),
    [filteredProdEntries]
  );

  const completedJobs = useMemo(
    () =>
      filteredProdEntries.filter(
        (p) => String(p.Status || '').toUpperCase() === 'COMPLETED'
      ),
    [filteredProdEntries]
  );

  const breakdownJobs = useMemo(
    () =>
      filteredProdEntries.filter(
        (p) => String(p.Status || '').toUpperCase() === 'BREAKDOWN'
      ),
    [filteredProdEntries]
  );

  const selectedBinInfo = useMemo(
    () =>
      selectedBinDrawer
        ? binOccupancyMap.find((b) => b.binCode === selectedBinDrawer) || null
        : null,
    [selectedBinDrawer, binOccupancyMap]
  );

  return (
    <div className="space-y-4">
      {/* Compact Global Filter & Sub-Navigation Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {[
              { id: 'OVERVIEW', label: 'Executive Overview' },
              { id: 'PRODUCTION', label: 'Production Analytics' },
              { id: 'CONSUMPTION', label: 'Material Consumption' },
              { id: 'AGING', label: 'Aging & Pallet Space' },
              { id: 'BIN_MAP', label: `Warehouse Bin Map (${binOccupancyMap.length})` },
              { id: 'DISPATCH', label: 'Dispatch Analytics' },
              { id: 'QUALITY', label: 'Quality Analytics' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-2.5 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded border border-slate-200">
            {(['ALL', 'TODAY', 'WEEK', 'MONTH'] as const).map((df) => (
              <button
                key={df}
                type="button"
                onClick={() => setDateFilter(df)}
                className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  dateFilter === df
                    ? 'bg-white text-blue-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {df === 'ALL' ? 'All Dates' : df === 'TODAY' ? 'Today' : df === 'WEEK' ? 'This Week' : 'This Month'}
              </button>
            ))}
          </div>
        </div>

        {/* Multi-Dimensional Filter Row */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2 border-t border-slate-100">
          <div className="relative sm:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter Code, Brand, Machine, Job, Bin..."
              className="w-full pl-8 pr-2.5 py-1 text-xs bg-slate-50 border border-slate-300 rounded text-slate-900"
            />
          </div>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-2 py-1 text-xs bg-slate-50 border border-slate-300 rounded text-slate-800 font-medium"
          >
            <option value="ALL">All Departments ({uniqueDepartments.length})</option>
            {uniqueDepartments.map((d) => (
              <option key={d} value={d}>
                Dept: {d}
              </option>
            ))}
          </select>

          <select
            value={machineFilter}
            onChange={(e) => setMachineFilter(e.target.value)}
            className="px-2 py-1 text-xs bg-slate-50 border border-slate-300 rounded text-slate-800 font-medium"
          >
            <option value="ALL">All Machines ({uniqueMachines.length})</option>
            {uniqueMachines.map((m) => (
              <option key={m} value={m}>
                Machine: {m}
              </option>
            ))}
          </select>

          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="px-2 py-1 text-xs bg-slate-50 border border-slate-300 rounded text-slate-800 font-medium"
          >
            <option value="ALL">All Brands ({uniqueBrands.length})</option>
            {uniqueBrands.map((b) => (
              <option key={b} value={b}>
                Brand: {b}
              </option>
            ))}
          </select>

          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="px-2 py-1 text-xs bg-slate-50 border border-slate-300 rounded text-slate-800 font-medium"
          >
            <option value="ALL">All Product Groups ({uniqueGroups.length})</option>
            {uniqueGroups.map((g) => (
              <option key={g} value={g}>
                Group: {g}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Top 8 Unit-Safe Live Operational KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            1. RM Warehouse Stock
          </div>
          <div className="mt-1 space-y-0.5">
            {wmsUnitTotals.length === 0 ? (
              <div className="text-sm font-bold text-slate-900">0 Active</div>
            ) : (
              wmsUnitTotals.map((t) => (
                <div key={t.unitLabel} className="text-xs font-mono font-bold text-slate-900">
                  {t.totalQuantity.toLocaleString()}{' '}
                  <span className="text-blue-700">{t.unitLabel}</span>
                </div>
              ))
            )}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">{wms.length} total batches in WMS</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            2. WIP Floor Stock
          </div>
          <div className="mt-1 space-y-0.5">
            {wipUnitTotals.length === 0 ? (
              <div className="text-sm font-bold text-slate-900">0 Active</div>
            ) : (
              wipUnitTotals.map((t) => (
                <div key={t.unitLabel} className="text-xs font-mono font-bold text-slate-900">
                  {t.totalQuantity.toLocaleString()}{' '}
                  <span className="text-amber-700">{t.unitLabel}</span>
                </div>
              ))
            )}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {wip.filter((w) => Number(w.Balance_QTY) > 0).length} active WIP batches
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            3. Finished Goods (GFG)
          </div>
          <div className="mt-1 space-y-0.5">
            {gfgUnitTotals.length === 0 ? (
              <div className="text-sm font-bold text-slate-900">0 Active</div>
            ) : (
              gfgUnitTotals.map((t) => (
                <div key={t.unitLabel} className="text-xs font-mono font-bold text-slate-900">
                  {t.totalQuantity.toLocaleString()}{' '}
                  <span className="text-emerald-700">{t.unitLabel}</span>
                </div>
              ))
            )}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {gfgPositiveRows.length} available lots
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            4. Production Output
          </div>
          <div className="mt-1 space-y-0.5">
            {prodOutputUnitTotals.map((t) => (
              <div key={t.unitLabel} className="text-xs font-mono font-bold text-slate-900">
                {t.totalQuantity.toLocaleString()}{' '}
                <span className="text-indigo-700">{t.unitLabel}</span>
              </div>
            ))}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            Separated by unit family
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            5. Running Jobs
          </div>
          <div className="text-lg font-mono font-bold text-emerald-700 mt-1">
            {runningJobs.length}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {completedJobs.length} completed • {breakdownJobs.length} breakdown
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            6. FG Receipts Logged
          </div>
          <div className="text-lg font-mono font-bold text-blue-700 mt-1">
            {jobReceipts.length}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            Verified warehouse receipts
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            7. Bin Occupancy
          </div>
          <div className="text-lg font-mono font-bold text-slate-900 mt-1">
            {occupiedBinsCount} <span className="text-xs font-normal text-slate-500">/ {binOccupancyMap.length}</span>
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {binOccupancyMap.length - occupiedBinsCount} free bins available
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            8. Dispatches & Loads
          </div>
          <div className="text-lg font-mono font-bold text-slate-900 mt-1">
            {gfgDispatch.length}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {loadingMaster.length} vehicles in loading_master
          </div>
        </div>
      </div>

      {/* Historical Data Integrity Notice if negative GFG balance exists in Supabase */}
      {gfgAnomalyRows.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Historical Data Audit Alert:</strong> {gfgAnomalyRows.length} historical record in{' '}
              <code className="font-mono font-bold">public."GFG"</code> (
              {gfgAnomalyRows.map((r) => `${r['Product Code']} [${r.GFG_UID}: Bal ${r.BALANCE}]`).join(', ')})
              has a negative balance from an earlier unvalidated transfer. It is excluded from positive stock totals and preserved for audit reconciliation.
            </span>
          </div>
        </div>
      )}

      {/* TAB 1: EXECUTIVE OVERVIEW & LIVE MACHINE MONITORING */}
      {activeTab === 'OVERVIEW' && (
        <div className="space-y-4">
          {/* Interactive Visual Charts Row (Production Output Analyzer + G1 Main Rack vs Multi-Item Bin Areas + Stock Aging) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4" data-testid="executive-overview-charts">
            {/* Chart 1: Production Output by Department (PCS/NOS Normalized) */}
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5 text-blue-600" />
                    <span>Department Output Chart</span>
                  </h3>
                  <p className="text-[10px] text-slate-500">
                    Unit-safe breakdown by manufacturing department
                  </p>
                </div>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                  PCS/NOS & CTN
                </span>
              </div>
              <div className="space-y-2 pt-1">
                {uniqueDepartments.map((dept) => {
                  const deptRows = filteredProdEntries.filter(
                    (pe) => String(pe.Department || '').toUpperCase() === dept
                  );
                  const totalQty = deptRows.reduce((s, r) => s + (Number(r.Qty) || 0), 0);
                  const maxDeptQty = Math.max(
                    1,
                    ...uniqueDepartments.map((d) =>
                      filteredProdEntries
                        .filter((pe) => String(pe.Department || '').toUpperCase() === d)
                        .reduce((s, r) => s + (Number(r.Qty) || 0), 0)
                    )
                  );
                  const pct = Math.max(6, Math.round((totalQty / maxDeptQty) * 100));
                  const unitStr = String(deptRows[0]?.Unit || 'PCS').toUpperCase();
                  return (
                    <div key={dept} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-800">{dept}</span>
                        <span className="font-mono font-bold text-slate-900">
                          {totalQty.toLocaleString()} <span className="text-blue-600">{unitStr}</span>
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 rounded-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Chart 2: Warehouse Bin Architecture (G1 Main Warehouse Racks vs Created Multi-Item Bin Areas) */}
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs flex flex-col justify-between space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <Warehouse className="w-3.5 h-3.5 text-emerald-600" />
                    <span>G1 Main Racks vs Multi-Item Bin Areas</span>
                  </h3>
                  <p className="text-[10px] text-slate-500">
                    G1* = Main Warehouse Rack • Others = Multi-Item Bin Areas
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('BIN_MAP')}
                  className="text-[10px] font-bold px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-amber-400 cursor-pointer shrink-0"
                >
                  Open Seat Map →
                </button>
              </div>
              {(() => {
                const g1Bins = binOccupancyMap.filter(
                  (b) => classifyWarehouseBin(b.binCode).isMainWarehouseG1
                );
                const multiAreaBins = binOccupancyMap.filter(
                  (b) => !classifyWarehouseBin(b.binCode).isMainWarehouseG1
                );
                const g1Occ = g1Bins.filter((b) => b.activeBatches.length > 0).length;
                const multiOcc = multiAreaBins.filter((b) => b.activeBatches.length > 0).length;
                return (
                  <div className="space-y-2.5 pt-1 text-xs">
                    <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-950">
                          G1* Main Warehouse Racks
                        </span>
                        <span className="font-mono font-bold text-emerald-800">
                          {g1Occ} / {g1Bins.length} Occupied
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-emerald-200/70 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 rounded-full"
                          style={{
                            width: `${Math.max(8, Math.round((g1Occ / Math.max(1, g1Bins.length)) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-blue-50/70 border border-blue-200 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-blue-950">
                          Created Multi-Item Bin Areas (MA–MN, OUT, WIP)
                        </span>
                        <span className="font-mono font-bold text-blue-800">
                          {multiOcc} / {multiAreaBins.length} Active
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-blue-200/70 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 rounded-full"
                          style={{
                            width: `${Math.max(8, Math.round((multiOcc / Math.max(1, multiAreaBins.length)) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Chart 3: Stock Aging Distribution & Machine Status Chart */}
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Stock Aging & Machine Health</span>
                  </h3>
                  <p className="text-[10px] text-slate-500">
                    Active WMS lots by aging bucket & shop-floor machine state
                  </p>
                </div>
              </div>
              {(() => {
                const buckets = ['0-7 Days', '8-30 Days', '31-90 Days', '90+ Days'];
                const counts = buckets.map(
                  (b) => agingRecords.filter((ar) => ar.stockAgingCategory === b).length
                );
                const maxC = Math.max(1, ...counts);
                return (
                  <div className="space-y-2 pt-1">
                    {buckets.map((b, i) => (
                      <div key={b} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-slate-700">{b}</span>
                          <span className="font-mono font-bold text-slate-900">
                            {counts[i]} batches
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              i === 0
                                ? 'bg-emerald-500'
                                : i === 1
                                ? 'bg-blue-500'
                                : i === 2
                                ? 'bg-amber-500'
                                : 'bg-red-500'
                            }`}
                            style={{ width: `${Math.max(4, Math.round((counts[i] / maxC) * 100))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Live Machine & Shop-Floor Monitoring Panel (Section 8C & 14B) */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Factory className="w-4 h-4 text-blue-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Live Machine & Shop-Floor Execution Monitor ({filteredProdEntries.length} Sessions)
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                {runningJobs.length} Running Now
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-2.5">Machine</th>
                    <th className="py-2 px-2.5">Department</th>
                    <th className="py-2 px-2.5">Job No</th>
                    <th className="py-2 px-2.5">Product Code</th>
                    <th className="py-2 px-2.5">Supplier/Brand</th>
                    <th className="py-2 px-2.5">Description</th>
                    <th className="py-2 px-2.5">Operator</th>
                    <th className="py-2 px-2.5 text-right">Output</th>
                    <th className="py-2 px-2.5">Unit</th>
                    <th className="py-2 px-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProdEntries.map((pe) => {
                    const st = String(pe.Status || 'RUNNING').toUpperCase();
                    const isRun = st.includes('RUN');
                    const isBreak = st.includes('BREAK');
                    return (
                      <tr key={pe.ID} className="hover:bg-slate-50">
                        <td className="py-2 px-2.5 font-mono font-bold text-slate-900">
                          {pe.Machine || '—'}
                        </td>
                        <td className="py-2 px-2.5 text-slate-700 font-medium">
                          {String(pe.Department || '—').toUpperCase()}
                        </td>
                        <td className="py-2 px-2.5 font-mono font-semibold text-blue-700">
                          #{pe['Job Number']}
                        </td>
                        <td className="py-2 px-2.5 font-mono font-semibold text-slate-900">
                          {pe['Product Code']}
                        </td>
                        <td className="py-2 px-2.5">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700">
                            {pe['RM Supplier'] || 'HOTPACK'}
                          </span>
                        </td>
                        <td className="py-2 px-2.5 text-slate-600 truncate max-w-[180px]" title={pe.Description}>
                          {pe.Description}
                        </td>
                        <td className="py-2 px-2.5 font-mono text-slate-700">
                          {pe.Operator || '—'}
                        </td>
                        <td className="py-2 px-2.5 font-mono font-bold text-right text-slate-900">
                          {Number(pe.Qty || 0).toLocaleString()}
                        </td>
                        <td className="py-2 px-2.5 font-mono text-slate-600">
                          {String(pe.Unit || 'PCS').toUpperCase()}
                        </td>
                        <td className="py-2 px-2.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              isRun
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : isBreak
                                ? 'bg-red-100 text-red-800 border border-red-300'
                                : 'bg-slate-100 text-slate-700 border border-slate-300'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isRun ? 'bg-emerald-600' : isBreak ? 'bg-red-600' : 'bg-slate-500'
                              }`}
                            />
                            {isRun ? 'RUNNING' : st}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pending Operational Actions & Unit-Safe Summary (Section 8G) */}
          <div className="bg-white border border-slate-200 rounded-lg shadow-2xs p-3.5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5 border-b border-slate-100 pb-2">
              <ClipboardCheck className="w-4 h-4 text-blue-600" />
              Pending Floor Actions & Live Stock Queues
            </h3>

            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded border border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">Active Running Production Jobs</div>
                  <div className="text-[11px] text-slate-500">
                    Machines: {runningJobs.map((j) => j.Machine).join(', ') || 'None'}
                  </div>
                </div>
                <span className="px-2 py-1 rounded bg-emerald-600 text-white font-mono font-bold">
                  {runningJobs.length}
                </span>
              </div>

              <div className="p-2.5 rounded border border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">Available WIP Batches on Floor</div>
                  <div className="text-[11px] text-slate-500">
                    Bins: WIPPBPRNT, WIPPBCUR, WIPCLF
                  </div>
                </div>
                <span className="px-2 py-1 rounded bg-amber-600 text-white font-mono font-bold">
                  {wip.filter((w) => Number(w.Balance_QTY) > 0).length}
                </span>
              </div>

              <div className="p-2.5 rounded border border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">GFG Staging Lots Ready for Putaway/Dispatch</div>
                  <div className="text-[11px] text-slate-500">
                    {gfgPositiveRows.map((g) => g['Product Code']).join(', ')}
                  </div>
                </div>
                <span className="px-2 py-1 rounded bg-blue-600 text-white font-mono font-bold">
                  {gfgPositiveRows.length}
                </span>
              </div>

              <div className="p-2.5 rounded border border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">Warehouse Active Stock Batches</div>
                  <div className="text-[11px] text-slate-500">
                    {wms.filter((w) => Number(w.Balance_QTY) > 0).length} with positive balance / {wms.length} total
                  </div>
                </div>
                <span className="px-2 py-1 rounded bg-slate-800 text-white font-mono font-bold">
                  {wms.filter((w) => Number(w.Balance_QTY) > 0).length}
                </span>
              </div>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* TAB 2: PRODUCTION ANALYTICS (UNIT-NORMALIZED, SEPARATE COLUMNS) */}
      {activeTab === 'PRODUCTION' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {prodOutputUnitTotals.map((u) => (
              <div key={u.unitLabel} className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Normalized Output — {u.unitLabel} Family
                </div>
                <div className="text-xl font-mono font-bold text-blue-700 mt-1">
                  {u.totalQuantity.toLocaleString()} {u.unitLabel}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Across {u.recordCount} production sessions (incompatible UOMs never summed together)
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Production Output Breakdown by Job, Machine, Operator, and Separate Product Columns
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-2.5">Session ID</th>
                    <th className="py-2 px-2.5">Date / Shift</th>
                    <th className="py-2 px-2.5">Job Number</th>
                    <th className="py-2 px-2.5">Department</th>
                    <th className="py-2 px-2.5">Machine</th>
                    <th className="py-2 px-2.5">Operator</th>
                    <th className="py-2 px-2.5">Product Code</th>
                    <th className="py-2 px-2.5">Brand/Supplier</th>
                    <th className="py-2 px-2.5">Description</th>
                    <th className="py-2 px-2.5 text-right">Produced Qty</th>
                    <th className="py-2 px-2.5">Stored Unit</th>
                    <th className="py-2 px-2.5">Reporting Family</th>
                    <th className="py-2 px-2.5 text-right">RM Used Qty</th>
                    <th className="py-2 px-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProdEntries.map((pe) => {
                    const fam = normalizeUnitFamily(pe.Unit);
                    return (
                      <tr key={pe.ID} className="hover:bg-slate-50">
                        <td className="py-2 px-2.5 font-mono text-slate-600">{pe.ID}</td>
                        <td className="py-2 px-2.5 text-slate-700">
                          {String(pe['Production Date'] || '').slice(0, 10)} • {pe.SHIFT}
                        </td>
                        <td className="py-2 px-2.5 font-mono font-bold text-blue-700">
                          #{pe['Job Number']}
                        </td>
                        <td className="py-2 px-2.5 font-medium text-slate-800">
                          {String(pe.Department || '').toUpperCase()}
                        </td>
                        <td className="py-2 px-2.5 font-mono font-semibold text-slate-900">
                          {pe.Machine}
                        </td>
                        <td className="py-2 px-2.5 font-mono text-slate-700">{pe.Operator}</td>
                        <td className="py-2 px-2.5 font-mono font-bold text-slate-900">
                          {pe['Product Code']}
                        </td>
                        <td className="py-2 px-2.5">{pe['RM Supplier'] || 'HOTPACK'}</td>
                        <td className="py-2 px-2.5 text-slate-700 max-w-xs truncate">
                          {pe.Description}
                        </td>
                        <td className="py-2 px-2.5 font-mono font-bold text-right text-slate-900">
                          {Number(pe.Qty || 0).toLocaleString()}
                        </td>
                        <td className="py-2 px-2.5 font-mono font-semibold text-slate-800">
                          {String(pe.Unit || '').toUpperCase()}
                        </td>
                        <td className="py-2 px-2.5">
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-mono text-[10px] font-semibold">
                            {fam.unitLabel}
                          </span>
                        </td>
                        <td className="py-2 px-2.5 font-mono text-right text-slate-700">
                          {Number(pe['Used Qty'] || 0).toLocaleString()}
                        </td>
                        <td className="py-2 px-2.5 font-semibold text-slate-700">
                          {String(pe.Status || '').toUpperCase()}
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

      {/* TAB 3: MATERIAL CONSUMPTION ANALYTICS (SECTION 7B) */}
      {activeTab === 'CONSUMPTION' && (
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Material Issue & Shop-Floor RM Consumption Traceability ({materialIssues.length} Issues • {productionRmConsumptions.length} Batch Consumptions)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-2 px-2.5">Issue UID</th>
                  <th className="py-2 px-2.5">Timestamp</th>
                  <th className="py-2 px-2.5">Job No</th>
                  <th className="py-2 px-2.5">Department / Machine</th>
                  <th className="py-2 px-2.5">Product Code</th>
                  <th className="py-2 px-2.5">Brand</th>
                  <th className="py-2 px-2.5">Description</th>
                  <th className="py-2 px-2.5">Batch No</th>
                  <th className="py-2 px-2.5">From WMS Bin</th>
                  <th className="py-2 px-2.5">To WIP Bin</th>
                  <th className="py-2 px-2.5 text-right">Issued Qty</th>
                  <th className="py-2 px-2.5">Unit</th>
                  <th className="py-2 px-2.5">User</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {materialIssues.map((mi) => (
                  <tr key={mi.issue_uid} className="hover:bg-slate-50">
                    <td className="py-2 px-2.5 font-mono text-slate-600">{mi.issue_uid}</td>
                    <td className="py-2 px-2.5 text-slate-600">
                      {String(mi.Timestamp || '').slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="py-2 px-2.5 font-mono font-bold text-blue-700">
                      {mi['Job No'] ? `#${mi['Job No']}` : 'GENERAL'}
                    </td>
                    <td className="py-2 px-2.5 text-slate-700">
                      {mi.Department || '—'} {mi.Machine ? `• ${mi.Machine}` : ''}
                    </td>
                    <td className="py-2 px-2.5 font-mono font-bold text-slate-900">
                      {mi['Product Code'] || '—'}
                    </td>
                    <td className="py-2 px-2.5">{mi.Brand || 'HOTPACK'}</td>
                    <td className="py-2 px-2.5 text-slate-700 max-w-xs truncate">
                      {mi.Description || '—'}
                    </td>
                    <td className="py-2 px-2.5 font-mono text-slate-700">
                      {mi['Batch No'] || '—'}
                    </td>
                    <td className="py-2 px-2.5 font-mono text-slate-700">
                      {normalizeBinCode(mi.From_WMS_Bin) || '—'}
                    </td>
                    <td className="py-2 px-2.5 font-mono font-semibold text-amber-800">
                      {mi.To_WIP_Bin || '—'}
                    </td>
                    <td className="py-2 px-2.5 font-mono font-bold text-right text-slate-900">
                      {Number(mi.QTY || 0).toLocaleString()}
                    </td>
                    <td className="py-2 px-2.5 font-mono">{mi.Unit || 'PCS'}</td>
                    <td className="py-2 px-2.5 text-slate-600">{mi.Userstamp || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: AGING STOCK & PALLET SPACE ANALYTICS (SECTION 7C) */}
      {activeTab === 'AGING' && (
        <div className="space-y-3">
          <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-semibold text-slate-800">
              Stock Age (Since Original Receipt) vs. Current-Bin Age (Since Last Bin Transfer)
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500">Configurable Thresholds (Days):</span>
              <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono">
                0–{agingThresholds.freshMaxDays}d
              </span>
              <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 font-mono">
                {agingThresholds.freshMaxDays + 1}–{agingThresholds.normalMaxDays}d
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-mono">
                {agingThresholds.normalMaxDays + 1}–{agingThresholds.agingMaxDays}d
              </span>
              <span className="px-2 py-0.5 rounded bg-red-50 border border-red-200 text-red-800 font-mono">
                {agingThresholds.agingMaxDays + 1}+d
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-2.5">WMS UID</th>
                    <th className="py-2 px-2.5">Product Code</th>
                    <th className="py-2 px-2.5">Brand</th>
                    <th className="py-2 px-2.5">Description</th>
                    <th className="py-2 px-2.5">Product Group</th>
                    <th className="py-2 px-2.5">Current Bin</th>
                    <th className="py-2 px-2.5">Batch No</th>
                    <th className="py-2 px-2.5">Receipt Date</th>
                    <th className="py-2 px-2.5 text-right">Total Stock Age</th>
                    <th className="py-2 px-2.5 text-right">Current Bin Age</th>
                    <th className="py-2 px-2.5">Aging Bucket</th>
                    <th className="py-2 px-2.5 text-right">Dual-Unit Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {agingRecords.map((ar) => (
                    <tr key={ar.wms_uid} className="hover:bg-slate-50">
                      <td className="py-2 px-2.5 font-mono text-slate-600">{ar.wms_uid}</td>
                      <td className="py-2 px-2.5 font-mono font-bold text-slate-900">
                        {ar.productCode}
                      </td>
                      <td className="py-2 px-2.5 font-semibold text-slate-700">{ar.brand}</td>
                      <td className="py-2 px-2.5 text-slate-600 max-w-xs truncate">
                        {ar.description}
                      </td>
                      <td className="py-2 px-2.5">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold">
                          {ar.productGroup}
                        </span>
                      </td>
                      <td className="py-2 px-2.5 font-mono font-bold text-blue-700">{ar.bin}</td>
                      <td className="py-2 px-2.5 font-mono text-slate-700">{ar.batchNo}</td>
                      <td className="py-2 px-2.5 text-slate-600">
                        {String(ar.receiptTimestamp || '').slice(0, 10)}
                      </td>
                      <td className="py-2 px-2.5 font-mono font-bold text-right text-slate-900">
                        {ar.totalStockAgeDays} days
                      </td>
                      <td className="py-2 px-2.5 font-mono font-bold text-right text-blue-700">
                        {ar.currentBinAgeDays} days
                      </td>
                      <td className="py-2 px-2.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            ar.stockAgingCategory === '0-7 Days'
                              ? 'bg-emerald-100 text-emerald-800'
                              : ar.stockAgingCategory === '8-30 Days'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {ar.stockAgingCategory}
                        </span>
                      </td>
                      <td className="py-2 px-2.5 font-mono font-semibold text-right text-slate-900">
                        {ar.dualFormatted}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: INTERACTIVE WAREHOUSE BIN MAP (CINEMA-SEAT-STYLE RACK & MULTI-ITEM BIN AREA MAP) */}
      {activeTab === 'BIN_MAP' && (
        <WarehouseRackSeatMap onNavigateModule={onNavigateModule} />
      )}

      {/* TAB 6: DISPATCH & LOADING ANALYTICS (SECTION 7D) */}
      {activeTab === 'DISPATCH' && (
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Customer Dispatch & Vehicle Loading Analytics ({gfgDispatch.length} Dispatches • {loadingMaster.length} Vehicles)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-2 px-2.5">Dispatch UID</th>
                  <th className="py-2 px-2.5">Timestamp</th>
                  <th className="py-2 px-2.5">Doc Type & No</th>
                  <th className="py-2 px-2.5">Vehicle No</th>
                  <th className="py-2 px-2.5">Driver / Helper</th>
                  <th className="py-2 px-2.5">GFG Lot UID</th>
                  <th className="py-2 px-2.5">Product Code</th>
                  <th className="py-2 px-2.5">Description</th>
                  <th className="py-2 px-2.5 text-right">Dispatched Qty</th>
                  <th className="py-2 px-2.5">Unit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {gfgDispatch.map((d) => {
                  const load = loadingMaster.find((l) => l.loading_uid === d.loading_ref);
                  const gfgRow = gfg.find((g) => g.GFG_UID === d.GFG_UID);
                  return (
                    <tr key={d.dispatch_uid} className="hover:bg-slate-50">
                      <td className="py-2 px-2.5 font-mono text-slate-600">{d.dispatch_uid}</td>
                      <td className="py-2 px-2.5 text-slate-600">
                        {String(d.TIMESTAMP || '').slice(0, 16).replace('T', ' ')}
                      </td>
                      <td className="py-2 px-2.5 font-semibold text-slate-900">
                        {load ? `${load['DOC TYPE']}: ${load['DOC NO']}` : d.loading_ref}
                      </td>
                      <td className="py-2 px-2.5 font-mono font-bold text-blue-700">
                        {load?.['VEHICLE NO'] || '—'}
                      </td>
                      <td className="py-2 px-2.5 text-slate-700">
                        {load ? `${load['DRIVER NAME']} / ${load.HELPER || '—'}` : '—'}
                      </td>
                      <td className="py-2 px-2.5 font-mono text-slate-600">{d.GFG_UID}</td>
                      <td className="py-2 px-2.5 font-mono font-bold text-slate-900">
                        {gfgRow?.['Product Code'] || '—'}
                      </td>
                      <td className="py-2 px-2.5 text-slate-700 max-w-xs truncate">
                        {gfgRow?.Description || d.DISPATCH_LABEL}
                      </td>
                      <td className="py-2 px-2.5 font-mono font-bold text-right text-emerald-700">
                        {Number(d.QTY || 0).toLocaleString()}
                      </td>
                      <td className="py-2 px-2.5 font-mono">{gfgRow?.UNIT || 'PCS'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 7: QUALITY ANALYTICS (SECTION 7E) */}
      {activeTab === 'QUALITY' && <QualityManagementModule embedded />}
    </div>
  );
};

// ============================================================================
// 2. UNIFIED STOCK MOVEMENT LEDGER (SECTION 7)
// ============================================================================
export const StockLedgerModule: React.FC = () => {
  const {
    wms,
    binTransfers,
    materialIssues,
    productionRmConsumptions,
    jobReceipts,
    gfgDispatch,
    gfg,
    productMaster,
  } = useErpData();
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');

  const ledgerEntries: StockLedgerEntry[] = useMemo(() => {
    const list: StockLedgerEntry[] = [];
    const findProd = (code: string) =>
      productMaster.find(
        (p) => p['Product Code'].toUpperCase() === String(code || '').toUpperCase()
      );

    for (const w of wms) {
      const p = findProd(w.PRODUCT_CODE);
      const calc = calculateDualUnitQuantities({
        enteredQty: Number(w.QTY_IN_STOCK || 0),
        selectedUnit: w.UNIT || 'CTN',
        baseUnit: p?.unit || w.UNIT || 'CTN',
        secondaryUnit: p?.df_unit,
        conversionFactor: p?.deffr,
      });
      list.push({
        ledger_uid: `LED-WMS-${w.wms_uid}`,
        txn_type: 'PURCHASE_RECEIPT',
        txn_ref: w.wms_uid,
        Product_ID: p?.Product_ID || 1,
        'Product Code': w.PRODUCT_CODE,
        Brand: w.Brand || p?.Brand || 'HOTPACK',
        Description: w.Description || p?.Description || w.PRODUCT_CODE,
        batch_or_pallet: w.Batch_No || '—',
        'Job Number': (w as any)['Job Number'] || null,
        from_location: w.PO_No ? `PO: ${w.PO_No}` : 'SUPPLIER',
        to_location: normalizeBinCode(w.BIN),
        entered_qty: Number(w.QTY_IN_STOCK || 0),
        entered_unit: w.UNIT || 'CTN',
        base_qty: calc.baseQty,
        base_unit: calc.baseUnit,
        secondary_qty: calc.secondaryQty,
        secondary_unit: calc.secondaryUnit,
        conversion_factor: calc.conversionFactor,
        user_id: w.Txn_User || 'STORE',
        remarks: w.Remarks || undefined,
        created_at: w.Timestamp || '2026-08-18T21:49:55Z',
      });
    }

    for (const bt of binTransfers) {
      const p = findProd(bt['Product Code']);
      const calc = calculateDualUnitQuantities({
        enteredQty: Number(bt.Transfer_QTY || 0),
        selectedUnit: bt.Unit || 'PCS',
        baseUnit: p?.unit || bt.Unit || 'PCS',
        secondaryUnit: p?.df_unit,
        conversionFactor: p?.deffr,
      });
      list.push({
        ledger_uid: `LED-BT-${bt.transfer_uid}`,
        txn_type:
          bt.Transfer_Type === 'GFG_TO_BIN'
            ? 'GFG_PUTAWAY'
            : bt.Transfer_Type === 'BIN_TO_GFG'
            ? 'GFG_RETRIEVAL'
            : 'BIN_TRANSFER',
        txn_ref: bt.transfer_uid,
        Product_ID: p?.Product_ID || 1,
        'Product Code': bt['Product Code'],
        Brand: bt.Brand || p?.Brand || 'HOTPACK',
        Description: bt.Description || p?.Description || bt['Product Code'],
        batch_or_pallet: bt.stock_uid || bt.bin_stock_uid || '—',
        from_location: bt.From_Location || 'GFG STAGING',
        to_location: bt.To_Location || 'GFG STAGING',
        entered_qty: Number(bt.Transfer_QTY || 0),
        entered_unit: bt.Unit || 'PCS',
        base_qty: calc.baseQty,
        base_unit: calc.baseUnit,
        secondary_qty: calc.secondaryQty,
        secondary_unit: calc.secondaryUnit,
        conversion_factor: calc.conversionFactor,
        user_id: bt.Userstamp || 'WAREHOUSE',
        created_at: bt.TIMESTAMP || '2026-10-24T09:27:06Z',
      });
    }

    for (const mi of materialIssues) {
      if (!mi['Product Code'] && Number(mi.QTY || 0) === 0) continue;
      const p = findProd(mi['Product Code'] || '');
      const calc = calculateDualUnitQuantities({
        enteredQty: Number(mi.QTY || 0),
        selectedUnit: mi.Unit || 'PCS',
        baseUnit: p?.unit || mi.Unit || 'PCS',
        secondaryUnit: p?.df_unit,
        conversionFactor: p?.deffr,
      });
      list.push({
        ledger_uid: `LED-MI-${mi.issue_uid}`,
        txn_type: 'MATERIAL_ISSUE',
        txn_ref: mi.issue_uid,
        Product_ID: p?.Product_ID || 1,
        'Product Code': mi['Product Code'] || 'RM',
        Brand: mi.Brand || p?.Brand || 'HOTPACK',
        Description: mi.Description || p?.Description || 'Raw Material',
        batch_or_pallet: mi['Batch No'] || '—',
        'Job Number': mi['Job No'] || null,
        from_location: normalizeBinCode(mi.From_WMS_Bin) || 'WMS',
        to_location: mi.To_WIP_Bin || 'WIP FLOOR',
        entered_qty: Number(mi.QTY || 0),
        entered_unit: mi.Unit || 'PCS',
        base_qty: calc.baseQty,
        base_unit: calc.baseUnit,
        secondary_qty: calc.secondaryQty,
        secondary_unit: calc.secondaryUnit,
        conversion_factor: calc.conversionFactor,
        user_id: mi.Userstamp || 'OPERATOR',
        created_at: mi.Timestamp || '2026-10-25T12:00:00Z',
      });
    }

    for (const jr of jobReceipts) {
      const p = findProd(jr['Product Code']);
      const calc = calculateDualUnitQuantities({
        enteredQty: Number(jr.Qty || 0),
        selectedUnit: jr.Unit || 'PCS',
        baseUnit: p?.unit || jr.Unit || 'PCS',
        secondaryUnit: p?.df_unit,
        conversionFactor: p?.deffr,
      });
      list.push({
        ledger_uid: `LED-FG-${jr.ID}`,
        txn_type: 'FG_RECEIPT',
        txn_ref: jr.ID,
        Product_ID: p?.Product_ID || 1,
        'Product Code': jr['Product Code'],
        Brand: p?.Brand || 'HOTPACK',
        Description: jr.Description || p?.Description || jr['Product Code'],
        batch_or_pallet: jr['Pallet No#'] || jr['Barcode No'] || 'PALLET',
        'Job Number': jr['Job Number'],
        from_location: `JOB #${jr['Job Number']}`,
        to_location: 'GFG STAGING',
        entered_qty: Number(jr.Qty || 0),
        entered_unit: jr.Unit || 'PCS',
        base_qty: calc.baseQty,
        base_unit: calc.baseUnit,
        secondary_qty: calc.secondaryQty,
        secondary_unit: calc.secondaryUnit,
        conversion_factor: calc.conversionFactor,
        user_id: jr.USER || jr.Usermail || 'FG_STORE',
        created_at: jr.Timestamp || '2026-10-26T00:19:00Z',
      });
    }

    for (const disp of gfgDispatch) {
      const gfgRow = gfg.find((g) => g.GFG_UID === disp.GFG_UID);
      const code = gfgRow?.['Product Code'] || 'FG-ITEM';
      const p = findProd(code);
      const unit = gfgRow?.UNIT || 'PCS';
      const calc = calculateDualUnitQuantities({
        enteredQty: Number(disp.QTY || 0),
        selectedUnit: unit,
        baseUnit: p?.unit || unit,
        secondaryUnit: p?.df_unit,
        conversionFactor: p?.deffr,
      });
      list.push({
        ledger_uid: `LED-DISP-${disp.dispatch_uid}`,
        txn_type: 'CUSTOMER_DISPATCH',
        txn_ref: disp.dispatch_uid,
        Product_ID: p?.Product_ID || 1,
        'Product Code': code,
        Brand: gfgRow?.Brand || p?.Brand || 'HOTPACK',
        Description: gfgRow?.Description || disp.DISPATCH_LABEL,
        batch_or_pallet: disp.GFG_UID,
        'Job Number': gfgRow?.['Job Number'] || null,
        from_location: 'GFG STAGING',
        to_location: `LOAD: ${disp.loading_ref}`,
        entered_qty: Number(disp.QTY || 0),
        entered_unit: unit,
        base_qty: calc.baseQty,
        base_unit: calc.baseUnit,
        secondary_qty: calc.secondaryQty,
        secondary_unit: calc.secondaryUnit,
        conversion_factor: calc.conversionFactor,
        user_id: 'DISPATCH',
        created_at: disp.TIMESTAMP || '2026-10-26T00:34:05Z',
      });
    }

    return list.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }, [wms, binTransfers, materialIssues, jobReceipts, gfgDispatch, gfg, productMaster]);

  const filtered = useMemo(() => {
    return ledgerEntries.filter((e) => {
      if (typeFilter !== 'ALL' && e.txn_type !== typeFilter) return false;
      if (search.trim()) {
        const q = search.trim().toUpperCase();
        return (
          e['Product Code'].toUpperCase().includes(q) ||
          e.Brand.toUpperCase().includes(q) ||
          e.Description.toUpperCase().includes(q) ||
          e.txn_ref.toUpperCase().includes(q) ||
          e.from_location.toUpperCase().includes(q) ||
          e.to_location.toUpperCase().includes(q)
        );
      }
      return true;
    });
  }, [ledgerEntries, typeFilter, search]);

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Unified Enterprise Stock Movement Ledger ({filtered.length} Movements)
          </h2>
          <p className="text-xs text-slate-500">
            Complete audit trail across Raw Material Receipt, Bin Putaway/Retrieval, Material Issue, FG Receipt, and Customer Dispatch with Base & Secondary Units.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Code, Brand, Ref, Location..."
            className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded text-slate-900"
          />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded font-medium text-slate-800"
          >
            <option value="ALL">All Movement Types</option>
            <option value="PURCHASE_RECEIPT">Purchase Receipt</option>
            <option value="GFG_PUTAWAY">GFG Putaway to Bin</option>
            <option value="BIN_TRANSFER">Bin-to-Bin Transfer</option>
            <option value="GFG_RETRIEVAL">Bin-to-GFG Retrieval</option>
            <option value="MATERIAL_ISSUE">Material Issue to WIP</option>
            <option value="FG_RECEIPT">FG Warehouse Receipt</option>
            <option value="CUSTOMER_DISPATCH">Customer Dispatch</option>
          </select>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-2 px-2.5">Timestamp</th>
                <th className="py-2 px-2.5">Movement Type</th>
                <th className="py-2 px-2.5">Ref ID</th>
                <th className="py-2 px-2.5">Prod ID</th>
                <th className="py-2 px-2.5">Product Code</th>
                <th className="py-2 px-2.5">Brand</th>
                <th className="py-2 px-2.5">Description</th>
                <th className="py-2 px-2.5">From → To</th>
                <th className="py-2 px-2.5 text-right">Entered Qty</th>
                <th className="py-2 px-2.5">Unit</th>
                <th className="py-2 px-2.5 text-right">Factor</th>
                <th className="py-2 px-2.5 text-right">Base Accounting Qty</th>
                <th className="py-2 px-2.5 text-right">Sec. Equivalent</th>
                <th className="py-2 px-2.5">User</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row) => (
                <tr key={row.ledger_uid} className="hover:bg-slate-50">
                  <td className="py-2 px-2.5 text-slate-600 font-mono text-[11px]">
                    {String(row.created_at || '').slice(0, 16).replace('T', ' ')}
                  </td>
                  <td className="py-2 px-2.5">
                    <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 font-semibold text-[10px]">
                      {row.txn_type}
                    </span>
                  </td>
                  <td className="py-2 px-2.5 font-mono text-slate-700">{row.txn_ref}</td>
                  <td className="py-2 px-2.5 font-mono text-slate-500">#{row.Product_ID}</td>
                  <td className="py-2 px-2.5 font-mono font-bold text-slate-900">
                    {row['Product Code']}
                  </td>
                  <td className="py-2 px-2.5 font-semibold text-slate-700">{row.Brand}</td>
                  <td className="py-2 px-2.5 text-slate-600 max-w-[180px] truncate">
                    {row.Description}
                  </td>
                  <td className="py-2 px-2.5 font-mono text-[11px] text-slate-800">
                    {row.from_location} → <span className="font-bold text-blue-700">{row.to_location}</span>
                  </td>
                  <td className="py-2 px-2.5 font-mono font-bold text-right text-slate-900">
                    {row.entered_qty.toLocaleString()}
                  </td>
                  <td className="py-2 px-2.5 font-mono">{row.entered_unit}</td>
                  <td className="py-2 px-2.5 font-mono text-right text-slate-500">
                    1:{row.conversion_factor}
                  </td>
                  <td className="py-2 px-2.5 font-mono font-bold text-right text-blue-700">
                    {row.base_qty.toLocaleString()} {row.base_unit}
                  </td>
                  <td className="py-2 px-2.5 font-mono text-right text-slate-600">
                    {row.secondary_qty !== null && row.secondary_unit
                      ? `${row.secondary_qty.toLocaleString()} ${row.secondary_unit}`
                      : '—'}
                  </td>
                  <td className="py-2 px-2.5 text-slate-600">{row.user_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 3. ORDER TRACKING TIMELINE ENGINE (SECTION 17)
// ============================================================================
export const OrderTrackingModule: React.FC = () => {
  const {
    productionEntries,
    materialIssues,
    jobReceipts,
    gfg,
    binTransfers,
    gfgDispatch,
    loadingMaster,
  } = useErpData();
  const [search, setSearch] = useState('');
  const [enterprise] = useState(getDefaultEnterpriseRecords);

  // Build unified trackable job/order cards from real Supabase records
  const trackedOrders = useMemo(() => {
    const jobsMap = new Map<
      string,
      {
        jobNumber: string;
        productCode: string;
        brand: string;
        description: string;
        unit: string;
        plannedQty: number;
        producedQty: number;
        receivedFgQty: number;
        dispatchedQty: number;
        machine: string;
        department: string;
        operator: string;
        prodStatus: string;
        quoteNo?: string;
        mockupId?: string;
        soNumber?: string;
        customerName: string;
        currentBinOrStage: string;
        vehicleNo?: string;
        docType?: string;
        docNo?: string;
        latestTimestamp: string;
        overallStage:
          | 'Running'
          | 'Completed'
          | 'Packing'
          | 'In Warehouse Bin'
          | 'Preparing for Delivery'
          | 'Out for Delivery';
      }
    >();

    for (const pe of productionEntries) {
      const jobNo = String(pe['Job Number'] || '');
      if (!jobNo) continue;
      const code = String(pe['Product Code'] || '');
      const so = enterprise.salesOrders.find((s: SalesOrderRecord) => s.productCode === code);
      const st = String(pe.Status || 'RUNNING').toUpperCase();
      jobsMap.set(jobNo, {
        jobNumber: jobNo,
        productCode: code,
        brand: pe['RM Supplier'] || so?.brand || 'HOTPACK',
        description: pe.Description || code,
        unit: String(pe.Unit || 'PCS').toUpperCase(),
        plannedQty: Number(pe.Qty || 0),
        producedQty: Number(pe.Qty || 0),
        receivedFgQty: 0,
        dispatchedQty: 0,
        machine: pe.Machine || '—',
        department: String(pe.Department || '—').toUpperCase(),
        operator: pe.Operator || '—',
        prodStatus: st.includes('RUN') ? 'RUNNING' : st,
        quoteNo: so?.quoteNo || 'QT-2026-0101',
        mockupId: so?.mockupId || 'MK-2001',
        soNumber: so?.soNumber || `SO-${jobNo}`,
        customerName: so?.customerName || 'HOTPACK GLOBAL DISTRIBUTION',
        currentBinOrStage: `${pe.Department} • Machine ${pe.Machine}`,
        latestTimestamp: pe.Timestamp || pe['Production Date'] || '',
        overallStage: st.includes('RUN') ? 'Running' : 'Completed',
      });
    }

    for (const jr of jobReceipts) {
      const jobNo = String(jr['Job Number'] || '');
      if (!jobNo) continue;
      const existing = jobsMap.get(jobNo);
      const recQty = Number(jr.Qty || 0);
      if (existing) {
        existing.receivedFgQty += recQty;
        existing.overallStage = 'Packing';
        existing.currentBinOrStage = 'GFG Staging / Packing Verification';
        existing.latestTimestamp = jr.Timestamp || existing.latestTimestamp;
      } else {
        jobsMap.set(jobNo, {
          jobNumber: jobNo,
          productCode: jr['Product Code'],
          brand: 'HOTPACK',
          description: jr.Description || jr['Product Code'],
          unit: String(jr.Unit || 'PCS').toUpperCase(),
          plannedQty: recQty,
          producedQty: recQty,
          receivedFgQty: recQty,
          dispatchedQty: 0,
          machine: 'COMPLETED',
          department: 'FINISHED GOODS',
          operator: jr.USER || 'PHURBA',
          prodStatus: 'COMPLETED',
          customerName: 'HOTPACK DISTRIBUTION',
          currentBinOrStage: 'GFG Staging',
          latestTimestamp: jr.Timestamp || '',
          overallStage: 'Packing',
        });
      }
    }

    // Link bin transfers & GFG dispatches
    for (const g of gfg) {
      const jobNo = String(g['Job Number'] || '');
      if (!jobNo) continue;
      const ord = jobsMap.get(jobNo);
      if (!ord) continue;

      const xfer = binTransfers.find(
        (bt) => bt.stock_uid === g.GFG_UID || bt['Product Code'] === g['Product Code']
      );
      if (xfer && xfer.To_Location) {
        ord.currentBinOrStage = `Warehouse Bin ${xfer.To_Location}`;
        ord.overallStage = 'In Warehouse Bin';
      }

      const dispatches = gfgDispatch.filter((d) => d.GFG_UID === g.GFG_UID);
      for (const d of dispatches) {
        ord.dispatchedQty += Number(d.QTY || 0);
        const load = loadingMaster.find((l) => l.loading_ref === d.loading_ref || l.loading_uid === d.loading_ref);
        ord.vehicleNo = load?.['VEHICLE NO'] || 'ASSIGNED';
        ord.docType = load?.['DOC TYPE'];
        ord.docNo = load?.['DOC NO'];
        ord.currentBinOrStage = `Vehicle ${ord.vehicleNo} (${ord.docType}: ${ord.docNo})`;
        ord.overallStage = 'Out for Delivery';
        ord.latestTimestamp = d.TIMESTAMP || ord.latestTimestamp;
      }
    }

    return Array.from(jobsMap.values());
  }, [productionEntries, jobReceipts, gfg, binTransfers, gfgDispatch, loadingMaster, enterprise]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toUpperCase();
    if (!q) return trackedOrders;
    return trackedOrders.filter(
      (o) =>
        o.jobNumber.toUpperCase().includes(q) ||
        o.productCode.toUpperCase().includes(q) ||
        o.description.toUpperCase().includes(q) ||
        o.customerName.toUpperCase().includes(q) ||
        String(o.soNumber || '').toUpperCase().includes(q)
    );
  }, [trackedOrders, search]);

  const stages = [
    'Quotation',
    'Mockup',
    'Sales Order',
    'Job Order',
    'Production Running',
    'Production Completed',
    'FG Receipt / Packing',
    'Warehouse Bin',
    'Out for Delivery',
  ];

  const getStageIndex = (overall: string) => {
    if (overall === 'Running') return 4;
    if (overall === 'Completed') return 5;
    if (overall === 'Packing') return 6;
    if (overall === 'In Warehouse Bin') return 7;
    if (overall === 'Out for Delivery') return 8;
    return 3;
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Live Order & Job Execution Tracker ({filteredOrders.length} Active Orders)
          </h2>
          <p className="text-xs text-slate-500">
            Real-time manufacturing progression from Quotation & Job Order through Shop-Floor Execution, FG Packing, Bin Storage, and Vehicle Dispatch.
          </p>
        </div>
        <div className="relative w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Job #, SO #, Product Code, Customer..."
            className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded text-slate-900"
          />
        </div>
      </div>

      <div className="space-y-3">
        {filteredOrders.map((ord) => {
          const activeIdx = getStageIndex(ord.overallStage);
          return (
            <div
              key={ord.jobNumber}
              className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-blue-600 text-white font-mono font-bold text-xs">
                    Job #{ord.jobNumber}
                  </span>
                  <span className="font-mono font-bold text-xs text-slate-900">
                    {ord.productCode}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700">
                    {ord.brand}
                  </span>
                  <span className="text-xs text-slate-600 font-medium">{ord.description}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500 font-mono">
                    Location: <strong className="text-slate-800">{ord.currentBinOrStage}</strong>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                      ord.overallStage === 'Running'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : ord.overallStage === 'Out for Delivery'
                        ? 'bg-blue-100 text-blue-800 border border-blue-300'
                        : 'bg-amber-100 text-amber-800 border border-amber-300'
                    }`}
                  >
                    {ord.overallStage}
                  </span>
                </div>
              </div>

              {/* Visual 9-Stage Timeline */}
              <div className="grid grid-cols-3 sm:grid-cols-9 gap-1.5">
                {stages.map((stLabel, idx) => {
                  const done = idx <= activeIdx;
                  const current = idx === activeIdx;
                  return (
                    <div
                      key={stLabel}
                      className={`p-2 rounded border text-center ${
                        current
                          ? 'bg-blue-50 border-blue-500 text-blue-900 font-bold'
                          : done
                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900 font-medium'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                      }`}
                    >
                      <div className="text-[10px] truncate">{stLabel}</div>
                      <div className="text-[9px] mt-0.5 font-mono">
                        {current ? '● CURRENT' : done ? '✓ DONE' : 'PENDING'}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Separate Quantity Breakdown Row */}
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-1 text-xs bg-slate-50 p-2 rounded border border-slate-100">
                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">Customer / SO</span>
                  <span className="font-semibold text-slate-800 truncate block">
                    {ord.customerName} ({ord.soNumber})
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">Machine & Dept</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {ord.machine} • {ord.department}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">Produced Output</span>
                  <span className="font-mono font-bold text-slate-900">
                    {ord.producedQty.toLocaleString()} {ord.unit}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">FG Warehouse Rec.</span>
                  <span className="font-mono font-bold text-blue-700">
                    {ord.receivedFgQty.toLocaleString()} {ord.unit}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">Dispatched Qty</span>
                  <span className="font-mono font-bold text-emerald-700">
                    {ord.dispatchedQty.toLocaleString()} {ord.unit}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase block">Remaining to Dispatch</span>
                  <span className="font-mono font-bold text-amber-800">
                    {Math.max(0, ord.producedQty - ord.dispatchedQty).toLocaleString()} {ord.unit}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 4. COMMERCIAL SUITE: QUOTATIONS, MOCKUPS & SALES ORDERS (SECTIONS 9, 10, 11)
// ============================================================================
export const CommercialSuiteModule: React.FC<{
  initialSubTab?: 'QUOTATIONS' | 'MOCKUPS' | 'SALES_ORDERS';
}> = ({ initialSubTab = 'QUOTATIONS' }) => {
  const { productMaster } = useErpData();
  const [subTab, setSubTab] = useState(initialSubTab);
  const [records, setRecords] = useState(getDefaultEnterpriseRecords);
  const [customerName, setCustomerName] = useState('');
  const [salesPerson, setSalesPerson] = useState('ZIYARD');
  const [currency, setCurrency] = useState('AED');
  const [selectedProd, setSelectedProd] = useState<SelectedProductSnapshot | null>(null);
  const [lineQty, setLineQty] = useState(1000);
  const [linePrice, setLinePrice] = useState(0.35);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const catalog: ErpProductMasterRecord[] = useMemo(
    () =>
      productMaster.map((p, idx) => ({
        Product_ID: p.Product_ID || idx + 1,
        'Product Code': p['Product Code'],
        PRODUCT_CODE: p['Product Code'],
        suppl: p.suppl || p.Brand || 'HOTPACK',
        Brand: p.Brand || p.suppl || 'HOTPACK',
        des: p.des || p.Description || p['Product Code'],
        Description: p.Description || p.des || p['Product Code'],
        unit: p.unit || p.UNIT || 'PCS',
        UNIT: p.UNIT || p.unit || 'PCS',
        df_unit: p.df_unit || null,
        deffr: Number(p.deffr || 1),
        product_group: p.product_group || 'PAPER BAG',
        SEARCH_LABEL: `${p['Product Code']} | ${p.Brand} | ${p.Description}`,
      })),
    [productMaster]
  );

  const saveRecords = (next: typeof records) => {
    setRecords(next);
    try {
      localStorage.setItem(ENTERPRISE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleCreateQuotation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !selectedProd) return;
    const seq = 101 + records.quotations.length;
    const quoteNo = `QT-2026-0${seq}`;
    const newQuote: QuotationRecord = {
      quoteId: `QT-${Date.now().toString(36).toUpperCase()}`,
      quoteNo,
      submittedDate: new Date().toISOString().slice(0, 10),
      customerName: customerName.trim().toUpperCase(),
      salesPerson: salesPerson.trim().toUpperCase(),
      requestedBy: customerName.trim().toUpperCase(),
      currency,
      status: 'SUBMITTED',
      followUpDueDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
      mailSentStatus: 'NOT_SENT',
      remarks: 'Created via JTRONE6 Commercial Desk',
      internalRemarks: `Product_ID #${selectedProd.Product_ID}`,
      items: [
        {
          lineId: `QL-${Date.now().toString(36).slice(-4).toUpperCase()}`,
          category: selectedProd.productGroup,
          jobTitle: selectedProd.description,
          productCode: selectedProd.productCode,
          brand: selectedProd.brand,
          description: selectedProd.description,
          quantity: lineQty,
          uom: selectedProd.baseUnit,
          price: linePrice,
          currency,
          mockupStatus: 'PENDING',
          salesFeedback: 'Awaiting mockup artwork',
          jobConfirmationStatus: 'PENDING',
        },
      ],
    };
    saveRecords({
      ...records,
      quotations: [newQuote, ...records.quotations],
    });
    setCustomerName('');
  };

  const handleCreateMockupFromLine = (q: QuotationRecord, item: QuotationLineItem) => {
    const newMockup: MockupRequestRecord = {
      mockupId: `MK-${Date.now().toString(36).slice(-4).toUpperCase()}`,
      quoteId: q.quoteId,
      quoteNo: q.quoteNo,
      quoteLineId: item.lineId,
      customerName: q.customerName,
      jobTitle: item.jobTitle,
      productDescription: item.description,
      versionNo: 1,
      requestedDate: new Date().toISOString().slice(0, 10),
      dueDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
      responsiblePerson: 'PREPRESS-ARTWORK-TEAM',
      status: 'IN_PROGRESS',
      salesFeedback: item.salesFeedback,
      customerFeedback: 'Pending proof review',
      attachmentName: `${item.productCode}_PROOF_V1.pdf`,
      revisionNotes: 'Initial die-line artwork generated from quotation line',
    };
    saveRecords({
      ...records,
      mockups: [newMockup, ...records.mockups],
    });
    setSubTab('MOCKUPS');
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {[
            { id: 'QUOTATIONS', label: `Quotation Entry (${records.quotations.length})` },
            { id: 'MOCKUPS', label: `Mockup Requests & Artwork (${records.mockups.length})` },
            { id: 'SALES_ORDERS', label: `Sales Orders Sync (${records.salesOrders.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as any)}
              className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                subTab === t.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'QUOTATIONS' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateQuotation}
            className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs space-y-3"
          >
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              New Commercial Quotation Header & Line Item
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. CARREFOUR UAE / LOST BREAD"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
                  Sales Account / Person
                </label>
                <input
                  type="text"
                  value={salesPerson}
                  onChange={(e) => setSalesPerson(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
                  Quoted Qty
                </label>
                <input
                  type="number"
                  min={1}
                  value={lineQty}
                  onChange={(e) => setLineQty(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
                  Unit Price ({currency})
                </label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    step="0.01"
                    value={linePrice}
                    onChange={(e) => setLinePrice(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shrink-0 cursor-pointer"
                  >
                    + Save Quote
                  </button>
                </div>
              </div>
            </div>

            <UniversalProductSelector
              products={catalog}
              selectedProductId={selectedProd?.Product_ID}
              selectedProductCode={selectedProd?.productCode}
              selectedBrand={selectedProd?.brand}
              onSelectProduct={(snap) => setSelectedProd(snap)}
            />
          </form>

          <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-2 px-2.5">Quote No</th>
                  <th className="py-2 px-2.5">Submitted</th>
                  <th className="py-2 px-2.5">Customer Name</th>
                  <th className="py-2 px-2.5">Sales Person</th>
                  <th className="py-2 px-2.5">Line Product Code</th>
                  <th className="py-2 px-2.5">Brand</th>
                  <th className="py-2 px-2.5">Job Title / Description</th>
                  <th className="py-2 px-2.5 text-right">Qty & UOM</th>
                  <th className="py-2 px-2.5 text-right">Price</th>
                  <th className="py-2 px-2.5">Mockup Status</th>
                  <th className="py-2 px-2.5">Follow-Up Due</th>
                  <th className="py-2 px-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.quotations.flatMap((q: QuotationRecord) =>
                  q.items.map((item) => (
                    <tr key={`${q.quoteId}-${item.lineId}`} className="hover:bg-slate-50">
                      <td className="py-2 px-2.5 font-mono font-bold text-blue-700">{q.quoteNo}</td>
                      <td className="py-2 px-2.5 text-slate-600">{q.submittedDate}</td>
                      <td className="py-2 px-2.5 font-semibold text-slate-900">{q.customerName}</td>
                      <td className="py-2 px-2.5 text-slate-700">{q.salesPerson}</td>
                      <td className="py-2 px-2.5 font-mono font-bold text-slate-900">
                        {item.productCode}
                      </td>
                      <td className="py-2 px-2.5">{item.brand}</td>
                      <td className="py-2 px-2.5 text-slate-700 max-w-xs truncate">
                        {item.jobTitle}
                      </td>
                      <td className="py-2 px-2.5 font-mono font-bold text-right">
                        {item.quantity.toLocaleString()} {item.uom}
                      </td>
                      <td className="py-2 px-2.5 font-mono text-right">
                        {item.price.toFixed(2)} {item.currency}
                      </td>
                      <td className="py-2 px-2.5">
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                          {item.mockupStatus}
                        </span>
                      </td>
                      <td className="py-2 px-2.5 font-mono text-slate-600">
                        {q.followUpDueDate}
                      </td>
                      <td className="py-2 px-2.5">
                        <button
                          type="button"
                          onClick={() => handleCreateMockupFromLine(q, item)}
                          className="px-2 py-1 rounded bg-slate-100 hover:bg-blue-50 text-blue-700 border border-slate-200 font-semibold text-[11px] cursor-pointer"
                        >
                          + Mockup Rev
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'MOCKUPS' && (
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Mockup Requests & Private Artwork Version Control
            </h3>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-2 px-2.5">Mockup ID</th>
                <th className="py-2 px-2.5">Linked Quote / Line</th>
                <th className="py-2 px-2.5">Customer</th>
                <th className="py-2 px-2.5">Job Title</th>
                <th className="py-2 px-2.5">Version</th>
                <th className="py-2 px-2.5">Responsible</th>
                <th className="py-2 px-2.5">Private Artwork File</th>
                <th className="py-2 px-2.5">Sales & Customer Feedback</th>
                <th className="py-2 px-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.mockups.map((m: MockupRequestRecord) => (
                <tr key={m.mockupId} className="hover:bg-slate-50">
                  <td className="py-2 px-2.5 font-mono font-bold text-blue-700">{m.mockupId}</td>
                  <td className="py-2 px-2.5 font-mono">
                    {m.quoteNo} ({m.quoteLineId})
                  </td>
                  <td className="py-2 px-2.5 font-semibold text-slate-900">{m.customerName}</td>
                  <td className="py-2 px-2.5 text-slate-700">{m.jobTitle}</td>
                  <td className="py-2 px-2.5 font-mono font-bold">v{m.versionNo}</td>
                  <td className="py-2 px-2.5 text-slate-600">{m.responsiblePerson}</td>
                  <td className="py-2 px-2.5 font-mono text-slate-800">{m.attachmentName}</td>
                  <td className="py-2 px-2.5 text-slate-600">{m.salesFeedback}</td>
                  <td className="py-2 px-2.5">
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                      {m.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'SALES_ORDERS' && (
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Synchronized Sales Orders (Linked to Quotation Lines, Mockups & Job Orders)
            </h3>
            <span className="text-[11px] text-slate-500">
              Idempotent External ERP ID Mapping Active
            </span>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-2 px-2.5">SO Number</th>
                <th className="py-2 px-2.5">External ERP ID</th>
                <th className="py-2 px-2.5">Quote / Line</th>
                <th className="py-2 px-2.5">Mockup ID</th>
                <th className="py-2 px-2.5">Customer</th>
                <th className="py-2 px-2.5">Product Code</th>
                <th className="py-2 px-2.5">Brand</th>
                <th className="py-2 px-2.5">Description</th>
                <th className="py-2 px-2.5 text-right">Ordered Qty</th>
                <th className="py-2 px-2.5">Promised Date</th>
                <th className="py-2 px-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.salesOrders.map((so: SalesOrderRecord) => (
                <tr key={so.soId} className="hover:bg-slate-50">
                  <td className="py-2 px-2.5 font-mono font-bold text-blue-700">{so.soNumber}</td>
                  <td className="py-2 px-2.5 font-mono text-slate-600">{so.externalErpId}</td>
                  <td className="py-2 px-2.5 font-mono">
                    {so.quoteNo} • {so.quoteLineId}
                  </td>
                  <td className="py-2 px-2.5 font-mono text-slate-700">{so.mockupId}</td>
                  <td className="py-2 px-2.5 font-semibold text-slate-900">{so.customerName}</td>
                  <td className="py-2 px-2.5 font-mono font-bold text-slate-900">
                    {so.productCode}
                  </td>
                  <td className="py-2 px-2.5">{so.brand}</td>
                  <td className="py-2 px-2.5 text-slate-700">{so.description}</td>
                  <td className="py-2 px-2.5 font-mono font-bold text-right">
                    {so.orderedQty.toLocaleString()} {so.unit}
                  </td>
                  <td className="py-2 px-2.5 font-mono text-slate-600">{so.promisedDate}</td>
                  <td className="py-2 px-2.5">
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 font-bold text-[10px]">
                      {so.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 5. QUALITY INSPECTIONS, HOLDS & TRACEABILITY MODULE (SECTION 18)
// ============================================================================
export const QualityManagementModule: React.FC<{ embedded?: boolean }> = ({ embedded }) => {
  const { productMaster, insertQcData, qcData } = useErpData();
  const [records, setRecords] = useState(getDefaultEnterpriseRecords);
  const [stage, setStage] = useState<'INCOMING' | 'IN_PROCESS' | 'FINISHED_GOODS'>('INCOMING');
  const [refNo, setRefNo] = useState('');
  const [jobNo, setJobNo] = useState('180720');
  const [batchOrPallet, setBatchOrPallet] = useState('BATCH-01');
  const [inspectedQty, setInspectedQty] = useState(500);
  const [rejectedQty, setRejectedQty] = useState(0);
  const [decision, setDecision] = useState<'ACCEPTED' | 'REJECTED' | 'QUARANTINE_HOLD'>('ACCEPTED');
  const [defectType, setDefectType] = useState('NONE');
  const [selectedProd, setSelectedProd] = useState<SelectedProductSnapshot | null>(null);

  const catalog: ErpProductMasterRecord[] = useMemo(
    () =>
      productMaster.map((p, idx) => ({
        Product_ID: p.Product_ID || idx + 1,
        'Product Code': p['Product Code'],
        PRODUCT_CODE: p['Product Code'],
        suppl: p.suppl || p.Brand || 'HOTPACK',
        Brand: p.Brand || p.suppl || 'HOTPACK',
        des: p.des || p.Description || p['Product Code'],
        Description: p.Description || p.des || p['Product Code'],
        unit: p.unit || p.UNIT || 'PCS',
        UNIT: p.UNIT || p.unit || 'PCS',
        df_unit: p.df_unit || null,
        deffr: Number(p.deffr || 1),
        product_group: p.product_group || 'PAPER BAG',
        SEARCH_LABEL: `${p['Product Code']} | ${p.Brand} | ${p.Description}`,
      })),
    [productMaster]
  );

  const handleSaveInspection = (e: React.FormEvent) => {
    e.preventDefault();
    const code = selectedProd?.productCode || '02PCBWTH301833MAWJAN';
    const brand = selectedProd?.brand || 'MAWJAN';
    const desc = selectedProd?.description || 'SEVEN PB MAWJAN WTH 30X18X33.5CM 250PCS';
    const unit = selectedProd?.baseUnit || 'PCS';
    const acc = Math.max(0, inspectedQty - rejectedQty);

    const newInsp: QualityInspectionRecord = {
      inspectionId: `QI-${Date.now().toString(36).slice(-4).toUpperCase()}`,
      stage,
      referenceNo: refNo || `REF-${Date.now().toString(36).slice(-3).toUpperCase()}`,
      jobNumber: jobNo,
      productCode: code,
      brand,
      description: desc,
      batchOrPallet,
      inspectedQty,
      acceptedQty: decision === 'QUARANTINE_HOLD' ? 0 : acc,
      rejectedQty,
      quarantinedQty: decision === 'QUARANTINE_HOLD' ? inspectedQty : 0,
      unit,
      defectType,
      decision,
      correctiveAction:
        decision === 'QUARANTINE_HOLD'
          ? 'Stock placed on Quality Hold — Dispatch blocked until release'
          : 'Released for standard workflow',
      inspector: 'SAYOOJ',
      timestamp: new Date().toISOString(),
    };

    const next = {
      ...records,
      inspections: [newInsp, ...records.inspections],
    };
    setRecords(next);
    try {
      localStorage.setItem(ENTERPRISE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      {!embedded && (
        <form
          onSubmit={handleSaveInspection}
          className="bg-white border border-slate-200 rounded-lg p-3.5 shadow-2xs space-y-3"
        >
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Record Quality Inspection & Quarantine Hold Control
          </h3>
          <UniversalProductSelector
            products={catalog}
            selectedProductId={selectedProd?.Product_ID}
            selectedProductCode={selectedProd?.productCode}
            selectedBrand={selectedProd?.brand}
            onSelectProduct={(snap) => setSelectedProd(snap)}
          />
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
            <div>
              <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
                Inspection Stage
              </label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as any)}
                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded"
              >
                <option value="INCOMING">Incoming Material</option>
                <option value="IN_PROCESS">In-Process (WIP)</option>
                <option value="FINISHED_GOODS">Finished Goods (GFG)</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
                Job Number
              </label>
              <input
                type="text"
                value={jobNo}
                onChange={(e) => setJobNo(e.target.value)}
                className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
                Batch / Pallet ID
              </label>
              <input
                type="text"
                value={batchOrPallet}
                onChange={(e) => setBatchOrPallet(e.target.value)}
                className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
                Inspected Qty
              </label>
              <input
                type="number"
                value={inspectedQty}
                onChange={(e) => setInspectedQty(Number(e.target.value))}
                className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
                Rejected Qty
              </label>
              <input
                type="number"
                value={rejectedQty}
                onChange={(e) => setRejectedQty(Number(e.target.value))}
                className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
                Decision / Hold
              </label>
              <div className="flex gap-1">
                <select
                  value={decision}
                  onChange={(e) => setDecision(e.target.value as any)}
                  className="w-full px-2 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded"
                >
                  <option value="ACCEPTED">ACCEPTED</option>
                  <option value="QUARANTINE_HOLD">QUARANTINE HOLD</option>
                  <option value="REJECTED">REJECTED</option>
                </select>
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shrink-0 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
        <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Quality Inspection Ledger & Quarantine Hold Status ({records.inspections.length} Inspections)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-100 text-slate-600 text-[10px] uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-2 px-2.5">ID</th>
                <th className="py-2 px-2.5">Stage</th>
                <th className="py-2 px-2.5">Job #</th>
                <th className="py-2 px-2.5">Product Code</th>
                <th className="py-2 px-2.5">Brand</th>
                <th className="py-2 px-2.5">Description</th>
                <th className="py-2 px-2.5">Batch / Pallet</th>
                <th className="py-2 px-2.5 text-right">Inspected</th>
                <th className="py-2 px-2.5 text-right">Accepted</th>
                <th className="py-2 px-2.5 text-right">Rejected</th>
                <th className="py-2 px-2.5 text-right">Quarantined</th>
                <th className="py-2 px-2.5">Decision</th>
                <th className="py-2 px-2.5">Corrective Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.inspections.map((qi: QualityInspectionRecord) => (
                <tr key={qi.inspectionId} className="hover:bg-slate-50">
                  <td className="py-2 px-2.5 font-mono font-bold text-slate-800">
                    {qi.inspectionId}
                  </td>
                  <td className="py-2 px-2.5 font-semibold">{qi.stage}</td>
                  <td className="py-2 px-2.5 font-mono text-blue-700">{qi.jobNumber}</td>
                  <td className="py-2 px-2.5 font-mono font-bold text-slate-900">
                    {qi.productCode}
                  </td>
                  <td className="py-2 px-2.5">{qi.brand}</td>
                  <td className="py-2 px-2.5 text-slate-600 max-w-xs truncate">
                    {qi.description}
                  </td>
                  <td className="py-2 px-2.5 font-mono">{qi.batchOrPallet}</td>
                  <td className="py-2 px-2.5 font-mono text-right">
                    {qi.inspectedQty.toLocaleString()} {qi.unit}
                  </td>
                  <td className="py-2 px-2.5 font-mono font-bold text-right text-emerald-700">
                    {qi.acceptedQty.toLocaleString()} {qi.unit}
                  </td>
                  <td className="py-2 px-2.5 font-mono font-bold text-right text-red-600">
                    {qi.rejectedQty.toLocaleString()} {qi.unit}
                  </td>
                  <td className="py-2 px-2.5 font-mono font-bold text-right text-amber-700">
                    {qi.quarantinedQty.toLocaleString()} {qi.unit}
                  </td>
                  <td className="py-2 px-2.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        qi.decision === 'ACCEPTED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : qi.decision === 'QUARANTINE_HOLD'
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {qi.decision}
                    </span>
                  </td>
                  <td className="py-2 px-2.5 text-slate-600">{qi.correctiveAction}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
