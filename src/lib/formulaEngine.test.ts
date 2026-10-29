import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectCircularFormulaReferences,
  evaluateAppSheetFormula,
  extractFormulaColumns,
  validateAppSheetFormula,
} from './formulaEngine.ts';

test('Formula Engine: evaluates arithmetic, column references, and ROUND()', () => {
  const row = {
    QTY_IN_STOCK: 150.555,
    Dispatch_QTY: 45.2,
  };
  const val = evaluateAppSheetFormula(
    'ROUND([QTY_IN_STOCK] - [Dispatch_QTY], 2)',
    row
  );
  assert.equal(val, 105.36);
});

test('Formula Engine: evaluates IF, IFS, AND, OR, ISBLANK, ISNOTBLANK, IN, CONCATENATE', () => {
  const row = {
    Transaction_Type: 'ISSUE',
    From_WMS_Bin: 'G1AA-01',
    From_WIP_Bin: 'WIPPB3MR',
    PRODUCT_CODE: 'PB-SOS-1215',
    Balance_QTY: 90,
  };

  assert.equal(
    evaluateAppSheetFormula(
      'IFS([Transaction_Type] = "ISSUE", [From_WMS_Bin], [Transaction_Type] = "RETURN", [From_WIP_Bin])',
      row
    ),
    'G1AA-01'
  );

  assert.equal(
    evaluateAppSheetFormula(
      'AND(ISNOTBLANK([From_WMS_Bin]), [Balance_QTY] > 0, IN([Transaction_Type], "ISSUE", "RETURN"))',
      row
    ),
    true
  );

  assert.equal(
    evaluateAppSheetFormula(
      'CONCATENATE([PRODUCT_CODE], " | Bin: ", [From_WMS_Bin], " | Bal: ", [Balance_QTY])',
      row
    ),
    'PB-SOS-1215 | Bin: G1AA-01 | Bal: 90'
  );
});

test('Formula Engine: validates syntax and unknown columns', () => {
  const validCheck = validateAppSheetFormula(
    'IF([BALANCE] > 0, "AVAILABLE", "CLEARED")',
    ['BALANCE', 'QTY_IN', 'QTY_OUT']
  );
  assert.equal(validCheck.valid, true);
  assert.deepEqual(validCheck.referencedColumns, ['BALANCE']);
  assert.deepEqual(validCheck.usedFunctions, ['IF']);

  const invalidColCheck = validateAppSheetFormula(
    'IF([NON_EXISTENT] > 0, 1, 0)',
    ['BALANCE']
  );
  assert.equal(invalidColCheck.valid, false);
  assert.match(invalidColCheck.error || '', /Unknown column reference/);
});

test('Formula Engine: detects circular references between formula columns', () => {
  const noCycle = detectCircularFormulaReferences({
    BALANCE: '[QTY_IN] - [QTY_OUT]',
    LABEL: 'CONCATENATE([Product Code], " - ", [BALANCE])',
  });
  assert.equal(noCycle.hasCycle, false);

  const withCycle = detectCircularFormulaReferences({
    ColA: '[ColB] + 10',
    ColB: '[ColC] * 2',
    ColC: '[ColA] - 1',
  });
  assert.equal(withCycle.hasCycle, true);
  assert.ok(withCycle.cyclePath && withCycle.cyclePath.length >= 3);
});
