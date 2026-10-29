import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDualUnitQuantities,
  getValidProductUnits,
  resolveProductIdentity,
  normalizeUnitFamily,
  aggregateQuantitiesByUnitFamily,
  calculatePalletReceiptTransition,
  calculateStockAndBinAging,
  classifyWarehouseBin,
  normalizeBinCode,
  syncProductionForeignKeys,
  executePartialPalletContinuation,
  filterWarehouseReceivablePallets,
  normalizeEnterprisePalletList,
  DEFAULT_ENTERPRISE_PALLETS,
  type ErpProductMasterRecord,
} from './erpEngine.ts';

describe('JTRONE6 Lite — ERP Core Engine Tests (Section 13 & 23)', () => {
  const sampleCatalog: ErpProductMasterRecord[] = [
    {
      Product_ID: 1,
      'Product Code': '01PN3333LOSTBD',
      PRODUCT_CODE: '01PN3333LOSTBD',
      suppl: 'LOSTBD',
      Brand: 'LOSTBD',
      des: 'LOST BREAD BROWN NAPKIN 33X33CM-50X40PKT',
      Description: 'LOST BREAD BROWN NAPKIN 33X33CM-50X40PKT',
      unit: 'NOS',
      UNIT: 'NOS',
      df_unit: 'CTN',
      deffr: 2000,
      'BARCODE NUMBER': '629100017050',
      product_group: 'TISSUE & NAPKIN',
      SEARCH_LABEL: '01PN3333LOSTBD | LOSTBD | LOST BREAD BROWN NAPKIN',
    },
    {
      Product_ID: 2,
      'Product Code': '01PN3333LOSTBD',
      PRODUCT_CODE: '01PN3333LOSTBD',
      suppl: 'HOTPACK',
      Brand: 'HOTPACK',
      des: 'HOTPACK BROWN NAPKIN 33X33CM-50X40PKT',
      Description: 'HOTPACK BROWN NAPKIN 33X33CM-50X40PKT',
      unit: 'NOS',
      UNIT: 'NOS',
      df_unit: 'CTN',
      deffr: 2000,
      'BARCODE NUMBER': '629100099999',
      product_group: 'TISSUE & NAPKIN',
      SEARCH_LABEL: '01PN3333LOSTBD | HOTPACK | HOTPACK BROWN NAPKIN',
    },
    {
      Product_ID: 3,
      'Product Code': 'RMPT303875BHP',
      PRODUCT_CODE: 'RMPT303875BHP',
      suppl: 'HOTPAK',
      Brand: 'HOTPAK',
      des: 'PAPER CORE BROWN 313MMX38MM IDX75GRM',
      Description: 'PAPER CORE BROWN 313MMX38MM IDX75GRM',
      unit: 'PCS',
      UNIT: 'PCS',
      df_unit: 'PCS',
      deffr: 1,
      'BARCODE NUMBER': null,
      product_group: 'RAW MATERIAL CORES',
      SEARCH_LABEL: 'RMPT303875BHP | HOTPAK | PAPER CORE BROWN',
    },
  ];

  it('1. Keeps duplicate Product Codes under different Brands strictly separate via Product_ID and composite lookup', () => {
    const lostBread = resolveProductIdentity(sampleCatalog, {
      productCode: '01PN3333LOSTBD',
      brand: 'LOSTBD',
    });
    const hotpack = resolveProductIdentity(sampleCatalog, {
      productCode: '01PN3333LOSTBD',
      brand: 'HOTPACK',
    });
    assert.ok(lostBread);
    assert.ok(hotpack);
    assert.notEqual(lostBread.Product_ID, hotpack.Product_ID);
    assert.equal(lostBread.Product_ID, 1);
    assert.equal(hotpack.Product_ID, 2);

    const byBarcode = resolveProductIdentity(sampleCatalog, {
      barcode: '629100099999',
    });
    assert.equal(byBarcode?.Product_ID, 2);
  });

  it('2. Returns only distinct valid units for a product', () => {
    assert.deepEqual(getValidProductUnits(sampleCatalog[0]), ['NOS', 'CTN']);
    assert.deepEqual(getValidProductUnits(sampleCatalog[2]), ['PCS']);
  });

  it('3. Converts Base Unit and Secondary Unit accurately without circular updates', () => {
    const fromSecondary = calculateDualUnitQuantities({
      enteredQty: 4,
      selectedUnit: 'CTN',
      baseUnit: 'PCS',
      secondaryUnit: 'CTN',
      conversionFactor: 250,
    });
    assert.equal(fromSecondary.valid, true);
    assert.equal(fromSecondary.baseQty, 1000);
    assert.equal(fromSecondary.secondaryQty, 4);

    const fromBase = calculateDualUnitQuantities({
      enteredQty: 1000,
      selectedUnit: 'PCS',
      baseUnit: 'PCS',
      secondaryUnit: 'CTN',
      conversionFactor: 250,
    });
    assert.equal(fromBase.valid, true);
    assert.equal(fromBase.baseQty, 1000);
    assert.equal(fromBase.secondaryQty, 4);

    const invalidFactor = calculateDualUnitQuantities({
      enteredQty: 5,
      selectedUnit: 'CTN',
      baseUnit: 'PCS',
      secondaryUnit: 'CTN',
      conversionFactor: 0,
    });
    assert.equal(invalidFactor.valid, false);
  });

  it('4. Normalizes PCS and NOS together while never adding KG, MTR, or RL into one total', () => {
    const rows = [
      { qty: 500, unit: 'PCS' },
      { qty: 1500, unit: 'NOS' },
      { qty: 250.5, unit: 'KG' },
      { qty: 100, unit: 'MTR' },
      { qty: 12, unit: 'RL' },
    ];
    const totals = aggregateQuantitiesByUnitFamily(
      rows,
      (r) => r.qty,
      (r) => r.unit
    );
    const pcsNos = totals.find((t) => t.family === 'COUNT_PCS_NOS');
    const kg = totals.find((t) => t.family === 'WEIGHT_KG');
    const mtr = totals.find((t) => t.family === 'LENGTH_MTR');
    const rl = totals.find((t) => t.family === 'ROLLS_RL');

    assert.equal(pcsNos?.totalQuantity, 2000);
    assert.equal(pcsNos?.recordCount, 2);
    assert.equal(kg?.totalQuantity, 250.5);
    assert.equal(mtr?.totalQuantity, 100);
    assert.equal(rl?.totalQuantity, 12);
    assert.equal(totals.length, 4);
  });

  it('5. Enforces FG Pallet partial and full receipt transitions and prevents over-receipt', () => {
    const partial = calculatePalletReceiptTransition({
      producedQty: 500,
      previouslyReceivedQty: 0,
      receiptQtyNow: 200,
    });
    assert.equal(partial.valid, true);
    assert.equal(partial.receiptStatus, 'PARTIAL');
    assert.equal(partial.newReceivedQty, 200);
    assert.equal(partial.remainingQty, 300);

    const overReceive = calculatePalletReceiptTransition({
      producedQty: 500,
      previouslyReceivedQty: 200,
      receiptQtyNow: 400,
    });
    assert.equal(overReceive.valid, false);

    const finalReceipt = calculatePalletReceiptTransition({
      producedQty: 500,
      previouslyReceivedQty: 200,
      receiptQtyNow: 300,
    });
    assert.equal(finalReceipt.valid, true);
    assert.equal(finalReceipt.receiptStatus, 'RECEIVED');
    assert.equal(finalReceipt.remainingQty, 0);
    assert.equal(finalReceipt.variationQty, 0);
  });

  it('6. Distinguishes Original Stock Age from Current Bin Age after a bin transfer', () => {
    const now = Date.parse('2026-10-28T12:00:00Z');
    const aging = calculateStockAndBinAging({
      originalReceiptTimestamp: '2026-08-18T12:00:00Z',
      currentBinPlacementTimestamp: '2026-10-25T12:00:00Z',
      referenceNowMs: now,
    });
    assert.equal(aging.totalStockAgeDays, 71);
    assert.equal(aging.currentBinAgeDays, 3);
    assert.equal(aging.stockAgingCategory, '61-90 Days');
    assert.equal(aging.binAgingCategory, '0-7 Days');
    assert.equal(normalizeBinCode('2: G1AO4104\n'), 'G1AO4104');
  });

  it('7. Classifies G1* bins as Main Warehouse Racks and non-G1 bins as Created Multi-Item Bin Areas', () => {
    const g1Rack = classifyWarehouseBin('G1AO4104');
    assert.equal(g1Rack.category, 'G1_MAIN_RACK');
    assert.equal(g1Rack.isMainWarehouseG1, true);
    assert.equal(g1Rack.rowLabel, 'G1AO');

    const mSeriesArea = classifyWarehouseBin('MA05');
    assert.equal(mSeriesArea.category, 'MULTI_ITEM_BIN_AREA');
    assert.equal(mSeriesArea.isMainWarehouseG1, false);
    assert.equal(mSeriesArea.allowsMultiItems, true);

    const outArea = classifyWarehouseBin('OUT AA 02');
    assert.equal(outArea.category, 'MULTI_ITEM_BIN_AREA');
    assert.equal(outArea.isMainWarehouseG1, false);
    assert.equal(outArea.rowLabel, 'OUT AA');
  });

  it('8. Synchronizes production_id, ID, and job_entry_uid to eliminate parent-child FK split-brain', () => {
    const synced = syncProductionForeignKeys({ Qty: 100 }, 'PRD-8801');
    assert.equal(synced.ID, 'PRD-8801');
    assert.equal(synced.production_id, 'PRD-8801');
    assert.equal(synced.job_entry_uid, 'PRD-8801');
  });

  it('9. Supports OPEN_PARTIAL -> CLOSED_FULL partial pallet continuation across shifts and hides OPEN_PARTIAL from Warehouse FG Receipt', () => {
    // Shift 1 starts Pallet 1 with 120 CTN as OPEN_PARTIAL
    const shift1 = executePartialPalletContinuation({
      existingPallets: [],
      productionId: 'PRD-SHIFT-1',
      jobNo: 180720,
      productCode: 'CF451P5KGHP',
      brand: 'HOTPACK',
      description: 'CLING FILM 45CM 1.5KG - 6ROLLS',
      department: 'ALUMINIUM & CLING FILM',
      machine: 'PM15250013',
      unit: 'CTN',
      addedProducedQty: 120,
      boxFrom: 1,
      boxTo: 120,
      targetPalletStatus: 'OPEN_PARTIAL',
      operator: 'OP-DAY-01',
    });
    assert.equal(shift1.valid, true);
    assert.equal(shift1.createdOrUpdatedMasterPallet?.Pallet_No, 'Pallet 1');
    assert.equal(shift1.createdOrUpdatedMasterPallet?.pallet_status, 'OPEN_PARTIAL');

    // Warehouse FG Receipt queue MUST NOT show OPEN_PARTIAL pallets
    const warehouseQueueAfterShift1 = filterWarehouseReceivablePallets(shift1.updatedPallets);
    assert.equal(warehouseQueueAfterShift1.length, 0);

    // Shift 2 continues Pallet 1 with +80 CTN (Boxes 121-200) and flips status to CLOSED_FULL
    const shift2 = executePartialPalletContinuation({
      existingPallets: shift1.updatedPallets,
      productionId: 'PRD-SHIFT-2',
      jobNo: 180720,
      productCode: 'CF451P5KGHP',
      brand: 'HOTPACK',
      description: 'CLING FILM 45CM 1.5KG - 6ROLLS',
      department: 'ALUMINIUM & CLING FILM',
      machine: 'PM15250013',
      unit: 'CTN',
      addedProducedQty: 80,
      boxFrom: 121,
      boxTo: 200,
      targetPalletStatus: 'CLOSED_FULL',
      existingPalletRef: shift1.createdOrUpdatedMasterPallet?.pallet_uid,
      operator: 'OP-NIGHT-02',
    });
    assert.equal(shift2.valid, true);
    assert.equal(shift2.createdOrUpdatedMasterPallet?.produced_qty, 200);
    assert.equal(shift2.createdOrUpdatedMasterPallet?.Box_To, 200);
    assert.equal(shift2.createdOrUpdatedMasterPallet?.pallet_status, 'CLOSED_FULL');
    assert.equal(shift2.shiftContributionRow?.produced_qty, 80);

    // Warehouse FG Receipt queue NOW shows the single unified CLOSED_FULL master pallet (200 CTN)
    const warehouseQueueAfterShift2 = filterWarehouseReceivablePallets(shift2.updatedPallets);
    assert.equal(warehouseQueueAfterShift2.length, 1);
    assert.equal(warehouseQueueAfterShift2[0].produced_qty, 200);
    assert.equal(warehouseQueueAfterShift2[0].Box_To, 200);
  });

  it('10. Never assigns generic "Pallet 1" as id/pallet_id/pallet_uid and guarantees strictly unique keys across all pallets', () => {
    const corruptedInput = [
      {
        id: 'Pallet 1',
        pallet_uid: 'PLT-180720-01',
        Pallet_No: 'Pallet 1',
        pallet_no: 'Pallet 1',
        'Job Number': 180720,
        produced_qty: 500,
      },
      {
        id: 'Pallet 1',
        pallet_uid: 'PLT-180657-01',
        Pallet_No: 'Pallet 1',
        pallet_no: 'Pallet 1',
        'Job Number': 180657,
        produced_qty: 500,
      },
      {
        id: 'Pallet 1',
        Pallet_No: 'Pallet 1',
        pallet_no: 'Pallet 1',
        'Job Number': 180717,
        produced_qty: 160,
      },
      ...DEFAULT_ENTERPRISE_PALLETS,
    ];

    const normalized = normalizeEnterprisePalletList(corruptedInput);
    const ids = normalized.map((p) => p.id);
    const uids = normalized.map((p) => p.pallet_uid);
    const palletIds = normalized.map((p) => p.pallet_id);

    for (const id of ids) {
      assert.notEqual(id, 'Pallet 1');
    }
    assert.equal(new Set(ids).size, normalized.length);
    assert.equal(new Set(uids).size, normalized.length);
    assert.equal(new Set(palletIds).size, normalized.length);
  });
});
