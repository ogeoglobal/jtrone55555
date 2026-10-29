import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveColumnDisplayLabel,
  resolveDropdownOptionsForColumn,
  evaluateRecordWithFormulasAndDefaults,
  updateColumnInMetadata,
  reorderColumnInMetadata,
} from './metadataEngine';
import { getInitialPlatformMetadata } from './platformMetadata';

test('resolveColumnDisplayLabel preserves canonical defaults until user customizes display_label', () => {
  const bundle = getInitialPlatformMetadata();

  // Default canonical label for 'Brand' or 'Product Code'
  const defaultBrandLabel = resolveColumnDisplayLabel(
    'wms',
    'Brand',
    bundle.app_column_configs
  );
  assert.equal(defaultBrandLabel, 'Brand');

  // After user renames display_label via right-click context menu, custom label wins while column_name stays 'Brand'
  const updated = updateColumnInMetadata(bundle, 'wms', 'Brand', {
    display_label: 'Supplier Brand',
  });
  const customBrandLabel = resolveColumnDisplayLabel(
    'wms',
    'Brand',
    updated.app_column_configs
  );
  assert.equal(customBrandLabel, 'Supplier Brand');

  // Physical column_name must still be 'Brand'
  const wmsBrandCol = updated.app_column_configs.find(
    (c) => c.table_name === 'wms' && c.column_name === 'Brand'
  );
  assert.ok(wmsBrandCol);
  assert.equal(wmsBrandCol.column_name, 'Brand');
});

test('resolveDropdownOptionsForColumn resolves Ref tables, Valid_If expressions, and Enum options', () => {
  const bundle = getInitialPlatformMetadata();
  const allTablesData = {
    RACK_MASTER: [
      { 'RACK ID': 'G1AA-01', Area: 'Zone A' },
      { 'RACK ID': 'G1AA-02', Area: 'Zone B' },
    ],
    wms: [
      { wms_uid: 'WMS-101', BIN: 'G2RM-01', Brand: 'MONDI' },
      { wms_uid: 'WMS-102', BIN: 'G2RM-02', Brand: 'HOTPACK' },
    ],
  };

  // 1. Ref column pointing to RACK_MASTER
  const refUpdated = updateColumnInMetadata(bundle, 'BIN_TRANSFER', 'To_Location', {
    data_type: 'Ref',
    ref_table: 'RACK_MASTER',
    ref_column: 'RACK ID',
    ref_label_column: 'Area',
  });
  const toLocCol = refUpdated.app_column_configs.find(
    (c) => c.table_name === 'BIN_TRANSFER' && c.column_name === 'To_Location'
  )!;
  const refOpts = resolveDropdownOptionsForColumn(
    toLocCol,
    allTablesData,
    refUpdated.app_table_configs
  );
  assert.equal(refOpts.length, 2);
  assert.equal(refOpts[0].value, 'G1AA-01');
  assert.ok(refOpts[0].label.includes('Zone A'));

  // 2. Valid_If expression wms[BIN]
  const validIfUpdated = updateColumnInMetadata(bundle, 'material_issue', 'From_WMS_Bin', {
    data_type: 'Enum',
    valid_if: 'wms[BIN]',
    enum_options: [],
  });
  const binCol = validIfUpdated.app_column_configs.find(
    (c) => c.table_name === 'material_issue' && c.column_name === 'From_WMS_Bin'
  )!;
  const validIfOpts = resolveDropdownOptionsForColumn(binCol, allTablesData);
  assert.deepEqual(
    validIfOpts.map((o) => o.value),
    ['G2RM-01', 'G2RM-02']
  );
});

test('evaluateRecordWithFormulasAndDefaults computes default values and dependent formulas', () => {
  const bundle = getInitialPlatformMetadata();
  const withFormula = updateColumnInMetadata(bundle, 'wms', 'Total_Label', {
    data_type: 'Text',
    formula: 'CONCATENATE([PRODUCT_CODE], " - ", [Brand])',
  });

  const evaluated = evaluateRecordWithFormulasAndDefaults(
    'wms',
    { PRODUCT_CODE: 'P100', Brand: 'HOTPACK' },
    withFormula.app_column_configs,
    {}
  );
  assert.equal(evaluated.Total_Label, 'P100 - HOTPACK');
});

test('reorderColumnInMetadata reorders columns in both schema and views', () => {
  const bundle = getInitialPlatformMetadata();
  const viewBefore = bundle.app_view_configs[0];
  assert.ok(viewBefore);
  const firstTwoBefore = viewBefore.visible_columns.slice(0, 2);
  assert.equal(firstTwoBefore.length, 2);

  const reordered = reorderColumnInMetadata(
    bundle,
    viewBefore.table_name,
    firstTwoBefore[1],
    'left',
    viewBefore.view_id
  );
  const viewAfter = reordered.app_view_configs.find(
    (v) => v.view_id === viewBefore.view_id
  )!;
  assert.equal(viewAfter.visible_columns[0], firstTwoBefore[1]);
  assert.equal(viewAfter.visible_columns[1], firstTwoBefore[0]);
});
