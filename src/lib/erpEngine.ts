/**
 * JTRONE6 LITE — SHARED ERP BUSINESS LOGIC, DUAL-UNIT CONVERSION,
 * PRODUCT IDENTITY, STOCK LEDGER, AGING, AND ANALYTICS ENGINE
 */

export interface ErpProductMasterRecord {
  Product_ID: number | string;
  'Product Code': string;
  PRODUCT_CODE: string;
  suppl: string; // Brand
  Brand: string;
  des: string; // Description
  Description: string;
  unit: string; // Base Unit (e.g. PCS, NOS, KG, RL)
  UNIT: string;
  df_unit: string | null; // Secondary Unit (e.g. CTN)
  deffr: number; // Conversion Factor: 1 df_unit = deffr base units
  u_id?: number | string | null;
  'BARCODE NUMBER'?: string | null;
  product_group: string;
  dept?: string;
  dept_name?: string;
  cat?: string;
  cat_name?: string;
  sub_name?: string;
  SEARCH_LABEL: string;
}

export interface DualUnitCalculationInput {
  enteredQty: number;
  selectedUnit: string;
  baseUnit: string;
  secondaryUnit?: string | null;
  conversionFactor?: number | null;
}

export interface DualUnitCalculationResult {
  valid: boolean;
  error?: string;
  selectedUnit: string;
  baseUnit: string;
  secondaryUnit: string | null;
  conversionFactor: number;
  enteredQty: number;
  baseQty: number;
  secondaryQty: number | null;
  hasDualUnit: boolean;
  displaySummary: string;
}

export type UnitFamilyKey = 'COUNT_PCS_NOS' | 'WEIGHT_KG' | 'LENGTH_MTR' | 'ROLLS_RL' | 'CARTON_CTN' | 'OTHER';

export interface UnitFamilySummary {
  family: UnitFamilyKey;
  unitLabel: string;
  totalQuantity: number;
  recordCount: number;
}

export type PalletStatus = 'OPEN_PARTIAL' | 'CLOSED_FULL';
export type PalletReceiptStatus = 'PENDING' | 'PARTIAL' | 'RECEIVED';

export interface ProductionFgPalletRow {
  id: string;
  pallet_uid: string;
  pallet_id: string;
  production_id: string;
  ID?: string;
  job_entry_uid?: string;
  'Job Number': number | string;
  job_no?: number | string;
  job_number: string;
  Product_ID: number | string;
  'Product Code': string;
  product_code: string;
  Brand: string;
  brand: string;
  Description: string;
  description: string;
  product_description: string;
  Machine: string;
  machine: string;
  machine_no: string;
  Department: string;
  department: string;
  shift?: 'DAY' | 'NIGHT';
  Pallet_No: string;
  pallet_no: string;
  barcode: string;
  Box_From: number;
  box_no_from?: number;
  Box_To: number;
  box_no_to?: number;
  ctn_range: string;
  Unit: string;
  unit: string;
  Base_Unit: string;
  Secondary_Unit: string | null;
  Conversion_Factor: number;
  entered_qty?: number;
  entered_unit?: string;
  qty2?: number | null;
  produced_qty: number;
  produced_base_qty: number;
  received_qty: number;
  variation_qty: number;
  gross_weight_kg?: number;
  net_weight_kg?: number;
  pallet_status: PalletStatus;
  receipt_status: PalletReceiptStatus;
  existing_pallet_ref?: string | null;
  is_shift_contribution_only?: boolean;
  qc_status?: string;
  target_bin?: string;
  pallet_label: string;
  LABEL?: string;
  Operator: string;
  operator: string;
  operator_name: string;
  Timestamp: string;
  created_at: string;
  received_by?: string;
  received_at?: string;
  idempotency_key?: string;
}

export type FgOutputPalletRecord = ProductionFgPalletRow;
export type ResolvedProductIdentity = ErpProductMasterRecord;


export interface StockLedgerEntry {
  ledger_uid: string;
  txn_type:
    | 'PURCHASE_RECEIPT'
    | 'BIN_TRANSFER'
    | 'MATERIAL_ISSUE'
    | 'WIP_CONSUMPTION'
    | 'FG_RECEIPT'
    | 'GFG_PUTAWAY'
    | 'GFG_RETRIEVAL'
    | 'CUSTOMER_DISPATCH'
    | 'CUSTOMER_RETURN'
    | 'STOCK_ADJUSTMENT';
  txn_ref: string;
  Product_ID: number | string;
  'Product Code': string;
  Brand: string;
  Description: string;
  batch_or_pallet: string;
  'Job Number'?: number | string | null;
  from_location: string;
  to_location: string;
  entered_qty: number;
  entered_unit: string;
  base_qty: number;
  base_unit: string;
  secondary_qty: number | null;
  secondary_unit: string | null;
  conversion_factor: number;
  user_id: string;
  remarks?: string;
  created_at: string;
}

export interface AgingThresholds {
  freshMaxDays: number; // default 7
  normalMaxDays: number; // default 30
  agingMaxDays: number; // default 60
  slowMaxDays: number; // default 90
}

export const DEFAULT_AGING_THRESHOLDS: AgingThresholds = {
  freshMaxDays: 7,
  normalMaxDays: 30,
  agingMaxDays: 60,
  slowMaxDays: 90,
};

/**
 * Infers realistic dual-unit packaging factor from product description when historical
 * transaction rows do not yet have a full product_master row.
 */
export function inferPackagingFromDescription(
  description: string,
  fallbackUnit = 'PCS'
): { baseUnit: string; secondaryUnit: string | null; conversionFactor: number; productGroup: string } {
  const upper = String(description || '').toUpperCase();
  const normFallback = String(fallbackUnit || 'PCS').toUpperCase().trim();

  // Detect product group from real descriptions in yzhxmxziucpiexuxemqa.supabase.co
  let productGroup = 'PAPER BAG';
  if (upper.includes('NAPKIN') || upper.includes('TISSUE')) productGroup = 'TISSUE & NAPKIN';
  else if (upper.includes('STRAW')) productGroup = 'STRAW';
  else if (upper.includes('FOIL') || upper.includes('ALUM') || upper.includes('CONT'))
    productGroup = 'ALUMINIUM & CONTAINERS';
  else if (upper.includes('PLATE') || upper.includes('LID') || upper.includes('REC CONT'))
    productGroup = 'RIGID PLASTICS & INJECTION';
  else if (upper.includes('CORE')) productGroup = 'RAW MATERIAL CORES';

  // e.g. "50X40PKT" -> 2000 NOS per CTN
  const pktMatch = upper.match(/(\d+)\s*P?C?S?\s*X\s*(\d+)\s*PKT/);
  if (pktMatch) {
    const a = Number(pktMatch[1]);
    const b = Number(pktMatch[2]);
    if (a > 0 && b > 0) {
      return {
        baseUnit: upper.includes('NAPKIN') ? 'NOS' : 'PCS',
        secondaryUnit: 'CTN',
        conversionFactor: a * b,
        productGroup,
      };
    }
  }

  // e.g. "1X250", "1X500PCS", "-250PCS", "250P"
  const ctnPcsMatch = upper.match(/(?:1X|-|\s)(\d{2,4})\s*P(?:CS)?\b/);
  if (ctnPcsMatch) {
    const factor = Number(ctnPcsMatch[1]);
    if (factor > 1) {
      return {
        baseUnit: 'PCS',
        secondaryUnit: 'CTN',
        conversionFactor: factor,
        productGroup,
      };
    }
  }

  // e.g. "1X6ROLLS" or "-6RL"
  const rollMatch = upper.match(/(?:1X|-)(\d+)\s*(?:ROLLS|RL)\b/);
  if (rollMatch) {
    const factor = Number(rollMatch[1]);
    if (factor > 1) {
      return {
        baseUnit: 'RL',
        secondaryUnit: 'CTN',
        conversionFactor: factor,
        productGroup,
      };
    }
  }

  // e.g. "-10KG"
  const kgMatch = upper.match(/-(\d+)\s*KG\b/);
  if (kgMatch) {
    const factor = Number(kgMatch[1]);
    if (factor > 1) {
      return {
        baseUnit: 'KG',
        secondaryUnit: 'CTN',
        conversionFactor: factor,
        productGroup,
      };
    }
  }

  if (normFallback === 'CTN') {
    return { baseUnit: 'PCS', secondaryUnit: 'CTN', conversionFactor: 250, productGroup };
  }

  return {
    baseUnit: normFallback || 'PCS',
    secondaryUnit: null,
    conversionFactor: 1,
    productGroup,
  };
}

/**
 * Returns the valid selectable units for a given product master record.
 * Never returns duplicate units or invalid secondary units when conversionFactor <= 1.
 */
export function getValidProductUnits(
  product?: Pick<ErpProductMasterRecord, 'unit' | 'df_unit' | 'deffr'> | null
): string[] {
  if (!product) return ['PCS'];
  const baseUnit = String(product.unit || 'PCS').trim().toUpperCase();
  const secUnit = product.df_unit ? String(product.df_unit).trim().toUpperCase() : '';
  const factor = Number(product.deffr ?? 1);

  if (!secUnit || secUnit === baseUnit || !Number.isFinite(factor) || factor <= 1) {
    return [baseUnit];
  }
  return [baseUnit, secUnit];
}

/**
 * Single authoritative Dual-Unit and Quantity Calculation Engine (Section 5).
 * Strictly one-way from the user's selected unit & entered quantity to prevent circular updates.
 */
export function calculateDualUnitQuantities(
  input: DualUnitCalculationInput
): DualUnitCalculationResult {
  const baseUnit = String(input.baseUnit || 'PCS').trim().toUpperCase();
  const secondaryUnit = input.secondaryUnit
    ? String(input.secondaryUnit).trim().toUpperCase()
    : null;
  const selectedUnit = String(input.selectedUnit || baseUnit).trim().toUpperCase();
  const enteredQty = Number(input.enteredQty);
  const rawFactor = Number(input.conversionFactor ?? 1);

  const hasDualUnit = Boolean(
    secondaryUnit &&
      secondaryUnit !== baseUnit &&
      Number.isFinite(rawFactor) &&
      rawFactor > 1
  );

  if (!Number.isFinite(enteredQty) || enteredQty < 0) {
    return {
      valid: false,
      error: 'Quantity must be a valid non-negative number.',
      selectedUnit,
      baseUnit,
      secondaryUnit: hasDualUnit ? secondaryUnit : null,
      conversionFactor: hasDualUnit ? rawFactor : 1,
      enteredQty: 0,
      baseQty: 0,
      secondaryQty: null,
      hasDualUnit,
      displaySummary: `0 ${baseUnit}`,
    };
  }

  // If user selected Secondary Unit, validate conversion factor strictly
  if (selectedUnit !== baseUnit) {
    if (!secondaryUnit || selectedUnit !== secondaryUnit) {
      return {
        valid: false,
        error: `Unit "${selectedUnit}" is not configured for this product (allowed: ${baseUnit}${
          secondaryUnit ? `, ${secondaryUnit}` : ''
        }).`,
        selectedUnit,
        baseUnit,
        secondaryUnit,
        conversionFactor: rawFactor,
        enteredQty,
        baseQty: 0,
        secondaryQty: null,
        hasDualUnit,
        displaySummary: `Invalid unit ${selectedUnit}`,
      };
    }
    if (!Number.isFinite(rawFactor) || rawFactor <= 0) {
      return {
        valid: false,
        error: 'Conversion factor (deffr) must be greater than zero for secondary unit conversion.',
        selectedUnit,
        baseUnit,
        secondaryUnit,
        conversionFactor: rawFactor,
        enteredQty,
        baseQty: 0,
        secondaryQty: null,
        hasDualUnit: false,
        displaySummary: 'Invalid conversion factor',
      };
    }

    const baseQty = Number((enteredQty * rawFactor).toFixed(4));
    const secondaryQty = Number(enteredQty.toFixed(4));
    return {
      valid: true,
      selectedUnit,
      baseUnit,
      secondaryUnit,
      conversionFactor: rawFactor,
      enteredQty,
      baseQty,
      secondaryQty,
      hasDualUnit: true,
      displaySummary: `${baseQty.toLocaleString()} ${baseUnit} / ${secondaryQty.toLocaleString()} ${secondaryUnit}`,
    };
  }

  // User selected Base Unit
  const baseQty = Number(enteredQty.toFixed(4));
  const secondaryQty = hasDualUnit ? Number((enteredQty / rawFactor).toFixed(4)) : null;

  return {
    valid: true,
    selectedUnit: baseUnit,
    baseUnit,
    secondaryUnit: hasDualUnit ? secondaryUnit : null,
    conversionFactor: hasDualUnit ? rawFactor : 1,
    enteredQty,
    baseQty,
    secondaryQty,
    hasDualUnit,
    displaySummary:
      hasDualUnit && secondaryQty !== null
        ? `${baseQty.toLocaleString()} ${baseUnit} / ${secondaryQty.toLocaleString()} ${secondaryUnit}`
        : `${baseQty.toLocaleString()} ${baseUnit}`,
  };
}

/**
 * Formats a stored stock balance into a dual-unit display string (e.g. "1,000 PCS / 4 CTN")
 * without adding the two quantities together.
 */
export function formatDualUnitBalance(
  storedQty: number,
  storedUnit: string,
  product?: Pick<ErpProductMasterRecord, 'unit' | 'df_unit' | 'deffr'> | null
): {
  baseQty: number;
  baseUnit: string;
  secondaryQty: number | null;
  secondaryUnit: string | null;
  factor: number;
  formatted: string;
} {
  const cleanQty = Number(storedQty || 0);
  const normStoredUnit = String(storedUnit || product?.unit || 'PCS')
    .trim()
    .toUpperCase();

  if (!product) {
    return {
      baseQty: cleanQty,
      baseUnit: normStoredUnit,
      secondaryQty: null,
      secondaryUnit: null,
      factor: 1,
      formatted: `${cleanQty.toLocaleString()} ${normStoredUnit}`,
    };
  }

  const res = calculateDualUnitQuantities({
    enteredQty: cleanQty,
    selectedUnit: normStoredUnit === String(product.df_unit || '').toUpperCase()
      ? String(product.df_unit).toUpperCase()
      : String(product.unit || normStoredUnit).toUpperCase(),
    baseUnit: product.unit || normStoredUnit,
    secondaryUnit: product.df_unit,
    conversionFactor: product.deffr,
  });

  return {
    baseQty: res.baseQty,
    baseUnit: res.baseUnit,
    secondaryQty: res.secondaryQty,
    secondaryUnit: res.secondaryUnit,
    factor: res.conversionFactor,
    formatted: res.displaySummary,
  };
}

/**
 * Resolves a product by Product_ID first, or by composite (Product Code + Brand) so that
 * duplicate Product Codes under different Brands are never conflated.
 */
export function resolveProductIdentity(
  catalog: ErpProductMasterRecord[],
  lookup: {
    productId?: number | string | null;
    productCode?: string | null;
    brand?: string | null;
    barcode?: string | null;
  }
): ErpProductMasterRecord | undefined {
  if (!Array.isArray(catalog) || catalog.length === 0) return undefined;

  if (lookup.productId !== undefined && lookup.productId !== null && String(lookup.productId) !== '') {
    const byId = catalog.find((p) => String(p.Product_ID) === String(lookup.productId));
    if (byId) return byId;
  }

  if (lookup.barcode && String(lookup.barcode).trim()) {
    const bc = String(lookup.barcode).trim().toUpperCase();
    const byBarcode = catalog.find(
      (p) => String(p['BARCODE NUMBER'] || '').trim().toUpperCase() === bc
    );
    if (byBarcode) return byBarcode;
  }

  const code = String(lookup.productCode || '').trim().toUpperCase();
  const brand = String(lookup.brand || '').trim().toUpperCase();

  if (code && brand) {
    const exactComposite = catalog.find(
      (p) =>
        p['Product Code'].trim().toUpperCase() === code &&
        p.Brand.trim().toUpperCase() === brand
    );
    if (exactComposite) return exactComposite;
  }

  if (code) {
    return catalog.find((p) => p['Product Code'].trim().toUpperCase() === code);
  }

  return undefined;
}

/**
 * Normalizes unit strings into strict measurement families (Section 7A).
 * PCS and NOS are normalized as equivalent count units (`COUNT_PCS_NOS`),
 * while KG, MTR, RL, CTN remain strictly separate so incompatible units are never summed.
 */
export function normalizeUnitFamily(rawUnit: string | null | undefined): {
  family: UnitFamilyKey;
  unitLabel: string;
} {
  const u = String(rawUnit || 'PCS').trim().toUpperCase();
  if (u === 'PCS' || u === 'NOS' || u === 'PC' || u === 'NO' || u === 'PIECE' || u === 'PIECES') {
    return { family: 'COUNT_PCS_NOS', unitLabel: 'PCS/NOS' };
  }
  if (u === 'KG' || u === 'KGS' || u === 'KILO' || u === 'KILOGRAM') {
    return { family: 'WEIGHT_KG', unitLabel: 'KG' };
  }
  if (u === 'MTR' || u === 'MTRS' || u === 'METER' || u === 'METERS' || u === 'M') {
    return { family: 'LENGTH_MTR', unitLabel: 'MTR' };
  }
  if (u === 'RL' || u === 'ROLL' || u === 'ROLLS') {
    return { family: 'ROLLS_RL', unitLabel: 'RL' };
  }
  if (u === 'CTN' || u === 'CARTON' || u === 'CARTONS' || u === 'BOX') {
    return { family: 'CARTON_CTN', unitLabel: 'CTN' };
  }
  return { family: 'OTHER', unitLabel: u || 'UNIT' };
}

/**
 * Aggregates a list of quantity records into separate totals by compatible unit family.
 * Guarantees that PCS/NOS, KG, MTR, RL, and CTN are NEVER summed into a single meaningless number.
 */
export function aggregateQuantitiesByUnitFamily<T>(
  items: T[],
  getQty: (item: T) => number,
  getUnit: (item: T) => string | null | undefined
): UnitFamilySummary[] {
  const map = new Map<string, UnitFamilySummary>();

  for (const item of items) {
    const qty = Number(getQty(item) || 0);
    if (!Number.isFinite(qty) || qty === 0) continue;
    const { family, unitLabel } = normalizeUnitFamily(getUnit(item));
    const key = `${family}:${unitLabel}`;
    const existing = map.get(key);
    if (existing) {
      existing.totalQuantity = Number((existing.totalQuantity + qty).toFixed(2));
      existing.recordCount += 1;
    } else {
      map.set(key, {
        family,
        unitLabel,
        totalQuantity: Number(qty.toFixed(2)),
        recordCount: 1,
      });
    }
  }

  return Array.from(map.values());
}

/**
 * Calculates FG Receipt status and remaining pallet quantities (Module E).
 * Prevents over-receipt or double-receipt beyond Produced Quantity.
 */
export function calculatePalletReceiptTransition(params: {
  producedQty: number;
  previouslyReceivedQty?: number;
  previousReceivedQty?: number;
  receiptQtyNow?: number;
  receiveNowQty?: number;
}): {
  valid: boolean;
  error?: string;
  newReceivedQty: number;
  remainingQty: number;
  variationQty: number;
  isMismatch: boolean;
  receiptStatus: 'PENDING' | 'PARTIAL' | 'RECEIVED';
} {
  const produced = Number(params.producedQty || 0);
  const prevReceived = Number(params.previouslyReceivedQty ?? params.previousReceivedQty ?? 0);
  const nowQty = Number(params.receiptQtyNow ?? params.receiveNowQty ?? 0);
  const currentRemaining = Math.max(0, Number((produced - prevReceived).toFixed(4)));

  if (!Number.isFinite(nowQty) || nowQty <= 0) {
    return {
      valid: false,
      error: 'Receipt quantity must be greater than zero.',
      newReceivedQty: prevReceived,
      remainingQty: currentRemaining,
      variationQty: currentRemaining,
      isMismatch: currentRemaining !== 0,
      receiptStatus: prevReceived > 0 ? 'PARTIAL' : 'PENDING',
    };
  }

  if (nowQty > currentRemaining + 0.0001) {
    return {
      valid: false,
      error: `Receipt quantity (${nowQty}) cannot exceed remaining pallet quantity (${currentRemaining}).`,
      newReceivedQty: prevReceived,
      remainingQty: currentRemaining,
      variationQty: currentRemaining,
      isMismatch: true,
      receiptStatus: prevReceived > 0 ? 'PARTIAL' : 'PENDING',
    };
  }

  const newReceivedQty = Number((prevReceived + nowQty).toFixed(4));
  const remainingQty = Math.max(0, Number((produced - newReceivedQty).toFixed(4)));
  const receiptStatus: 'PENDING' | 'PARTIAL' | 'RECEIVED' =
    remainingQty === 0 ? 'RECEIVED' : newReceivedQty > 0 ? 'PARTIAL' : 'PENDING';

  return {
    valid: true,
    newReceivedQty,
    remainingQty,
    variationQty: remainingQty,
    isMismatch: remainingQty !== 0,
    receiptStatus,
  };
}

/**
 * Calculates both Original Stock Age and Current Bin Age (Section 7C).
 * A bin transfer updates currentBinPlacementTimestamp without resetting originalReceiptTimestamp.
 */
export function calculateStockAndBinAging(params: {
  originalReceiptTimestamp: string;
  currentBinPlacementTimestamp?: string | null;
  referenceNowMs?: number;
  thresholds?: AgingThresholds;
}): {
  totalStockAgeDays: number;
  currentBinAgeDays: number;
  stockAgingCategory: '0-7 Days' | '8-30 Days' | '31-60 Days' | '61-90 Days' | '90+ Days';
  binAgingCategory: '0-7 Days' | '8-30 Days' | '31-60 Days' | '61-90 Days' | '90+ Days';
} {
  const nowMs = params.referenceNowMs ?? Date.now();
  const thresholds = params.thresholds ?? DEFAULT_AGING_THRESHOLDS;

  const parseSafeMs = (ts?: string | null, fallbackMs = nowMs) => {
    if (!ts) return fallbackMs;
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? fallbackMs : parsed;
  };

  const origMs = parseSafeMs(params.originalReceiptTimestamp, nowMs);
  const binMs = parseSafeMs(
    params.currentBinPlacementTimestamp || params.originalReceiptTimestamp,
    origMs
  );

  const totalStockAgeDays = Math.max(0, Math.floor((nowMs - origMs) / (1000 * 60 * 60 * 24)));
  const currentBinAgeDays = Math.max(0, Math.floor((nowMs - binMs) / (1000 * 60 * 60 * 24)));

  const classify = (days: number) => {
    if (days <= thresholds.freshMaxDays) return '0-7 Days';
    if (days <= thresholds.normalMaxDays) return '8-30 Days';
    if (days <= thresholds.agingMaxDays) return '31-60 Days';
    if (days <= thresholds.slowMaxDays) return '61-90 Days';
    return '90+ Days';
  };

  return {
    totalStockAgeDays,
    currentBinAgeDays,
    stockAgingCategory: classify(totalStockAgeDays),
    binAgingCategory: classify(currentBinAgeDays),
  };
}

/**
 * Normalizes messy bin strings (e.g. "2: G1AO4104" or "G1AO1404\n") from historical rows
 * into clean canonical Rack/Bin codes while preserving lookup matching.
 */
export function normalizeBinCode(rawBin: string | null | undefined): string {
  if (!rawBin) return '';
  return String(rawBin)
    .replace(/^\d+\s*:\s*/, '')
    .replace(/[\r\n]+/g, '')
    .trim()
    .toUpperCase();
}

export type WarehouseBinCategory = 'G1_MAIN_RACK' | 'MULTI_ITEM_BIN_AREA';

export interface ClassifiedWarehouseBin {
  binCode: string;
  category: WarehouseBinCategory;
  isMainWarehouseG1: boolean;
  allowsMultiItems: boolean;
  subZone: 'G1_RACK' | 'M_SERIES_AREA' | 'G_SERIES_AREA' | 'OUT_YARD_AREA' | 'WIP_STAGE_AREA';
  rowLabel: string;
  seatLabel: string;
  seatOrder: number;
}

/**
 * Classifies a warehouse bin according to JTRONE6 warehouse rules:
 * - Bins starting with "G1" (e.g. G1AA2300, G1AO1002, G1AO4104) are MAIN WAREHOUSE RACK BINS.
 * - All other bins (MA01..MN10, GA01..GD01, OUT AA 00..OUT AN 03, WIP*, CCFWH*, etc.)
 *   are CREATED MULTI-ITEM BIN AREAS where multiple items/batches can be stored and added.
 */
export function classifyWarehouseBin(rawBin: string | null | undefined): ClassifiedWarehouseBin {
  const binCode = normalizeBinCode(rawBin) || 'UNASSIGNED';
  const isMainWarehouseG1 = binCode.startsWith('G1');

  if (isMainWarehouseG1) {
    // e.g. G1AO4104 -> rowLabel = "G1AO", seatLabel = "4104"
    // e.g. G1AA-01  -> rowLabel = "G1AA", seatLabel = "01"
    const rowLabel = binCode.slice(0, 4);
    const rest = binCode.slice(4).replace(/^[-_\s]+/, '') || '01';
    const numericOrder = parseInt(rest.replace(/\D/g, ''), 10);
    return {
      binCode,
      category: 'G1_MAIN_RACK',
      isMainWarehouseG1: true,
      allowsMultiItems: true,
      subZone: 'G1_RACK',
      rowLabel,
      seatLabel: rest,
      seatOrder: Number.isFinite(numericOrder) ? numericOrder : 1,
    };
  }

  // Created Multi-Item Bin Areas:
  // 1. OUT AA 00 .. OUT AN 03
  if (binCode.startsWith('OUT ')) {
    const parts = binCode.split(/\s+/);
    const rowLabel = parts.length >= 2 ? `${parts[0]} ${parts[1]}` : 'OUT';
    const seatLabel = parts.slice(2).join('') || '00';
    const numericOrder = parseInt(seatLabel.replace(/\D/g, ''), 10);
    return {
      binCode,
      category: 'MULTI_ITEM_BIN_AREA',
      isMainWarehouseG1: false,
      allowsMultiItems: true,
      subZone: 'OUT_YARD_AREA',
      rowLabel,
      seatLabel,
      seatOrder: Number.isFinite(numericOrder) ? numericOrder : 0,
    };
  }

  // 2. M-Series Multi-Item Bin Areas (MA01..MN10)
  if (/^M[A-Z]\d+$/.test(binCode)) {
    const rowLabel = binCode.slice(0, 2);
    const seatLabel = binCode.slice(2);
    const numericOrder = parseInt(seatLabel, 10);
    return {
      binCode,
      category: 'MULTI_ITEM_BIN_AREA',
      isMainWarehouseG1: false,
      allowsMultiItems: true,
      subZone: 'M_SERIES_AREA',
      rowLabel,
      seatLabel,
      seatOrder: Number.isFinite(numericOrder) ? numericOrder : 1,
    };
  }

  // 3. G-Series Bin Areas (GA01..GD01, GDOT)
  if (/^G[A-Z]/.test(binCode)) {
    const rowLabel = binCode.slice(0, 2);
    const seatLabel = binCode.slice(2) || '01';
    const numericOrder = parseInt(seatLabel.replace(/\D/g, ''), 10);
    return {
      binCode,
      category: 'MULTI_ITEM_BIN_AREA',
      isMainWarehouseG1: false,
      allowsMultiItems: true,
      subZone: 'G_SERIES_AREA',
      rowLabel,
      seatLabel,
      seatOrder: Number.isFinite(numericOrder) ? numericOrder : 1,
    };
  }

  // 4. WIP / Floor / Special Created Bin Areas (WIP*, CCFWH06, NIPWH05, etc.)
  const match = binCode.match(/^([A-Z]+)(\d*)$/);
  const rowLabel = binCode.startsWith('WIP') ? 'WIP' : match?.[1]?.slice(0, 5) || 'AREA';
  const seatLabel = binCode.startsWith('WIP') ? binCode.slice(3) || binCode : match?.[2] || binCode;
  const numericOrder = parseInt(seatLabel.replace(/\D/g, ''), 10);

  return {
    binCode,
    category: 'MULTI_ITEM_BIN_AREA',
    isMainWarehouseG1: false,
    allowsMultiItems: true,
    subZone: 'WIP_STAGE_AREA',
    rowLabel,
    seatLabel,
    seatOrder: Number.isFinite(numericOrder) ? numericOrder : 99,
  };
}

/**
 * Eliminates the legacy AppSheet Naming Split-Brain between "ID", "production_id",
 * and "job_entry_uid" on production_entry, production_fg_output, and production_rm_consumption.
 */
export function syncProductionForeignKeys<T extends Record<string, any>>(
  record: T,
  fallbackParentId?: string
): T & { ID: string; production_id: string; job_entry_uid: string } {
  const canonicalId = String(
    record.production_id ||
      record.ID ||
      record.job_entry_uid ||
      fallbackParentId ||
      `PRD-${Date.now().toString(36).toUpperCase()}`
  ).trim();

  return {
    ...record,
    ID: canonicalId,
    production_id: canonicalId,
    job_entry_uid: canonicalId,
  };
}

/**
 * Module 4 — Fresh Pallet vs. Partial Pallet Continuation Engine.
 * Supports:
 * 1. Starting a brand-new pallet (existing_pallet_ref is null/empty) -> auto-increments Pallet N.
 * 2. Continuing an existing OPEN_PARTIAL pallet from a previous shift (existing_pallet_ref set):
 *    - Updates the master physical pallet's cumulative produced_qty, box_no_to, variation_qty,
 *      and flips pallet_status to 'CLOSED_FULL' (or keeps 'OPEN_PARTIAL' if still partial).
 *    - Also records the shift contribution row linked to the current shift's production_id
 *      so shift-level production tracking (TOTAL_PRODUCED_QTY) is accurate and no UI row vanishes.
 */
export function executePartialPalletContinuation(params: {
  existingPallets: ProductionFgPalletRow[];
  productionId: string;
  jobNo: number | string;
  productId?: number | string;
  productCode: string;
  brand: string;
  description: string;
  department: string;
  machine: string;
  unit: string;
  baseUnit?: string;
  secondaryUnit?: string | null;
  conversionFactor?: number;
  addedProducedQty: number;
  boxFrom: number;
  boxTo: number;
  targetPalletStatus: PalletStatus;
  existingPalletRef?: string | null;
  operator: string;
  timestamp?: string;
  idempotencyKey?: string;
}): {
  valid: boolean;
  error?: string;
  updatedPallets: ProductionFgPalletRow[];
  createdOrUpdatedMasterPallet?: ProductionFgPalletRow;
  shiftContributionRow?: ProductionFgPalletRow;
} {
  const addedQty = Number(params.addedProducedQty || 0);
  if (!Number.isFinite(addedQty) || addedQty <= 0) {
    return {
      valid: false,
      error: 'Pallet produced quantity must be greater than zero.',
      updatedPallets: params.existingPallets,
    };
  }

  const ts = params.timestamp || new Date().toISOString();
  const canonicalProdId = String(params.productionId || `PRD-${Date.now().toString(36).toUpperCase()}`);
  const factor = Number(params.conversionFactor || 1);
  const baseUnit = params.baseUnit || params.unit || 'PCS';
  const idemKey = params.idempotencyKey || `IDEM-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  // CASE A: Continuing an existing OPEN_PARTIAL pallet
  if (params.existingPalletRef && params.existingPalletRef.trim()) {
    const refId = params.existingPalletRef.trim();
    const targetIdx = params.existingPallets.findIndex(
      (p) => (p.pallet_id || p.pallet_uid) === refId
    );
    if (targetIdx === -1) {
      return {
        valid: false,
        error: `Referenced partial pallet "${refId}" not found.`,
        updatedPallets: params.existingPallets,
      };
    }

    const master = params.existingPallets[targetIdx];
    const currentStatus = master.pallet_status || 'CLOSED_FULL';
    if (currentStatus !== 'OPEN_PARTIAL') {
      return {
        valid: false,
        error: `Pallet "${master.Pallet_No}" is already ${currentStatus} and cannot be topped up as a partial pallet.`,
        updatedPallets: params.existingPallets,
      };
    }

    const newCumulativeQty = Number((Number(master.produced_qty || 0) + addedQty).toFixed(4));
    const newCumulativeBaseQty = Number((newCumulativeQty * (master.Unit === master.Secondary_Unit ? factor : 1)).toFixed(4));
    const newBoxTo = Math.max(Number(master.Box_To || 1), Number(params.boxTo || master.Box_To || 1));
    const newVariation = Math.max(0, Number((newCumulativeQty - Number(master.received_qty || 0)).toFixed(4)));
    const nextPalletStatus: PalletStatus = params.targetPalletStatus;
    const updatedLabel = `${master.Pallet_No} | Boxes ${master.Box_From}-${newBoxTo} | Job #${params.jobNo} | ${params.productCode} | ${newCumulativeQty} ${master.Unit} | ${nextPalletStatus}`;

    const updatedMaster: ProductionFgPalletRow = {
      ...master,
      id: master.id || master.pallet_id || master.pallet_uid,
      pallet_id: master.pallet_id || master.pallet_uid || master.id,
      pallet_uid: master.pallet_uid || master.pallet_id || master.id,
      Box_To: newBoxTo,
      box_no_to: newBoxTo,
      ctn_range: `${master.Box_From}-${newBoxTo}`,
      produced_qty: newCumulativeQty,
      produced_base_qty: newCumulativeBaseQty,
      entered_qty: newCumulativeQty,
      variation_qty: newVariation,
      pallet_status: nextPalletStatus,
      pallet_label: updatedLabel,
      LABEL: updatedLabel,
      Operator: `${master.Operator} + ${params.operator}`,
      operator: `${master.Operator} + ${params.operator}`,
      operator_name: `${master.Operator} + ${params.operator}`,
      Timestamp: ts,
      created_at: ts,
    };

    const contributionUid = `PLT-TOPUP-${Date.now().toString(36).toUpperCase()}`;
    const contributionLabel = `${master.Pallet_No} (Top-Up -> ${refId}) | +${addedQty} ${params.unit} | ${nextPalletStatus}`;
    const shiftContributionRow: ProductionFgPalletRow = {
      id: contributionUid,
      pallet_uid: contributionUid,
      pallet_id: contributionUid,
      production_id: canonicalProdId,
      ID: canonicalProdId,
      job_entry_uid: canonicalProdId,
      'Job Number': params.jobNo,
      job_no: params.jobNo,
      job_number: String(params.jobNo),
      Product_ID: params.productId ?? master.Product_ID ?? 1,
      'Product Code': params.productCode,
      product_code: params.productCode,
      Brand: params.brand,
      brand: params.brand,
      Description: params.description,
      description: params.description,
      product_description: params.description,
      Machine: params.machine,
      machine: params.machine,
      machine_no: params.machine,
      Department: params.department,
      department: params.department,
      Pallet_No: `${master.Pallet_No} (Top-Up)`,
      pallet_no: `${master.Pallet_No} (Top-Up)`,
      barcode: `${master.barcode || refId}-TOPUP`,
      Box_From: params.boxFrom,
      box_no_from: params.boxFrom,
      Box_To: newBoxTo,
      box_no_to: newBoxTo,
      ctn_range: `${params.boxFrom}-${newBoxTo}`,
      Unit: params.unit,
      unit: params.unit,
      Base_Unit: baseUnit,
      Secondary_Unit: params.secondaryUnit ?? null,
      Conversion_Factor: factor,
      entered_qty: addedQty,
      entered_unit: params.unit,
      qty2: factor > 1 ? Number((addedQty / factor).toFixed(4)) : null,
      produced_qty: addedQty,
      produced_base_qty: addedQty,
      received_qty: 0,
      variation_qty: 0,
      pallet_status: nextPalletStatus,
      receipt_status: 'RECEIVED',
      existing_pallet_ref: refId,
      is_shift_contribution_only: true,
      qc_status: 'APPROVED',
      target_bin: master.target_bin || 'G1AA-01',
      pallet_label: contributionLabel,
      LABEL: contributionLabel,
      Operator: params.operator,
      operator: params.operator,
      operator_name: params.operator,
      Timestamp: ts,
      created_at: ts,
      idempotency_key: idemKey,
    };

    const nextList = [...params.existingPallets];
    nextList[targetIdx] = updatedMaster;
    nextList.unshift(shiftContributionRow);

    return {
      valid: true,
      updatedPallets: nextList,
      createdOrUpdatedMasterPallet: updatedMaster,
      shiftContributionRow,
    };
  }

  // CASE B: Starting a brand-new pallet for this Job
  const jobPallets = params.existingPallets.filter(
    (p) =>
      String(p['Job Number'] ?? p.job_no ?? p.job_number) === String(params.jobNo) &&
      !p.is_shift_contribution_only
  );
  const nextPalletSeq = jobPallets.length + 1;
  const palletNoStr = `Pallet ${nextPalletSeq}`;
  const palletUid = `PLT-${params.jobNo}-${String(nextPalletSeq).padStart(2, '0')}-${Date.now().toString(36).slice(-3).toUpperCase()}`;
  const labelStr = `${palletNoStr} | Boxes ${params.boxFrom}-${params.boxTo} | Job #${params.jobNo} | ${params.productCode} | ${addedQty} ${params.unit} | ${params.targetPalletStatus}`;

  const freshPallet: ProductionFgPalletRow = {
    id: palletUid,
    pallet_uid: palletUid,
    pallet_id: palletUid,
    production_id: canonicalProdId,
    ID: canonicalProdId,
    job_entry_uid: canonicalProdId,
    'Job Number': params.jobNo,
    job_no: params.jobNo,
    job_number: String(params.jobNo),
    Product_ID: params.productId ?? 1,
    'Product Code': params.productCode,
    product_code: params.productCode,
    Brand: params.brand,
    brand: params.brand,
    Description: params.description,
    description: params.description,
    product_description: params.description,
    Machine: params.machine,
    machine: params.machine,
    machine_no: params.machine,
    Department: params.department,
    department: params.department,
    Pallet_No: palletNoStr,
    pallet_no: palletNoStr,
    barcode: `GFG-BC-${params.jobNo}-${String(nextPalletSeq).padStart(2, '0')}`,
    Box_From: params.boxFrom,
    box_no_from: params.boxFrom,
    Box_To: params.boxTo,
    box_no_to: params.boxTo,
    ctn_range: `${params.boxFrom}-${params.boxTo}`,
    Unit: params.unit,
    unit: params.unit,
    Base_Unit: baseUnit,
    Secondary_Unit: params.secondaryUnit ?? null,
    Conversion_Factor: factor,
    entered_qty: addedQty,
    entered_unit: params.unit,
    qty2: factor > 1 ? Number((addedQty / factor).toFixed(4)) : null,
    produced_qty: addedQty,
    produced_base_qty: addedQty,
    received_qty: 0,
    variation_qty: addedQty,
    pallet_status: params.targetPalletStatus,
    receipt_status: 'PENDING',
    existing_pallet_ref: null,
    is_shift_contribution_only: false,
    qc_status: params.targetPalletStatus === 'CLOSED_FULL' ? 'APPROVED' : 'PENDING_QC',
    target_bin: params.targetPalletStatus === 'CLOSED_FULL' ? 'G1AA-01' : 'STAGE-01',
    pallet_label: labelStr,
    LABEL: labelStr,
    Operator: params.operator,
    operator: params.operator,
    operator_name: params.operator,
    Timestamp: ts,
    created_at: ts,
    idempotency_key: idemKey,
  };

  return {
    valid: true,
    updatedPallets: [freshPallet, ...params.existingPallets],
    createdOrUpdatedMasterPallet: freshPallet,
  };
}

/**
 * Module 5 — Strict Warehouse FG Receipt Filtering (`Valid If` Business Rule):
 * Warehouse operators can ONLY view and receive pallets where:
 *   1. pallet_status === 'CLOSED_FULL'
 *   2. receipt_status IN ('PENDING', 'PARTIAL')
 * Pallets with pallet_status === 'OPEN_PARTIAL' NEVER appear in the Warehouse FG Receipt queue.
 */
export function filterWarehouseReceivablePallets(
  pallets: ProductionFgPalletRow[]
): ProductionFgPalletRow[] {
  return pallets.filter((p) => {
    if (p.is_shift_contribution_only) return false;
    const palletStatus = p.pallet_status || 'CLOSED_FULL';
    const receiptStatus = p.receipt_status || 'PENDING';
    return (
      palletStatus === 'CLOSED_FULL' &&
      (receiptStatus === 'PENDING' || receiptStatus === 'PARTIAL')
    );
  });
}

export const ENTERPRISE_STORAGE_KEY = 'jtrone6_lite_enterprise_records_v2';

/**
 * Checks whether a candidate ID is actually a generic human pallet label like "Pallet 1",
 * which is NOT unique across different jobs and must never be used as a primary key (`id`, `pallet_id`, `pallet_uid`).
 */
function isGenericPalletLabel(val: unknown): boolean {
  if (val === undefined || val === null) return true;
  const s = String(val).trim();
  if (!s) return true;
  return /^pallet\s*\d+/i.test(s);
}

/**
 * Normalizes any raw pallet object (from Production Entry, Warehouse FG Receipt, or legacy localStorage)
 * into a unified ProductionFgPalletRow with a guaranteed non-generic primary key (`id` === `pallet_id` === `pallet_uid`).
 */
export function normalizeEnterprisePalletRecord(
  raw: Record<string, any>,
  index = 0
): ProductionFgPalletRow {
  const produced = Number(raw.produced_qty ?? raw.producedQty ?? 0);
  const received = Number(raw.received_qty ?? raw.receivedQty ?? 0);
  const variation = Number(
    raw.variation_qty ?? raw.variationQty ?? Math.max(0, produced - received)
  );
  const palletStatus: PalletStatus =
    raw.pallet_status === 'OPEN_PARTIAL' || raw.palletStatus === 'OPEN_PARTIAL'
      ? 'OPEN_PARTIAL'
      : 'CLOSED_FULL';
  const receiptStatus: PalletReceiptStatus =
    raw.receipt_status ||
    raw.receiptStatus ||
    (received === 0 ? 'PENDING' : received < produced ? 'PARTIAL' : 'RECEIVED');

  const jobNumRaw =
    raw['Job Number'] ?? raw.job_no ?? raw.job_number ?? raw.jobNumber ?? 2604101;
  const jobNumStr = String(jobNumRaw).trim() || '2604101';

  // Pick a genuine unique UID (never allow "Pallet 1" to become id / pallet_id / pallet_uid)
  const rawUidCandidate = [raw.pallet_uid, raw.pallet_id, raw.id].find(
    (c) => !isGenericPalletLabel(c)
  );
  const uniqueId = String(
    rawUidCandidate || `PLT-${jobNumStr}-${String(index + 1).padStart(2, '0')}`
  ).trim();

  const palletNo = String(
    raw.Pallet_No || raw.pallet_no || raw.palletNo || `Pallet ${index + 1}`
  ).trim();
  const prodId = String(
    raw.production_id || raw.productionId || raw.job_entry_uid || raw.ID || uniqueId
  ).trim();
  const prodCode = String(
    raw['Product Code'] || raw.product_code || raw.productCode || 'UNKNOWN'
  ).trim();
  const brand = String(raw.Brand || raw.brand || 'HOTPACK').trim();
  const desc = String(
    raw.Description ||
      raw.description ||
      raw.product_description ||
      raw.productDescription ||
      prodCode
  ).trim();
  const dept = String(raw.Department || raw.department || 'PAPER BAG').trim();
  const machine = String(
    raw.Machine || raw.machine || raw.machine_no || 'PM15210042'
  ).trim();
  const operator = String(
    raw.Operator || raw.operator || raw.operator_name || 'HPD20322'
  ).trim();
  const unit = String(raw.Unit || raw.unit || 'CTN').trim();
  const boxFrom = Number(raw.Box_From ?? raw.box_no_from ?? raw.boxNumberFrom ?? 1) || 1;
  const boxTo =
    Number(raw.Box_To ?? raw.box_no_to ?? raw.boxNumberTo ?? (produced > 0 ? produced : 20)) ||
    20;
  const ctnRange = String(raw.ctn_range || `${boxFrom}-${boxTo}`);
  const ts = String(raw.Timestamp || raw.created_at || raw.timestamp || '2026-10-28T08:00:00Z');
  const labelStr = String(
    raw.pallet_label ||
      raw.LABEL ||
      `${palletNo} | Boxes ${boxFrom}-${boxTo} | Job #${jobNumStr} | ${prodCode} | ${produced} ${unit} | ${palletStatus}`
  );
  const barcodeCandidate = raw.barcode && !isGenericPalletLabel(raw.barcode) ? raw.barcode : null;
  const barcode = String(barcodeCandidate || `GFG-BC-${uniqueId}`);

  return {
    ...raw,
    id: uniqueId,
    pallet_uid: uniqueId,
    pallet_id: uniqueId,
    production_id: prodId,
    ID: prodId,
    job_entry_uid: prodId,
    'Job Number': Number(jobNumStr) || jobNumStr,
    job_no: Number(jobNumStr) || jobNumStr,
    job_number: jobNumStr,
    Product_ID: raw.Product_ID ?? 1,
    'Product Code': prodCode,
    product_code: prodCode,
    Brand: brand,
    brand,
    Description: desc,
    description: desc,
    product_description: desc,
    Machine: machine,
    machine,
    machine_no: machine,
    Department: dept,
    department: dept,
    shift: raw.shift === 'NIGHT' ? 'NIGHT' : 'DAY',
    Pallet_No: palletNo,
    pallet_no: palletNo,
    barcode,
    Box_From: boxFrom,
    box_no_from: boxFrom,
    Box_To: boxTo,
    box_no_to: boxTo,
    ctn_range: ctnRange,
    Unit: unit,
    unit,
    Base_Unit: String(raw.Base_Unit || unit),
    Secondary_Unit: raw.Secondary_Unit ?? 'CTN',
    Conversion_Factor: Number(raw.Conversion_Factor || 250),
    produced_qty: produced,
    produced_base_qty: Number(raw.produced_base_qty ?? produced),
    received_qty: received,
    variation_qty: variation,
    gross_weight_kg: Number(raw.gross_weight_kg ?? raw.grossWeightKg ?? 0),
    net_weight_kg: Number(raw.net_weight_kg ?? raw.netWeightKg ?? 0),
    pallet_status: palletStatus,
    receipt_status: receiptStatus,
    existing_pallet_ref: raw.existing_pallet_ref ?? raw.existingPalletRef ?? null,
    is_shift_contribution_only: Boolean(raw.is_shift_contribution_only),
    qc_status: String(raw.qc_status || (palletStatus === 'CLOSED_FULL' ? 'APPROVED' : 'PENDING_QC')),
    target_bin: String(raw.target_bin || (palletStatus === 'CLOSED_FULL' ? 'G1AA-01' : 'STAGE-01')),
    pallet_label: labelStr,
    LABEL: labelStr,
    Operator: operator,
    operator,
    operator_name: operator,
    Timestamp: ts,
    created_at: ts,
  };
}

/**
 * Normalizes and strictly deduplicates an array of pallet records so no two pallets
 * can ever share the same `id`, `pallet_id`, or `pallet_uid`.
 */
export function normalizeEnterprisePalletList(
  rawList: unknown[]
): ProductionFgPalletRow[] {
  const seenUids = new Set<string>();
  return rawList.map((item, idx) => {
    const normalized = normalizeEnterprisePalletRecord(
      (item && typeof item === 'object' ? item : {}) as Record<string, any>,
      idx
    );
    let uid = normalized.id;
    if (seenUids.has(uid)) {
      uid = `${uid}-${idx + 1}`;
    }
    seenUids.add(uid);
    return {
      ...normalized,
      id: uid,
      pallet_id: uid,
      pallet_uid: uid,
    };
  });
}

export const DEFAULT_ENTERPRISE_PALLETS: ProductionFgPalletRow[] = normalizeEnterprisePalletList([
  {
    id: 'PLT-2604101-01',
    pallet_uid: 'PLT-2604101-01',
    pallet_id: 'PLT-2604101-01',
    production_id: 'PROD-261028-DAY-101',
    ID: 'PROD-261028-DAY-101',
    job_entry_uid: 'PROD-261028-DAY-101',
    'Job Number': 2604101,
    job_no: 2604101,
    job_number: '2604101',
    Product_ID: 7,
    'Product Code': 'PB-TWIST-3226',
    Brand: 'HOTPACK',
    Description: 'WHITE TWISTED HANDLE CARRIER BAG 32x26x12CM',
    Machine: 'PM15210042',
    Department: 'PAPER BAG',
    Pallet_No: 'Pallet 1',
    barcode: 'GFG-BC-2604101-01',
    Box_From: 1,
    Box_To: 120,
    Unit: 'CTN',
    produced_qty: 120,
    received_qty: 0,
    variation_qty: 120,
    pallet_status: 'CLOSED_FULL',
    receipt_status: 'PENDING',
    qc_status: 'APPROVED',
    target_bin: 'G1AA-01',
    Operator: 'HPD20322',
    Timestamp: '2026-10-28T10:15:00Z',
  },
  {
    id: 'PLT-180657-01',
    pallet_uid: 'PLT-180657-01',
    pallet_id: 'PLT-180657-01',
    production_id: '43edfb0a',
    ID: '43edfb0a',
    job_entry_uid: '43edfb0a',
    'Job Number': 180657,
    job_no: 180657,
    job_number: '180657',
    Product_ID: 10,
    'Product Code': 'MC1500L',
    Brand: 'HOTPACK',
    Description: 'MIC REC CONT LID 1500ML 1X250PCS',
    Machine: 'CFJS02',
    Department: 'ALUMINIUM & CLING FILM',
    Pallet_No: 'Pallet 1',
    barcode: 'GFG-BC-180657-01',
    Box_From: 1,
    Box_To: 20,
    Unit: 'CTN',
    produced_qty: 500,
    received_qty: 200,
    variation_qty: 300,
    pallet_status: 'CLOSED_FULL',
    receipt_status: 'PARTIAL',
    qc_status: 'APPROVED',
    target_bin: 'G1AB-02',
    Operator: 'HPD20394',
    Timestamp: '2026-10-21T20:53:04+00:00',
  },
  {
    id: 'PLT-180720-01',
    pallet_uid: 'PLT-180720-01',
    pallet_id: 'PLT-180720-01',
    production_id: '268cb3d0',
    ID: '268cb3d0',
    job_entry_uid: '268cb3d0',
    'Job Number': 180720,
    job_no: 180720,
    job_number: '180720',
    Product_ID: 6,
    'Product Code': '02PCBWTH301833MAWJAN',
    Brand: 'MAWJAN',
    Description: 'SEVEN PB MAWJAN WTH 30X18X33.5CM 250PCS',
    Machine: 'PM15210042',
    Department: 'PAPER BAG',
    Pallet_No: 'Pallet 1',
    barcode: 'GFG-BC-180720-01',
    Box_From: 1,
    Box_To: 2,
    Unit: 'PCS',
    produced_qty: 500,
    received_qty: 500,
    variation_qty: 0,
    pallet_status: 'CLOSED_FULL',
    receipt_status: 'RECEIVED',
    qc_status: 'APPROVED',
    target_bin: 'G1AO1002',
    Operator: 'HPD20322',
    Timestamp: '2026-10-26T00:14:52+00:00',
  },
  {
    id: 'PLT-180717-PARTIAL-01',
    pallet_uid: 'PLT-180717-PARTIAL-01',
    pallet_id: 'PLT-180717-PARTIAL-01',
    production_id: '3564d8ef',
    ID: '3564d8ef',
    job_entry_uid: '3564d8ef',
    'Job Number': 180717,
    job_no: 180717,
    job_number: '180717',
    Product_ID: 5,
    'Product Code': '02PCBBTH10513PROSOU',
    Brand: 'PROSOU',
    Description: 'PRO SOURCE KFT PB TH 10X5X13-250PCS',
    Machine: 'PM15210042',
    Department: 'PAPER BAG',
    Pallet_No: 'Pallet 1',
    barcode: 'GFG-BC-180717-01',
    Box_From: 1,
    Box_To: 12,
    Unit: 'PCS',
    produced_qty: 160,
    received_qty: 0,
    variation_qty: 160,
    pallet_status: 'OPEN_PARTIAL',
    receipt_status: 'PENDING',
    qc_status: 'PENDING_QC',
    target_bin: 'STAGE-01',
    Operator: 'HPD20322',
    Timestamp: '2026-10-28T06:30:00+00:00',
  },
]);

export function loadEnterprisePallets(): ProductionFgPalletRow[] {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_ENTERPRISE_PALLETS;
    const raw = localStorage.getItem(ENTERPRISE_STORAGE_KEY);
    if (!raw) return DEFAULT_ENTERPRISE_PALLETS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.pallets) && parsed.pallets.length > 0) {
      return normalizeEnterprisePalletList(parsed.pallets);
    }
    return DEFAULT_ENTERPRISE_PALLETS;
  } catch {
    return DEFAULT_ENTERPRISE_PALLETS;
  }
}

export function saveEnterprisePallets(pallets: ProductionFgPalletRow[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(ENTERPRISE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const normalized = normalizeEnterprisePalletList(pallets);
    localStorage.setItem(
      ENTERPRISE_STORAGE_KEY,
      JSON.stringify({ ...parsed, pallets: normalized })
    );
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('jtrone6-enterprise-records-updated'));
    }
  } catch {
    // ignore storage errors
  }
}



