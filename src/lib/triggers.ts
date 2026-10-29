import {
  BinTransferRow,
  GfgDispatchRow,
  GfgRow,
  JobReceiptRow,
  LoadingMasterRow,
  MaterialIssueRow,
  ProductionRmConsumptionRow,
  UserRole,
  WipRow,
  WmsRow,
} from '../types/database';

/**
 * STRICT CLIENT RULE (Section 2):
 * Never send manually calculated balance/status/label fields when inserting/updating
 * inventory or transaction rows against Supabase PostgreSQL triggers.
 */
export function buildWmsInsertPayload(input: {
  wms_uid: string;
  Receipt_Type: 'PURCHASE' | 'FG_RETURN' | 'WIP_RETURN';
  PO_No?: string;
  Source_Dispatch_UID?: string;
  Source_GFG_UID?: string;
  Scanned_Barcode?: string;
  PRODUCT_CODE: string;
  Description: string;
  UNIT: string;
  Brand: string;
  Batch_No: string;
  BIN: string;
  QTY_IN_STOCK: number;
  Remarks?: string;
  Txn_User?: string;
  Timestamp: string;
}) {
  const qty = Number(input.QTY_IN_STOCK) || 0;
  return {
    wms_uid: input.wms_uid,
    Receipt_Type: input.Receipt_Type,
    PO_No: input.PO_No || null,
    Source_Dispatch_UID: input.Source_Dispatch_UID || null,
    Scanned_Barcode: input.Scanned_Barcode || input.Batch_No || input.PRODUCT_CODE,
    PRODUCT_CODE: input.PRODUCT_CODE,
    Description: input.Description,
    UNIT: input.UNIT,
    Brand: input.Brand,
    Batch_No: input.Batch_No,
    BIN: input.BIN,
    QTY_IN_STOCK: qty,
    Dispatch_QTY: 0,
    Balance_QTY: qty,
    Remarks: input.Remarks || '',
    Timestamp: input.Timestamp,
    LABEL: `${input.PRODUCT_CODE} | ${input.Brand} | ${input.BIN} | Bal: ${qty} ${input.UNIT}`,
  };
}

/**
 * Module 1: Union of active Product Codes across wms, GFG, wip, and product_master.
 */
export function getActiveProductCodes(
  wms: WmsRow[],
  gfg: GfgRow[],
  wip: WipRow[]
): string[] {
  const codeSet = new Set<string>();

  for (const row of wms) {
    const code = (row.PRODUCT_CODE || (row as any)['Product Code'] || '').trim();
    const bal = Number(row.Balance_QTY ?? row.QTY_IN_STOCK ?? 1);
    if (code && bal > 0) {
      codeSet.add(code);
    }
  }
  for (const row of gfg) {
    const code = (row['Product Code'] || (row as any).PRODUCT_CODE || '').trim();
    const bal = Number(row.BALANCE ?? row.QTY_IN ?? 1);
    if (code && bal > 0) {
      codeSet.add(code);
    }
  }
  for (const row of wip) {
    const code = (row.PRODUCT_CODE || (row as any)['Product Code'] || '').trim();
    const bal = Number(row.Balance_QTY ?? row.QTY_IN ?? 1);
    if (code && bal > 0) {
      codeSet.add(code);
    }
  }

  return Array.from(codeSet).sort((a, b) => a.localeCompare(b));
}

/**
 * Filter active multi-stage inventory for a selected Product Code or Barcode scan.
 */
export function filterMultiStageInventory(
  queryCodeOrScan: string,
  wms: WmsRow[],
  gfg: GfgRow[],
  wip: WipRow[]
) {
  const q = queryCodeOrScan.trim().toUpperCase();
  if (!q) {
    return { wmsActive: [], gfgActive: [], wipActive: [], resolvedProductCode: '' };
  }

  // Also allow scanning a Barcode or Batch_No to resolve its Product Code
  let resolvedCode = q;
  const matchedGfgByBarcode = gfg.find(
    (r) => r.BALANCE > 0 && r.Barcode?.trim().toUpperCase() === q
  );
  const matchedWmsByBatch = wms.find(
    (r) => r.Balance_QTY > 0 && r.Batch_No?.trim().toUpperCase() === q
  );
  const matchedWipByBatch = wip.find(
    (r) => r.Balance_QTY > 0 && r.Batch_No?.trim().toUpperCase() === q
  );

  if (matchedGfgByBarcode) {
    resolvedCode = matchedGfgByBarcode['Product Code'].trim().toUpperCase();
  } else if (matchedWmsByBatch) {
    resolvedCode = matchedWmsByBatch.PRODUCT_CODE.trim().toUpperCase();
  } else if (matchedWipByBatch) {
    resolvedCode = matchedWipByBatch.PRODUCT_CODE.trim().toUpperCase();
  }

  // 1. Finished Goods Stock - FIFO (wms): Balance_QTY > 0 ordered by FIFO Timestamp ascending
  const wmsActive = wms
    .filter(
      (r) =>
        Number(r.Balance_QTY) > 0 &&
        r.PRODUCT_CODE?.trim().toUpperCase() === resolvedCode
    )
    .sort(
      (a, b) =>
        new Date(a.Timestamp || 0).getTime() - new Date(b.Timestamp || 0).getTime()
    );

  // 2. GFG Staging Stock (GFG): BALANCE > 0
  const gfgActive = gfg.filter(
    (r) =>
      Number(r.BALANCE) > 0 &&
      r['Product Code']?.trim().toUpperCase() === resolvedCode
  );

  // 3. WIP Floor Stock (wip): Balance_QTY > 0
  const wipActive = wip.filter(
    (r) =>
      Number(r.Balance_QTY) > 0 &&
      r.PRODUCT_CODE?.trim().toUpperCase() === resolvedCode
  );

  return {
    wmsActive,
    gfgActive,
    wipActive,
    resolvedProductCode: resolvedCode,
  };
}

/**
 * AppSheet WMS Warning Formula (PDF Page 178-179):
 * Checks if QTY_IN_STOCK seems unusual for the selected UNIT.
 */
export function checkUnusualStockQtyWarning(qty: number, unit: string): string | null {
  const u = (unit || '').trim().toUpperCase();
  if (qty <= 0) return null;

  const isCtnGroup = ['CTN', 'BOX', 'MAN', 'BDL'].includes(u) && (qty > 120 || qty <= 8);
  const isPcsGroup = ['PCS', 'NOS'].includes(u) && (qty > 14000 || qty <= 500);
  const isPktGroup = ['PKT', 'KGS'].includes(u) && (qty < 50 || qty > 600);
  const isExtreme = qty > 14999;

  if (isCtnGroup || isPcsGroup || isPktGroup || isExtreme) {
    return `WARNING: The Qty (${qty}) seems unusual for ${u}. Please check! If you are sure, you can SAVE. / ഈ Qty (${qty}) ശ്രദ്ധിക്കുക. നിങ്ങൾക്ക് ഉറപ്പാണെങ്കിൽ SAVE ചെയ്യാം.`;
  }
  return null;
}

/**
 * Module 2: Validate Stock Receipt (PURCHASE | FG_RETURN)
 */
export function validateStockReceipt(input: {
  Receipt_Type: 'PURCHASE' | 'FG_RETURN';
  PRODUCT_CODE: string;
  Batch_No: string;
  BIN: string;
  QTY_IN_STOCK: number;
  Source_Dispatch_UID?: string;
  dispatchedQty?: number;
}): { valid: boolean; error?: string } {
  if (!input.PRODUCT_CODE?.trim()) {
    return { valid: false, error: 'Product Code is required.' };
  }
  if (!input.BIN?.trim()) {
    return { valid: false, error: 'Target Warehouse Bin is required.' };
  }
  if (!Number.isFinite(input.QTY_IN_STOCK) || input.QTY_IN_STOCK <= 0) {
    return { valid: false, error: 'QTY_IN_STOCK must be greater than 0.' };
  }

  if (input.Receipt_Type === 'PURCHASE') {
    if (!input.Batch_No?.trim()) {
      return { valid: false, error: 'Batch_No is required for PURCHASE receipts.' };
    }
  } else if (input.Receipt_Type === 'FG_RETURN') {
    if (!input.Source_Dispatch_UID?.trim()) {
      return { valid: false, error: 'Source_Dispatch_UID is required for FG_RETURN.' };
    }
    if (
      typeof input.dispatchedQty === 'number' &&
      input.QTY_IN_STOCK > input.dispatchedQty
    ) {
      return {
        valid: false,
        error: `FG Return Qty (${input.QTY_IN_STOCK}) cannot exceed Dispatched Qty (${input.dispatchedQty}).`,
      };
    }
  }

  return { valid: true };
}

/**
 * Module 3: Validate FG Dispatch Item (Duplicate GFG_UID prevention & Balance cap)
 */
export function validateFgDispatchItem(input: {
  GFG_UID: string;
  QTY: number;
  gfgRow?: GfgRow;
  existingGfgUidsInSession: string[];
}): { valid: boolean; error?: string } {
  if (!input.GFG_UID?.trim()) {
    return { valid: false, error: 'Please select or scan a GFG staging item.' };
  }
  if (input.existingGfgUidsInSession.includes(input.GFG_UID)) {
    return {
      valid: false,
      error: `Duplicate GFG_UID (${input.GFG_UID}) is already added in this dispatch session.`,
    };
  }
  if (!input.gfgRow || input.gfgRow.BALANCE <= 0) {
    return { valid: false, error: 'Selected GFG item has 0 available balance.' };
  }
  if (!Number.isFinite(input.QTY) || input.QTY <= 0) {
    return { valid: false, error: 'Dispatch QTY must be greater than 0.' };
  }
  if (input.QTY > input.gfgRow.BALANCE) {
    return {
      valid: false,
      error: `Cannot dispatch more than available balance: ${input.gfgRow.BALANCE}`,
    };
  }
  return { valid: true };
}

/**
 * Module 4: Validate Bin Transfer (GFG_TO_BIN | BIN_TO_GFG | BIN_TO_BIN)
 */
export function validateBinTransfer(input: {
  Transfer_Type: 'GFG_TO_BIN' | 'BIN_TO_GFG' | 'BIN_TO_BIN';
  stock_uid?: string;
  bin_stock_uid?: string;
  From_Bin?: string;
  To_Bin?: string;
  Transfer_QTY: number;
  availableBalance: number;
}): { valid: boolean; error?: string } {
  if (!Number.isFinite(input.Transfer_QTY) || input.Transfer_QTY <= 0) {
    return { valid: false, error: 'Transfer_QTY must be greater than 0.' };
  }
  if (input.Transfer_QTY > input.availableBalance) {
    return {
      valid: false,
      error: `Quantity cannot exceed available stock (${input.availableBalance}).`,
    };
  }

  if (input.Transfer_Type === 'GFG_TO_BIN') {
    if (!input.stock_uid?.trim()) {
      return { valid: false, error: 'Select an unbinned GFG item (stock_uid).' };
    }
    if (!input.To_Bin?.trim()) {
      return { valid: false, error: 'Select destination To_Bin.' };
    }
  } else if (input.Transfer_Type === 'BIN_TO_GFG') {
    if (!input.From_Bin?.trim()) {
      return { valid: false, error: 'Select source From_Bin.' };
    }
    if (!input.bin_stock_uid?.trim()) {
      return { valid: false, error: 'Select source WMS bin item (bin_stock_uid).' };
    }
  } else if (input.Transfer_Type === 'BIN_TO_BIN') {
    if (!input.From_Bin?.trim()) {
      return { valid: false, error: 'Select source From_Bin.' };
    }
    if (!input.bin_stock_uid?.trim()) {
      return { valid: false, error: 'Select source WMS bin item (bin_stock_uid).' };
    }
    if (!input.To_Bin?.trim()) {
      return { valid: false, error: 'Select destination To_Bin.' };
    }
    if (input.From_Bin.trim().toUpperCase() === input.To_Bin.trim().toUpperCase()) {
      return {
        valid: false,
        error: 'Destination To_Bin must not equal source From_Bin.',
      };
    }
  }

  return { valid: true };
}

/**
 * Module 5: 1-Scan QR Lookup for ISSUE (WMS -> WIP)
 * Finds active WMS row where Balance_QTY > 0 and Batch_No or wms_uid matches scanned value.
 */
export function lookupWmsByBatchScan(scanValue: string, wmsRows: WmsRow[]): WmsRow | undefined {
  const clean = scanValue.trim().toUpperCase();
  if (!clean) return undefined;
  return wmsRows.find(
    (r) =>
      Number(r.Balance_QTY) > 0 &&
      (r.Batch_No?.trim().toUpperCase() === clean ||
        r.wms_uid?.trim().toUpperCase() === clean)
  );
}

/**
 * Module 5, 6, 7: 1-Scan QR Lookup for RETURN / WIP_TO_WIP / Production RM Consumption
 * Finds active WIP row where Balance_QTY > 0 and Batch_No, wip_uid, or Source_WMS_UID matches.
 */
export function lookupWipByBatchScan(scanValue: string, wipRows: WipRow[]): WipRow | undefined {
  const clean = scanValue.trim().toUpperCase();
  if (!clean) return undefined;
  return wipRows.find(
    (r) =>
      Number(r.Balance_QTY) > 0 &&
      (r.Batch_No?.trim().toUpperCase() === clean ||
        r.wip_uid?.trim().toUpperCase() === clean ||
        r.Source_WMS_UID?.trim().toUpperCase() === clean)
  );
}

/**
 * Module 5 & 6: Validate Material Issue, Return & WIP-to-WIP Transfer
 */
export function validateMaterialIssue(input: {
  Transaction_Type: 'ISSUE' | 'RETURN' | 'WIP_TO_WIP';
  From_WMS_Bin?: string;
  wms_stock_uid?: string;
  To_WIP_Bin?: string;
  From_WIP_Bin?: string;
  wip_stock_uid?: string;
  To_WMS_Bin?: string;
  QTY: number;
  availableBalance: number;
}): { valid: boolean; error?: string } {
  if (!Number.isFinite(input.QTY) || input.QTY <= 0) {
    return { valid: false, error: 'QTY must be greater than 0.' };
  }
  if (input.QTY > input.availableBalance) {
    return {
      valid: false,
      error: `Quantity (${input.QTY}) cannot exceed available stock balance (${input.availableBalance}).`,
    };
  }

  if (input.Transaction_Type === 'ISSUE') {
    if (!input.From_WMS_Bin?.trim() || !input.wms_stock_uid?.trim()) {
      return { valid: false, error: 'Source WMS Bin and WMS Stock Item are required.' };
    }
    if (!input.To_WIP_Bin?.trim()) {
      return { valid: false, error: 'Destination To_WIP_Bin is required.' };
    }
  } else if (input.Transaction_Type === 'RETURN') {
    if (!input.From_WIP_Bin?.trim() || !input.wip_stock_uid?.trim()) {
      return { valid: false, error: 'Source WIP Bin and WIP Stock Item are required.' };
    }
    if (!input.To_WMS_Bin?.trim()) {
      return { valid: false, error: 'Destination To_WMS_Bin is required.' };
    }
  } else if (input.Transaction_Type === 'WIP_TO_WIP') {
    if (!input.From_WIP_Bin?.trim() || !input.wip_stock_uid?.trim()) {
      return { valid: false, error: 'Source From_WIP_Bin and WIP Batch are required.' };
    }
    if (!input.To_WIP_Bin?.trim()) {
      return { valid: false, error: 'Destination To_WIP_Bin is required.' };
    }
    if (
      input.From_WIP_Bin.trim().toUpperCase() ===
      input.To_WIP_Bin.trim().toUpperCase()
    ) {
      return {
        valid: false,
        error: 'Destination To_WIP_Bin cannot be the same as From_WIP_Bin.',
      };
    }
  }

  return { valid: true };
}

/**
 * Module 7: Validate Child Roll Consumption & Compute Parent Summary Fields
 */
export function validateRmConsumptionRoll(input: {
  Used_RM_Batch: string;
  RM_Consumed_Qty: number;
  wipRow?: WipRow;
  existingWipUidsInEntry: string[];
}): { valid: boolean; error?: string } {
  if (!input.Used_RM_Batch?.trim() || !input.wipRow) {
    return { valid: false, error: 'Scan or select an active WIP roll.' };
  }
  if (input.existingWipUidsInEntry.includes(input.Used_RM_Batch)) {
    return {
      valid: false,
      error: `Roll (${input.wipRow.Batch_No}) is already added to this production run.`,
    };
  }
  if (input.wipRow.Balance_QTY <= 0) {
    return { valid: false, error: 'Selected WIP roll has 0 available balance.' };
  }
  if (!Number.isFinite(input.RM_Consumed_Qty) || input.RM_Consumed_Qty <= 0) {
    return { valid: false, error: 'RM_Consumed_Qty must be greater than 0.' };
  }
  if (input.RM_Consumed_Qty > input.wipRow.Balance_QTY) {
    return {
      valid: false,
      error: `Error: You cannot use more than the ${input.wipRow.Balance_QTY} available in this batch.`,
    };
  }
  return { valid: true };
}

export function computeParentProductionSummaries(
  children: Array<{
    RM_Product_Code: string;
    RM_Consumed_Qty: number;
    Batch_No: string;
  }>
): {
  'RM Code': string;
  'Used Qty': number;
  Used_RM_Batch: string;
} {
  const rmCodes = Array.from(
    new Set(children.map((c) => c.RM_Product_Code).filter(Boolean))
  ).join(' , ');
  const usedQty = children.reduce(
    (sum, c) => sum + (Number(c.RM_Consumed_Qty) || 0),
    0
  );
  const usedBatches = children
    .map((c) => c.Batch_No)
    .filter(Boolean)
    .join(' , ');

  return {
    'RM Code': rmCodes,
    'Used Qty': Number(usedQty.toFixed(2)),
    Used_RM_Batch: usedBatches,
  };
}

/**
 * Additional View: FG Receipt (JOB_RECEIPT) Validation (PDF Page 97)
 * "Qty must be more than 0, and for CTN it cannot exceed 200."
 */
export function validateFgReceipt(qty: number, unit: string): { valid: boolean; error?: string } {
  if (!Number.isFinite(qty) || qty <= 0) {
    return { valid: false, error: 'Qty must be more than 0.' };
  }
  if (unit?.trim().toUpperCase() === 'CTN' && qty > 200) {
    return {
      valid: false,
      error:
        'Qty must be more than 0, and for CTN it cannot exceed 200. / QTY 0-ൽ കൂടുതൽ ആയിരിക്കണം, കൂടാതെ CTN യൂണിറ്റിന് 200-ൽ കൂടാൻ പാടില്ല.',
    };
  }
  return { valid: true };
}

/**
 * User Access Role-to-Permissions Switch (PDF Page 290)
 */
export function getDefaultPermissionsForRole(role: UserRole): string[] {
  switch (role) {
    case 'SUPERADMIN':
    case 'ADMIN':
      return ['ALL_ACCESS'];
    case 'WMS_STAFF':
      return ['WMS_VIEW', 'WMS_ADD', 'WMS_EDIT', 'STOCK_VIEW', 'STOCK_ADD'];
    case 'QC_STAFF':
      return ['QC_VIEW', 'QC_ADD', 'QC_EDIT', 'PROD_VIEW'];
    case 'PRODUCTION_STAFF':
      return ['PROD_VIEW', 'PROD_ADD', 'STOCK_VIEW'];
    case 'VIEW_ONLY':
      return ['WMS_VIEW', 'STOCK_VIEW', 'PROD_VIEW', 'QC_VIEW'];
    default:
      return [];
  }
}

// ============================================================================
// SERVER-SIDE POSTGRESQL TRIGGER EMULATORS (FOR ZERO-LAG LOCAL REPOSITORY)
// ============================================================================

/**
 * Emulates `trg_calc_gfg_balance` on `public."GFG"`
 */
export function applyGfgTrigger(row: Omit<GfgRow, 'BALANCE' | 'STATUS' | 'LABEL'>): GfgRow {
  const qtyIn = Number(row.QTY_IN) || 0;
  const qtyOut = Number(row.QTY_OUT) || 0;
  const balance = Math.max(0, Number((qtyIn - qtyOut).toFixed(2)));
  const status: GfgRow['STATUS'] =
    balance <= 0 ? 'CLEARED' : qtyOut > 0 ? 'PARTIAL' : 'AVAILABLE';
  const label = `${row['Product Code']} • ${row.Brand || 'HOTPACK'} • ${row.Description || ''} • ${balance} ${row.UNIT}`;

  return {
    ...row,
    QTY_IN: qtyIn,
    QTY_OUT: qtyOut,
    BALANCE: balance,
    STATUS: status,
    LABEL: label,
  };
}

/**
 * Emulates `trg_calc_wms_balance` on `public."wms"`
 */
export function applyWmsTrigger(
  row: Omit<WmsRow, 'Balance_QTY' | 'Balance QTY' | 'STATUS' | 'LABEL'>
): WmsRow {
  const qtyIn = Number(row.QTY_IN_STOCK) || 0;
  const dispatchQty = Number(row.Dispatch_QTY) || 0;
  const balance = Math.max(0, Number((qtyIn - dispatchQty).toFixed(2)));
  const status: WmsRow['STATUS'] =
    balance <= 0
      ? 'OUT OF STOCK'
      : balance < qtyIn
      ? 'PARTIAL DISPATCH'
      : 'FULL QTY';
  const label = `${row.PRODUCT_CODE} • ${row.Brand || 'HOTPACK'} • ${row.Description || ''} • ${balance} ${row.UNIT}`;

  return {
    ...row,
    RACK_ID: row.BIN,
    QTY_IN_STOCK: qtyIn,
    Dispatch_QTY: dispatchQty,
    Balance_QTY: balance,
    'Balance QTY': balance,
    STATUS: status,
    LABEL: label,
  };
}

/**
 * Emulates `trg_calc_wip_balance` on `public."wip"`
 */
export function applyWipTrigger(
  row: Omit<WipRow, 'Balance_QTY' | 'STATUS' | 'LABEL'>
): WipRow {
  const qtyIn = Number(row.QTY_IN) || 0;
  const consumed = Number(row.Consumed_QTY) || 0;
  const returned = Number(row.Returned_QTY) || 0;
  const balance = Math.max(0, Number((qtyIn - consumed - returned).toFixed(2)));
  const status: WipRow['STATUS'] =
    balance <= 0 ? 'CLEARED' : consumed > 0 || returned > 0 ? 'PARTIAL' : 'AVAILABLE';
  const label = `${row.PRODUCT_CODE} • ${row.Brand || 'HOTPACK'} • ${row.Description || ''} • ${balance} ${row.UNIT}`;

  return {
    ...row,
    QTY_IN: qtyIn,
    QTY: qtyIn,
    Consumed_QTY: consumed,
    Returned_QTY: returned,
    Balance_QTY: balance,
    STATUS: status,
    LABEL: label,
  };
}

/**
 * Emulates `trg_sync_dispatch_to_gfg` when inserting into `GFG_DISPATCH`
 */
export function applyDispatchTriggerToGfg(
  gfgRows: GfgRow[],
  loadingHeader: LoadingMasterRow,
  dispatchItems: GfgDispatchRow[]
): { updatedGfg: GfgRow[]; enrichedDispatches: GfgDispatchRow[] } {
  const gfgMap = new Map(gfgRows.map((r) => [r.GFG_UID, { ...r }]));
  const enrichedDispatches: GfgDispatchRow[] = [];

  for (const item of dispatchItems) {
    const target = gfgMap.get(item.GFG_UID);
    if (target) {
      target.QTY_OUT = Number((target.QTY_OUT + item.QTY).toFixed(2));
      const updated = applyGfgTrigger(target);
      gfgMap.set(item.GFG_UID, updated);

      enrichedDispatches.push({
        ...item,
        DISPATCH_LABEL: `${updated['Product Code']} • ${updated.Brand || 'HOTPACK'} • ${updated.Description || ''} • ${item.QTY} ${updated.UNIT}`,
      });
    } else {
      enrichedDispatches.push(item);
    }
  }

  return {
    updatedGfg: Array.from(gfgMap.values()),
    enrichedDispatches,
  };
}

/**
 * Emulates server-side trigger on `BIN_TRANSFER` insert
 */
export function applyBinTransferTrigger(
  gfgRows: GfgRow[],
  wmsRows: WmsRow[],
  transfer: BinTransferRow
): { updatedGfg: GfgRow[]; updatedWms: WmsRow[] } {
  const nextGfg = gfgRows.map((r) => ({ ...r }));
  const nextWms = wmsRows.map((r) => ({ ...r }));

  if (transfer.Transfer_Type === 'GFG_TO_BIN' && transfer.stock_uid && transfer.To_Bin) {
    const gfgIdx = nextGfg.findIndex((r) => r.GFG_UID === transfer.stock_uid);
    if (gfgIdx >= 0) {
      const source = nextGfg[gfgIdx];
      source.QTY_OUT = Number((source.QTY_OUT + transfer.Transfer_QTY).toFixed(2));
      nextGfg[gfgIdx] = applyGfgTrigger(source);

      nextWms.unshift(
        applyWmsTrigger({
          wms_uid: `WMS-${transfer.transfer_uid}`,
          Receipt_Type: 'PURCHASE',
          Source_GFG_UID: source.GFG_UID,
          PRODUCT_CODE: source['Product Code'],
          Description: source.Description,
          UNIT: source.UNIT,
          Brand: source.Brand || 'HOTPACK',
          Batch_No: source.Barcode,
          BIN: transfer.To_Bin,
          QTY_IN_STOCK: transfer.Transfer_QTY,
          Dispatch_QTY: 0,
          Remarks: `Transferred from GFG Staging (${source.GFG_UID})`,
          Txn_User: transfer.Userstamp,
          Timestamp: transfer.TIMESTAMP,
        })
      );
    }
  } else if (transfer.Transfer_Type === 'BIN_TO_GFG' && transfer.bin_stock_uid) {
    const wmsIdx = nextWms.findIndex((r) => r.wms_uid === transfer.bin_stock_uid);
    if (wmsIdx >= 0) {
      const source = nextWms[wmsIdx];
      source.Dispatch_QTY = Number(
        (source.Dispatch_QTY + transfer.Transfer_QTY).toFixed(2)
      );
      nextWms[wmsIdx] = applyWmsTrigger(source);

      nextGfg.unshift(
        applyGfgTrigger({
          GFG_UID: `GFG-${transfer.transfer_uid}`,
          SOURCE_TYPE: 'BIN_TO_GFG',
          PARENT_UID: source.wms_uid,
          'Product Code': source.PRODUCT_CODE,
          Brand: source.Brand,
          Barcode: source.Batch_No,
          Description: source.Description,
          UNIT: source.UNIT,
          QTY_IN: transfer.Transfer_QTY,
          QTY_OUT: 0,
        })
      );
    }
  } else if (
    transfer.Transfer_Type === 'BIN_TO_BIN' &&
    transfer.bin_stock_uid &&
    transfer.To_Bin
  ) {
    const wmsIdx = nextWms.findIndex((r) => r.wms_uid === transfer.bin_stock_uid);
    if (wmsIdx >= 0) {
      const source = nextWms[wmsIdx];
      source.Dispatch_QTY = Number(
        (source.Dispatch_QTY + transfer.Transfer_QTY).toFixed(2)
      );
      nextWms[wmsIdx] = applyWmsTrigger(source);

      nextWms.unshift(
        applyWmsTrigger({
          wms_uid: `WMS-${transfer.transfer_uid}`,
          Receipt_Type: source.Receipt_Type,
          PO_No: source.PO_No,
          Source_GFG_UID: source.Source_GFG_UID,
          PRODUCT_CODE: source.PRODUCT_CODE,
          Description: source.Description,
          UNIT: source.UNIT,
          Brand: source.Brand,
          Batch_No: source.Batch_No,
          BIN: transfer.To_Bin,
          QTY_IN_STOCK: transfer.Transfer_QTY,
          Dispatch_QTY: 0,
          Remarks: `Bin Transfer ${source.BIN} -> ${transfer.To_Bin}`,
          Txn_User: transfer.Userstamp,
          Timestamp: transfer.TIMESTAMP,
        })
      );
    }
  }

  return { updatedGfg: nextGfg, updatedWms: nextWms };
}

/**
 * Emulates `trg_process_material_issue` on `public."material_issue"` insert
 * Supports ISSUE (WMS -> WIP), RETURN (WIP -> WMS), and WIP_TO_WIP (WIP -> WIP)
 */
export function applyMaterialIssueTrigger(
  wmsRows: WmsRow[],
  wipRows: WipRow[],
  issue: MaterialIssueRow
): { updatedWms: WmsRow[]; updatedWip: WipRow[] } {
  const nextWms = wmsRows.map((r) => ({ ...r }));
  const nextWip = wipRows.map((r) => ({ ...r }));

  if (issue.Transaction_Type === 'ISSUE' && issue.wms_stock_uid && issue.To_WIP_Bin) {
    const wmsIdx = nextWms.findIndex((r) => r.wms_uid === issue.wms_stock_uid);
    if (wmsIdx >= 0) {
      const src = nextWms[wmsIdx];
      src.Dispatch_QTY = Number((src.Dispatch_QTY + issue.QTY).toFixed(2));
      nextWms[wmsIdx] = applyWmsTrigger(src);

      nextWip.unshift(
        applyWipTrigger({
          wip_uid: `WIP-${issue.issue_uid}`,
          Source_WMS_UID: src.wms_uid,
          Batch_No: src.Batch_No,
          PRODUCT_CODE: src.PRODUCT_CODE,
          Description: src.Description,
          UNIT: src.UNIT,
          Brand: src.Brand,
          WIP_BIN: issue.To_WIP_Bin,
          QTY_IN: issue.QTY,
          Consumed_QTY: 0,
          Returned_QTY: 0,
          Timestamp: issue.Timestamp,
        })
      );
    }
  } else if (
    issue.Transaction_Type === 'RETURN' &&
    issue.wip_stock_uid &&
    issue.To_WMS_Bin
  ) {
    const wipIdx = nextWip.findIndex((r) => r.wip_uid === issue.wip_stock_uid);
    if (wipIdx >= 0) {
      const src = nextWip[wipIdx];
      src.Returned_QTY = Number((src.Returned_QTY + issue.QTY).toFixed(2));
      nextWip[wipIdx] = applyWipTrigger(src);

      nextWms.unshift(
        applyWmsTrigger({
          wms_uid: `WMS-RET-${issue.issue_uid}`,
          Receipt_Type: 'WIP_RETURN',
          PRODUCT_CODE: src.PRODUCT_CODE,
          Description: src.Description,
          UNIT: src.UNIT,
          Brand: src.Brand,
          Batch_No: src.Batch_No,
          BIN: issue.To_WMS_Bin,
          QTY_IN_STOCK: issue.QTY,
          Dispatch_QTY: 0,
          Remarks: `Returned from WIP (${src.WIP_BIN})`,
          Txn_User: issue.Userstamp,
          Timestamp: issue.Timestamp,
        })
      );
    }
  } else if (
    issue.Transaction_Type === 'WIP_TO_WIP' &&
    issue.wip_stock_uid &&
    issue.To_WIP_Bin
  ) {
    const wipIdx = nextWip.findIndex((r) => r.wip_uid === issue.wip_stock_uid);
    if (wipIdx >= 0) {
      const src = nextWip[wipIdx];
      src.Returned_QTY = Number((src.Returned_QTY + issue.QTY).toFixed(2));
      nextWip[wipIdx] = applyWipTrigger(src);

      nextWip.unshift(
        applyWipTrigger({
          wip_uid: `WIP-XFER-${issue.issue_uid}`,
          Source_WMS_UID: src.Source_WMS_UID,
          Batch_No: src.Batch_No,
          PRODUCT_CODE: src.PRODUCT_CODE,
          Description: src.Description,
          UNIT: src.UNIT,
          Brand: src.Brand,
          WIP_BIN: issue.To_WIP_Bin,
          QTY_IN: issue.QTY,
          Consumed_QTY: 0,
          Returned_QTY: 0,
          Timestamp: issue.Timestamp,
        })
      );
    }
  }

  return { updatedWms: nextWms, updatedWip: nextWip };
}

/**
 * Emulates `trg_sync_wip_consumption` on `public."production_rm_consumption"`
 */
export function applyProductionConsumptionTrigger(
  wipRows: WipRow[],
  newConsumptions: ProductionRmConsumptionRow[]
): WipRow[] {
  const wipMap = new Map(wipRows.map((r) => [r.wip_uid, { ...r }]));

  for (const item of newConsumptions) {
    const target = wipMap.get(item.Used_RM_Batch);
    if (target) {
      target.Consumed_QTY = Number(
        (target.Consumed_QTY + item.RM_Consumed_Qty).toFixed(2)
      );
      wipMap.set(item.Used_RM_Batch, applyWipTrigger(target));
    }
  }

  return Array.from(wipMap.values());
}

/**
 * Emulates FG Receipt (`JOB_RECEIPT`) creating staging stock in `public."GFG"`
 */
export function applyFgReceiptToGfgTrigger(
  gfgRows: GfgRow[],
  receipt: JobReceiptRow,
  brand = 'HOTPACK'
): GfgRow[] {
  const newGfg = applyGfgTrigger({
    GFG_UID: `GFG-${receipt.ID}`,
    SOURCE_TYPE: 'JOB_RECEIPT',
    PARENT_UID: receipt.ID,
    'Job Number': receipt['Job Number'],
    'Product Code': receipt['Product Code'],
    Brand: brand,
    Barcode: receipt['Barcode No'],
    Description: receipt.Description,
    UNIT: receipt.Unit,
    QTY_IN: receipt.Qty,
    QTY_OUT: 0,
  });
  return [newGfg, ...gfgRows];
}
