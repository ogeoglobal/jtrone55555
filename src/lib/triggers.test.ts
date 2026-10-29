import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBinTransferTrigger,
  applyDispatchTriggerToGfg,
  applyGfgTrigger,
  applyMaterialIssueTrigger,
  applyProductionConsumptionTrigger,
  applyWipTrigger,
  applyWmsTrigger,
  buildWmsInsertPayload,
  checkUnusualStockQtyWarning,
  computeParentProductionSummaries,
  filterMultiStageInventory,
  getActiveProductCodes,
  lookupWipByBatchScan,
  lookupWmsByBatchScan,
  validateBinTransfer,
  validateFgDispatchItem,
  validateFgReceipt,
  validateMaterialIssue,
  validateRmConsumptionRoll,
  validateStockReceipt,
} from './triggers';

test('Module 1: getActiveProductCodes returns only products with Balance > 0 across wms, GFG, and wip', () => {
  const wms = [
    applyWmsTrigger({
      wms_uid: 'w1',
      Receipt_Type: 'PURCHASE',
      PRODUCT_CODE: 'PB-SOS-1215',
      Description: 'SOS Paper Bag',
      UNIT: 'CTN',
      Brand: 'HOTPACK',
      Batch_No: 'B-101',
      BIN: 'G1AA-01',
      QTY_IN_STOCK: 50,
      Dispatch_QTY: 50, // 0 balance -> must be excluded
      Timestamp: '2026-10-24T08:00:00Z',
    }),
    applyWmsTrigger({
      wms_uid: 'w2',
      Receipt_Type: 'PURCHASE',
      PRODUCT_CODE: 'ALU-FOIL-4511',
      Description: 'Aluminium Foil',
      UNIT: 'CTN',
      Brand: 'HOTPACK',
      Batch_No: 'B-102',
      BIN: 'G1AA-02',
      QTY_IN_STOCK: 40,
      Dispatch_QTY: 10, // 30 balance -> active
      Timestamp: '2026-10-24T08:00:00Z',
    }),
  ];

  const gfg = [
    applyGfgTrigger({
      GFG_UID: 'g1',
      'Product Code': 'ST-PAPER-200',
      Barcode: 'GFG-BC-01',
      Description: 'Paper Straw',
      UNIT: 'CTN',
      QTY_IN: 25,
      QTY_OUT: 0, // 25 balance -> active
    }),
  ];

  const wip = [
    applyWipTrigger({
      wip_uid: 'wp1',
      Source_WMS_UID: 'w9',
      Batch_No: 'ROLL-99',
      PRODUCT_CODE: 'RM-KRAFT-80',
      Description: 'Kraft Paper Roll',
      UNIT: 'KGS',
      Brand: 'SAPPI',
      WIP_BIN: 'WIPPB3MR',
      QTY_IN: 500,
      Consumed_QTY: 500, // 0 balance -> excluded
      Returned_QTY: 0,
    }),
  ];

  const codes = getActiveProductCodes(wms, gfg, wip);
  assert.deepEqual(codes, ['ALU-FOIL-4511', 'ST-PAPER-200']);

  const filtered = filterMultiStageInventory('ALU-FOIL-4511', wms, gfg, wip);
  assert.equal(filtered.wmsActive.length, 1);
  assert.equal(filtered.wmsActive[0].Balance_QTY, 30);
});

test('Module 2: Stock Receipt validation & strict Supabase payload omits balance/status/label', () => {
  const invalidPurchase = validateStockReceipt({
    Receipt_Type: 'PURCHASE',
    PRODUCT_CODE: 'ALU-FOIL-4511',
    Batch_No: '',
    BIN: 'G1AA-01',
    QTY_IN_STOCK: 50,
  });
  assert.equal(invalidPurchase.valid, false);

  const overReturn = validateStockReceipt({
    Receipt_Type: 'FG_RETURN',
    PRODUCT_CODE: 'ALU-FOIL-4511',
    Batch_No: 'GFG-BC-01',
    BIN: 'G1AA-01',
    QTY_IN_STOCK: 30,
    Source_Dispatch_UID: 'disp-1',
    dispatchedQty: 20,
  });
  assert.equal(overReturn.valid, false);

  const payload = buildWmsInsertPayload({
    wms_uid: 'wms-new-1',
    Receipt_Type: 'PURCHASE',
    PO_No: 'PO-8821',
    PRODUCT_CODE: 'ALU-FOIL-4511',
    Description: 'Aluminium Foil',
    UNIT: 'CTN',
    Brand: 'HOTPACK',
    Batch_No: 'BATCH-900',
    BIN: 'G1AA-01',
    QTY_IN_STOCK: 45,
    Timestamp: '2026-10-25T10:00:00Z',
  });
  assert.equal('Balance_QTY' in payload, true);
  assert.equal(payload.Balance_QTY, 45);
  assert.equal('LABEL' in payload, true);
  assert.equal('Source_GFG_UID' in payload, false);
  assert.equal('RACK_ID' in payload, false);

  // Check unusual stock warning
  assert.notEqual(checkUnusualStockQtyWarning(150, 'CTN'), null);
  assert.equal(checkUnusualStockQtyWarning(50, 'CTN'), null);
});

test('Module 3: FG Dispatch duplicate prevention and trigger balance deduction', () => {
  const gfgItem = applyGfgTrigger({
    GFG_UID: 'gfg-10',
    'Product Code': 'PB-SOS-1215',
    Barcode: 'BC-9001',
    Description: 'SOS Bag',
    UNIT: 'CTN',
    QTY_IN: 80,
    QTY_OUT: 20,
  });
  assert.equal(gfgItem.BALANCE, 60);
  assert.equal(gfgItem.STATUS, 'PARTIAL');

  const dupCheck = validateFgDispatchItem({
    GFG_UID: 'gfg-10',
    QTY: 30,
    gfgRow: gfgItem,
    existingGfgUidsInSession: ['gfg-10'],
  });
  assert.equal(dupCheck.valid, false);

  const overQty = validateFgDispatchItem({
    GFG_UID: 'gfg-10',
    QTY: 65,
    gfgRow: gfgItem,
    existingGfgUidsInSession: [],
  });
  assert.equal(overQty.valid, false);

  const { updatedGfg } = applyDispatchTriggerToGfg(
    [gfgItem],
    {
      loading_uid: 'L-1',
      LOADING_REF: 'LOAD-01',
      USER: 'ASKAR',
      TIMESTAMP: '2026-10-25T10:00:00Z',
      'VEHICLE NO': '60368 DD DXB',
      'DRIVER NAME': 'TARIQ',
      HELPER: 'LITUPAN',
      'DOC TYPE': 'INVOICE',
      'DOC NO': 'INV-9921',
    },
    [
      {
        dispatch_uid: 'D-1',
        loading_ref: 'L-1',
        GFG_UID: 'gfg-10',
        QTY: 60,
        TIMESTAMP: '2026-10-25T10:00:00Z',
      },
    ]
  );
  assert.equal(updatedGfg[0].BALANCE, 0);
  assert.equal(updatedGfg[0].STATUS, 'CLEARED');
});

test('Module 4: Bin Transfer validation and GFG_TO_BIN / BIN_TO_BIN trigger execution', () => {
  const sameBinCheck = validateBinTransfer({
    Transfer_Type: 'BIN_TO_BIN',
    bin_stock_uid: 'w1',
    From_Bin: 'G1AA-01',
    To_Bin: 'G1AA-01',
    Transfer_QTY: 10,
    availableBalance: 50,
  });
  assert.equal(sameBinCheck.valid, false);

  const gfg = [
    applyGfgTrigger({
      GFG_UID: 'g1',
      'Product Code': 'PB-SOS-1215',
      Barcode: 'BC-100',
      Description: 'SOS Bag',
      UNIT: 'CTN',
      QTY_IN: 40,
      QTY_OUT: 0,
    }),
  ];
  const { updatedGfg, updatedWms } = applyBinTransferTrigger(gfg, [], {
    transfer_uid: 'T-100',
    Transfer_Type: 'GFG_TO_BIN',
    stock_uid: 'g1',
    To_Bin: 'G1AA-04',
    'Product Code': 'PB-SOS-1215',
    Description: 'SOS Bag',
    Unit: 'CTN',
    Brand: 'HOTPACK',
    Transfer_QTY: 25,
    Userstamp: 'CHANDRA',
    TIMESTAMP: '2026-10-25T10:00:00Z',
  });
  assert.equal(updatedGfg[0].BALANCE, 15);
  assert.equal(updatedWms[0].Balance_QTY, 25);
  assert.equal(updatedWms[0].BIN, 'G1AA-04');
});

test('Module 5, 6, 7: 1-Scan QR Lookup, WIP-to-WIP transfer, and Multi-Roll RM Consumption', () => {
  const wms = [
    applyWmsTrigger({
      wms_uid: 'wms-roll-1',
      Receipt_Type: 'PURCHASE',
      PRODUCT_CODE: 'RM-KRAFT-80',
      Description: 'Kraft Paper Roll 80GSM',
      UNIT: 'KGS',
      Brand: 'SAPPI',
      Batch_No: 'QR-ROLL-551',
      BIN: 'RACK-RM-01',
      QTY_IN_STOCK: 450,
      Dispatch_QTY: 0,
      Timestamp: '2026-10-25T08:00:00Z',
    }),
  ];

  // 1-Scan QR lookup in WMS
  const foundWms = lookupWmsByBatchScan('qr-roll-551', wms);
  assert.equal(foundWms?.wms_uid, 'wms-roll-1');

  // Issue roll to WIPPB3MR
  const afterIssue = applyMaterialIssueTrigger(wms, [], {
    issue_uid: 'ISS-1',
    Transaction_Type: 'ISSUE',
    'Batch No': 'QR-ROLL-551',
    From_WMS_Bin: 'RACK-RM-01',
    wms_stock_uid: 'wms-roll-1',
    To_WIP_Bin: 'WIPPB3MR',
    'Product Code': 'RM-KRAFT-80',
    Description: 'Kraft Paper Roll 80GSM',
    Brand: 'SAPPI',
    Unit: 'KGS',
    QTY: 450,
    Userstamp: 'PREM',
    Timestamp: '2026-10-25T09:00:00Z',
  });

  assert.equal(afterIssue.updatedWms[0].Balance_QTY, 0);
  assert.equal(afterIssue.updatedWip.length, 1);
  assert.equal(afterIssue.updatedWip[0].Balance_QTY, 450);
  assert.equal(afterIssue.updatedWip[0].WIP_BIN, 'WIPPB3MR');

  // WIP-to-WIP transfer validation (same bin blocked)
  const badWipXfer = validateMaterialIssue({
    Transaction_Type: 'WIP_TO_WIP',
    From_WIP_Bin: 'WIPPB3MR',
    wip_stock_uid: afterIssue.updatedWip[0].wip_uid,
    To_WIP_Bin: 'WIPPB3MR',
    QTY: 100,
    availableBalance: 450,
  });
  assert.equal(badWipXfer.valid, false);

  // 1-Scan QR lookup in WIP for Production Consumption
  const foundWip = lookupWipByBatchScan('QR-ROLL-551', afterIssue.updatedWip);
  assert.equal(foundWip?.Batch_No, 'QR-ROLL-551');

  // Parent summary calculation & consumption trigger
  const childRows = [
    {
      consumption_uid: 'C-1',
      job_entry_uid: 'PROD-1',
      Batch_No: 'QR-ROLL-551',
      Used_RM_Batch: afterIssue.updatedWip[0].wip_uid,
      RM_Product_Code: 'RM-KRAFT-80',
      RM_Available_Qty: 450,
      RM_Consumed_Qty: 320,
      Timestamp: '2026-10-25T11:00:00Z',
    },
  ];
  const summaries = computeParentProductionSummaries(childRows);
  assert.equal(summaries['RM Code'], 'RM-KRAFT-80');
  assert.equal(summaries['Used Qty'], 320);
  assert.equal(summaries.Used_RM_Batch, 'QR-ROLL-551');

  const afterProd = applyProductionConsumptionTrigger(afterIssue.updatedWip, childRows);
  assert.equal(afterProd[0].Consumed_QTY, 320);
  assert.equal(afterProd[0].Balance_QTY, 130);
  assert.equal(afterProd[0].STATUS, 'PARTIAL');

  // FG Receipt CTN > 200 rule
  assert.equal(validateFgReceipt(250, 'CTN').valid, false);
  assert.equal(validateFgReceipt(180, 'CTN').valid, true);
});
