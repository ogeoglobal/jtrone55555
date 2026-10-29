import {
  AppColumnConfigRecord,
  AppTableConfigRecord,
  ColumnDataType,
  PlatformMetadataBundle,
} from './platformMetadata';
import { evaluateFormula } from './formulaEngine';

export const CANONICAL_DEFAULT_LABELS: Record<string, string> = {
  product_code: 'Product Code',
  'product code': 'Product Code',
  rm_product_code: 'Product Code',
  brand: 'Brand',
  'rm supplier': 'Brand',
  'paper supplier': 'Brand',
  suppl: 'Brand',
  description: 'Description',
  'product description': 'Description',
  des: 'Description',
  unit: 'Unit',
  qty: 'Qty',
  balance_qty: 'Qty',
  balance: 'Qty',
  transfer_qty: 'Qty',
  qty_in_stock: 'Qty',
  packing: 'Qty',
};

/**
 * Resolves the UI display label for a column while preserving its physical column_name.
 * If the user customized display_label (so it differs from the default auto-generated label),
 * the custom display_label always wins.
 */
export function resolveColumnDisplayLabel(
  tableName: string,
  columnName: string,
  columnConfigs: AppColumnConfigRecord[]
): string {
  const lowerTable = tableName.toLowerCase();
  const lowerCol = columnName.toLowerCase();

  const schemaCol = columnConfigs.find(
    (c) =>
      c.table_name.toLowerCase() === lowerTable &&
      c.column_name.toLowerCase() === lowerCol
  );

  const defaultAutoLabel = columnName.replace(/_/g, ' ');

  if (schemaCol && schemaCol.display_label && schemaCol.display_label.trim() !== '') {
    const trimmed = schemaCol.display_label.trim();
    const isUnmodifiedAutoLabel =
      trimmed.toLowerCase() === columnName.toLowerCase() ||
      trimmed.toLowerCase() === defaultAutoLabel.toLowerCase();

    if (!isUnmodifiedAutoLabel) {
      return trimmed;
    }
  }

  if (CANONICAL_DEFAULT_LABELS[lowerCol]) {
    return CANONICAL_DEFAULT_LABELS[lowerCol];
  }

  if (schemaCol?.display_label) {
    return schemaCol.display_label;
  }

  return defaultAutoLabel;
}

export interface DropdownOptionItem {
  value: string;
  label: string;
}

/**
 * Resolves dropdown options for a column from:
 * 1. Ref configuration (ref_table, ref_column, ref_label_column)
 * 2. Valid_If expression (e.g., wms[BIN], SORT(wms[BIN], FALSE), {"A","B"}, LIST("A","B"))
 * 3. Enum options (enum_options array)
 */
export function resolveDropdownOptionsForColumn(
  col: AppColumnConfigRecord,
  allTablesData: Record<string, Record<string, unknown>[]>,
  tableConfigs: AppTableConfigRecord[] = []
): DropdownOptionItem[] {
  const seen = new Set<string>();
  const result: DropdownOptionItem[] = [];

  const pushUnique = (val: unknown, lbl?: unknown) => {
    const vStr = String(val ?? '').trim();
    if (!vStr || seen.has(vStr)) return;
    seen.add(vStr);
    const lStr = String(lbl ?? val ?? '').trim() || vStr;
    result.push({ value: vStr, label: lStr });
  };

  // 1. Check Ref table source
  if (col.data_type === 'Ref' && col.ref_table) {
    const targetTableKey = Object.keys(allTablesData).find(
      (k) => k.toLowerCase() === col.ref_table!.toLowerCase()
    );
    const targetTableMeta = tableConfigs.find(
      (t) => t.table_name.toLowerCase() === col.ref_table!.toLowerCase()
    );
    const rows = targetTableKey ? allTablesData[targetTableKey] || [] : [];

    const keyCol =
      col.ref_column ||
      targetTableMeta?.primary_key ||
      (rows[0] ? Object.keys(rows[0])[0] : 'id');
    const labelCol =
      col.ref_label_column ||
      targetTableMeta?.label_column ||
      keyCol;

    for (const r of rows) {
      const keyVal = getRecordFieldCaseInsensitive(r, keyCol);
      const labelVal = getRecordFieldCaseInsensitive(r, labelCol);
      if (keyVal !== undefined && keyVal !== null && String(keyVal).trim() !== '') {
        const formattedLabel =
          labelVal && String(labelVal) !== String(keyVal)
            ? `${keyVal} — ${labelVal}`
            : String(keyVal);
        pushUnique(keyVal, formattedLabel);
      }
    }
  }

  // 2. Check Valid_If expression
  if (col.valid_if && col.valid_if.trim()) {
    const rawValidIf = col.valid_if.trim();
    // Pattern A: {"Opt1", "Opt2"}
    if (rawValidIf.startsWith('{') && rawValidIf.endsWith('}')) {
      const inner = rawValidIf.slice(1, -1);
      inner
        .split(',')
        .map((s) => s.trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean)
        .forEach((opt) => pushUnique(opt));
    } else {
      // Pattern B: TableName[ColumnName] inside SORT(...) or direct
      const tableColMatch = rawValidIf.match(/([A-Za-z0-9_]+)\[([^\]]+)\]/);
      if (tableColMatch) {
        const [, refTbl, refCol] = tableColMatch;
        const matchedKey = Object.keys(allTablesData).find(
          (k) => k.toLowerCase() === refTbl.toLowerCase()
        );
        const rows = matchedKey ? allTablesData[matchedKey] || [] : [];
        for (const r of rows) {
          const v = getRecordFieldCaseInsensitive(r, refCol);
          if (v !== undefined && v !== null) {
            pushUnique(v);
          }
        }
      } else {
        // Evaluate via formulaEngine (e.g. LIST("A", "B"))
        const evalRes = evaluateFormula(rawValidIf, { allTablesData });
        if (!evalRes.error && Array.isArray(evalRes.value)) {
          evalRes.value.forEach((item) => pushUnique(item));
        }
      }
    }
  }

  // 3. Check explicit enum_options
  if (Array.isArray(col.enum_options) && col.enum_options.length > 0) {
    for (const opt of col.enum_options) {
      pushUnique(opt);
    }
  }

  return result;
}

export function getRecordFieldCaseInsensitive(
  record: Record<string, unknown>,
  fieldName: string
): unknown {
  if (!record || !fieldName) return undefined;
  if (fieldName in record) return record[fieldName];
  const lower = fieldName.toLowerCase();
  const key = Object.keys(record).find((k) => k.toLowerCase() === lower);
  return key ? record[key] : undefined;
}

/**
 * Evaluates a record's default values and formulas for a given table.
 */
export function evaluateRecordWithFormulasAndDefaults(
  tableName: string,
  rawRecord: Record<string, unknown>,
  columnConfigs: AppColumnConfigRecord[],
  allTablesData: Record<string, Record<string, unknown>[]>
): Record<string, unknown> {
  const cols = columnConfigs
    .filter((c) => c.table_name.toLowerCase() === tableName.toLowerCase())
    .sort((a, b) => a.display_order - b.display_order);

  const nextRecord: Record<string, unknown> = { ...rawRecord };

  // Pass 1: Default values for blank fields
  for (const col of cols) {
    if (col.column_name === '_RowNumber') continue;
    const currentVal = nextRecord[col.column_name];
    const isBlank =
      currentVal === undefined ||
      currentVal === null ||
      (typeof currentVal === 'string' && currentVal.trim() === '');

    if (isBlank && col.default_value && col.default_value.trim() !== '') {
      const cleanDef = col.default_value.trim().replace(/^=\s*/, '');
      const evalRes = evaluateFormula(cleanDef, {
        record: nextRecord,
        allTablesData,
      });
      if (evalRes.error === null && evalRes.value !== null && evalRes.value !== '') {
        nextRecord[col.column_name] = evalRes.value;
      } else {
        nextRecord[col.column_name] = cleanDef.replace(/^["']|["']$/g, '');
      }
    }
  }

  // Pass 2: Formulas (run twice to resolve chained column formulas)
  for (let pass = 0; pass < 2; pass++) {
    for (const col of cols) {
      if (col.column_name === '_RowNumber') continue;
      if (col.formula && col.formula.trim() !== '') {
        const evalRes = evaluateFormula(col.formula, {
          record: nextRecord,
          allTablesData,
        });
        if (evalRes.error === null && evalRes.value !== null) {
          nextRecord[col.column_name] = evalRes.value;
        }
      }
    }
  }

  return nextRecord;
}

/**
 * Updates or creates a column configuration in the PlatformMetadataBundle
 * while keeping app_formula_configs and app_relationship_configs in sync.
 */
export function updateColumnInMetadata(
  bundle: PlatformMetadataBundle,
  tableName: string,
  columnName: string,
  patch: Partial<AppColumnConfigRecord>
): PlatformMetadataBundle {
  const lowerTable = tableName.toLowerCase();
  const lowerCol = columnName.toLowerCase();

  const existingIdx = bundle.app_column_configs.findIndex(
    (c) =>
      c.table_name.toLowerCase() === lowerTable &&
      c.column_name.toLowerCase() === lowerCol
  );

  // Never allow changing the physical column_name via UI presentation patch unless explicitly requested
  const safePatch = { ...patch };
  delete safePatch.column_name;
  delete safePatch.table_name;

  let updatedColumn: AppColumnConfigRecord;
  let nextColumns: AppColumnConfigRecord[];

  if (existingIdx >= 0) {
    const current = bundle.app_column_configs[existingIdx];
    updatedColumn = {
      ...current,
      ...safePatch,
    };
    nextColumns = bundle.app_column_configs.map((c, idx) =>
      idx === existingIdx ? updatedColumn : c
    );
  } else {
    const tableCols = bundle.app_column_configs.filter(
      (c) => c.table_name.toLowerCase() === lowerTable
    );
    const maxOrder = tableCols.reduce(
      (max, c) => Math.max(max, c.display_order || 0),
      0
    );
    const canonicalTable =
      bundle.app_table_configs.find(
        (t) => t.table_name.toLowerCase() === lowerTable
      )?.table_name || tableName;

    const inferredType: ColumnDataType =
      safePatch.data_type ||
      (lowerCol.includes('qty') || lowerCol.includes('balance')
        ? 'Decimal'
        : 'Text');

    updatedColumn = {
      column_id: `${canonicalTable}.${columnName}`,
      table_name: canonicalTable,
      column_name: columnName,
      display_label:
        safePatch.display_label ||
        CANONICAL_DEFAULT_LABELS[lowerCol] ||
        columnName.replace(/_/g, ' '),
      data_type: inferredType,
      column_kind: safePatch.formula ? 'CALCULATED' : 'PHYSICAL',
      width: 'md',
      alignment: ['Integer', 'Decimal', 'Currency', 'Percentage'].includes(inferredType)
        ? 'right'
        : 'left',
      is_key: false,
      is_label: false,
      is_required: false,
      is_visible: true,
      is_editable: true,
      is_searchable: true,
      is_sortable: true,
      is_sensitive: false,
      default_value: '',
      enum_options: [],
      input_mode: 'Auto',
      allow_other_values: false,
      auto_complete_other: false,
      valid_if: '',
      invalid_error_message: '',
      show_if: '',
      required_if: '',
      editable_if: '',
      formula: '',
      display_order: maxOrder + 1,
      ...safePatch,
    };
    nextColumns = [...bundle.app_column_configs, updatedColumn];
  }

  // Synchronize app_formula_configs if formula was updated
  let nextFormulas = [...bundle.app_formula_configs];
  if (patch.formula !== undefined) {
    const existingFormulaIdx = nextFormulas.findIndex(
      (f) =>
        f.table_name.toLowerCase() === lowerTable &&
        f.column_name.toLowerCase() === lowerCol
    );
    if (patch.formula.trim() === '') {
      if (existingFormulaIdx >= 0) {
        nextFormulas.splice(existingFormulaIdx, 1);
      }
    } else if (existingFormulaIdx >= 0) {
      nextFormulas[existingFormulaIdx] = {
        ...nextFormulas[existingFormulaIdx],
        expression: patch.formula,
      };
    } else {
      nextFormulas.push({
        formula_id: `FRM-${updatedColumn.table_name}-${updatedColumn.column_name}`,
        table_name: updatedColumn.table_name,
        column_name: updatedColumn.column_name,
        expression: patch.formula,
        run_on: 'ON_FORM_ENTRY',
        is_read_only: true,
        description: `Formula for ${updatedColumn.display_label}`,
      });
    }
  }

  // Synchronize app_relationship_configs if ref_table was updated
  let nextRelationships = [...bundle.app_relationship_configs];
  if (patch.ref_table !== undefined || patch.data_type === 'Ref') {
    const existingRelIdx = nextRelationships.findIndex(
      (r) =>
        r.source_table.toLowerCase() === lowerTable &&
        r.source_column.toLowerCase() === lowerCol
    );
    if (updatedColumn.data_type === 'Ref' && updatedColumn.ref_table) {
      const relRecord = {
        relationship_id:
          existingRelIdx >= 0
            ? nextRelationships[existingRelIdx].relationship_id
            : `REL-${updatedColumn.table_name}-${updatedColumn.column_name}`,
        name: `${updatedColumn.table_name}.${updatedColumn.column_name} -> ${updatedColumn.ref_table}`,
        source_table: updatedColumn.table_name,
        source_column: updatedColumn.column_name,
        target_table: updatedColumn.ref_table,
        target_key_column: updatedColumn.ref_column || 'id',
        target_label_column:
          updatedColumn.ref_label_column || updatedColumn.ref_column || 'id',
        relationship_type: 'MANY_TO_ONE_REF' as const,
        enforce_foreign_key: true,
      };
      if (existingRelIdx >= 0) {
        nextRelationships[existingRelIdx] = relRecord;
      } else {
        nextRelationships.push(relRecord);
      }
    }
  }

  return {
    ...bundle,
    version: (bundle.version || 10) + 1,
    updated_at: new Date().toISOString(),
    app_column_configs: nextColumns,
    app_formula_configs: nextFormulas,
    app_relationship_configs: nextRelationships,
  };
}

/**
 * Moves a column left/up or right/down in both app_column_configs and matching app_view_configs.
 */
export function reorderColumnInMetadata(
  bundle: PlatformMetadataBundle,
  tableName: string,
  columnName: string,
  direction: 'left' | 'right',
  viewId?: string
): PlatformMetadataBundle {
  const lowerTable = tableName.toLowerCase();
  const lowerCol = columnName.toLowerCase();

  // 1. Update display_order in app_column_configs for this table
  const tableCols = bundle.app_column_configs
    .filter((c) => c.table_name.toLowerCase() === lowerTable)
    .sort((a, b) => a.display_order - b.display_order);

  const colIdx = tableCols.findIndex(
    (c) => c.column_name.toLowerCase() === lowerCol
  );
  const swapIdx = direction === 'left' ? colIdx - 1 : colIdx + 1;

  let nextColConfigs = [...bundle.app_column_configs];
  if (colIdx >= 0 && swapIdx >= 0 && swapIdx < tableCols.length) {
    const reordered = [...tableCols];
    const [moved] = reordered.splice(colIdx, 1);
    reordered.splice(swapIdx, 0, moved);
    const orderMap = new Map<string, number>();
    reordered.forEach((c, idx) => {
      orderMap.set(c.column_id, idx + 1);
    });
    nextColConfigs = nextColConfigs.map((c) =>
      orderMap.has(c.column_id)
        ? { ...c, display_order: orderMap.get(c.column_id)! }
        : c
    );
  }

  // 2. Update visible_columns in matching views
  const nextViews = bundle.app_view_configs.map((v) => {
    const isTargetView = viewId
      ? v.view_id === viewId
      : v.table_name.toLowerCase() === lowerTable;
    if (!isTargetView || !Array.isArray(v.visible_columns)) return v;

    const vIdx = v.visible_columns.findIndex(
      (col) => col.toLowerCase() === lowerCol
    );
    const vSwap = direction === 'left' ? vIdx - 1 : vIdx + 1;
    if (vIdx >= 0 && vSwap >= 0 && vSwap < v.visible_columns.length) {
      const nextVis = [...v.visible_columns];
      const [moved] = nextVis.splice(vIdx, 1);
      nextVis.splice(vSwap, 0, moved);
      return { ...v, visible_columns: nextVis };
    }
    return v;
  });

  return {
    ...bundle,
    version: (bundle.version || 10) + 1,
    updated_at: new Date().toISOString(),
    app_column_configs: nextColConfigs,
    app_view_configs: nextViews,
  };
}

/**
 * Reorders columns by dragging sourceCol onto targetCol.
 * If viewId is provided, updates that specific view's visible_columns order without mutating other views on the same table.
 * Also updates table-level display_order when no viewId is specified or when reordering in the Data schema editor.
 */
export function reorderColumnsByDrag(
  bundle: PlatformMetadataBundle,
  tableName: string,
  sourceColumnName: string,
  targetColumnName: string,
  viewId?: string
): PlatformMetadataBundle {
  if (sourceColumnName.toLowerCase() === targetColumnName.toLowerCase()) {
    return bundle;
  }

  const lowerTable = tableName.toLowerCase();
  const lowerSource = sourceColumnName.toLowerCase();
  const lowerTarget = targetColumnName.toLowerCase();

  let nextColConfigs = [...bundle.app_column_configs];
  if (!viewId) {
    const tableCols = bundle.app_column_configs
      .filter((c) => c.table_name.toLowerCase() === lowerTable)
      .sort((a, b) => a.display_order - b.display_order);
    const fromIdx = tableCols.findIndex((c) => c.column_name.toLowerCase() === lowerSource);
    const toIdx = tableCols.findIndex((c) => c.column_name.toLowerCase() === lowerTarget);
    if (fromIdx >= 0 && toIdx >= 0) {
      const reordered = [...tableCols];
      const [moved] = reordered.splice(fromIdx, 1);
      reordered.splice(toIdx, 0, moved);
      const orderMap = new Map<string, number>();
      reordered.forEach((c, idx) => orderMap.set(c.column_id, idx + 1));
      nextColConfigs = nextColConfigs.map((c) =>
        orderMap.has(c.column_id) ? { ...c, display_order: orderMap.get(c.column_id)! } : c
      );
    }
  }

  const nextViews = bundle.app_view_configs.map((v) => {
    const isTargetView = viewId
      ? v.view_id === viewId
      : v.table_name.toLowerCase() === lowerTable;
    if (!isTargetView || !Array.isArray(v.visible_columns)) return v;

    const fromIdx = v.visible_columns.findIndex((c) => c.toLowerCase() === lowerSource);
    const toIdx = v.visible_columns.findIndex((c) => c.toLowerCase() === lowerTarget);
    if (fromIdx >= 0 && toIdx >= 0) {
      const nextVis = [...v.visible_columns];
      const [moved] = nextVis.splice(fromIdx, 1);
      nextVis.splice(toIdx, 0, moved);
      return { ...v, visible_columns: nextVis };
    }
    return v;
  });

  return {
    ...bundle,
    version: (bundle.version || 10) + 1,
    updated_at: new Date().toISOString(),
    app_column_configs: nextColConfigs,
    app_view_configs: nextViews,
  };
}

