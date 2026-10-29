export type PlatformRole =
  | 'Platform Owner'
  | 'Platform Admin'
  | 'Administrator'
  | 'Standard User';

export type ColumnDataType =
  | 'Text'
  | 'LongText'
  | 'Integer'
  | 'Decimal'
  | 'Currency'
  | 'Percentage'
  | 'Boolean'
  | 'Date'
  | 'Time'
  | 'Timestamp'
  | 'Email'
  | 'Phone'
  | 'UUID'
  | 'JSON'
  | 'Enum'
  | 'Ref';

export type ViewLayoutType =
  | 'Table'
  | 'Form'
  | 'Detail'
  | 'Dashboard'
  | 'Calendar'
  | 'Deck';

export interface AppModuleRecord {
  module_id: string;
  name: string;
  code: string;
  display_order: number;
  visible_roles: PlatformRole[];
  updated_at: string;
}

export interface AppTableConfigRecord {
  table_id: string;
  table_name: string;
  display_name: string;
  module_id: string;
  primary_key: string;
  label_column: string;
  is_discovered_in_supabase: boolean;
  allow_add: boolean;
  allow_edit: boolean;
  allow_delete: boolean;
  updated_at: string;
}

export interface AppColumnConfigRecord {
  column_id: string;
  table_name: string;
  column_name: string;
  display_label: string;
  data_type: ColumnDataType;
  column_kind: 'PHYSICAL' | 'VIRTUAL' | 'CALCULATED';
  width: 'sm' | 'md' | 'lg' | 'auto';
  alignment: 'left' | 'center' | 'right';
  is_key: boolean;
  is_label: boolean;
  is_required: boolean;
  is_visible: boolean;
  is_editable: boolean;
  is_searchable: boolean;
  is_sortable: boolean;
  is_sensitive: boolean;
  default_value: string;
  enum_options: string[];
  input_mode: 'Auto' | 'Buttons' | 'Stack' | 'Dropdown';
  allow_other_values: boolean;
  auto_complete_other: boolean;
  valid_if: string;
  invalid_error_message: string;
  show_if: string;
  required_if: string;
  editable_if: string;
  formula: string;
  ref_table?: string;
  ref_column?: string;
  ref_label_column?: string;
  display_format?: string;
  display_order: number;
  is_frozen?: boolean;
  wrap_text?: boolean;
  custom_width_px?: number;
}

export interface AppRelationshipConfigRecord {
  relationship_id: string;
  name: string;
  source_table: string;
  source_column: string;
  target_table: string;
  target_key_column: string;
  target_label_column: string;
  relationship_type: 'MANY_TO_ONE_REF' | 'PARENT_CHILD_INLINE' | 'DEPENDENT_DROPDOWN';
  filter_expression?: string;
  enforce_foreign_key: boolean;
}

export interface AppFormulaConfigRecord {
  formula_id: string;
  table_name: string;
  column_name: string;
  expression: string;
  run_on: 'ON_FORM_ENTRY' | 'ON_RECORD_SAVE' | 'ON_RELATED_CHANGE';
  is_read_only: boolean;
  description: string;
}

export interface AppViewConfigRecord {
  view_id: string;
  view_name: string;
  table_name: string;
  module_id: string;
  view_type: ViewLayoutType;
  visible_columns: string[];
  target_dashboard_id?: string;
  sort_column?: string;
  sort_direction: 'ASC' | 'DESC';
  group_by_column?: string;
  filter_expression?: string;
  page_size: number;
  enable_search: boolean;
  row_actions: string[];
  date_column?: string;
  column_widths?: Record<string, 'sm' | 'md' | 'lg' | 'auto'>;
  frozen_columns?: string[];
  hidden_columns?: string[];
}

export interface AppFormSection {
  section_id: string;
  title: string;
  columns: Array<{
    column_name: string;
    width: '1/3' | '1/2' | 'full';
  }>;
}

export interface AppFormConfigRecord {
  form_id: string;
  table_name: string;
  form_title: string;
  layout_mode: 'SECTIONS' | 'TABS';
  sections: AppFormSection[];
}

export interface AppActionConfigRecord {
  action_id: string;
  name: string;
  table_name: string;
  action_type:
    | 'OPEN_RECORD'
    | 'NAVIGATE_VIEW'
    | 'ADD_RECORD'
    | 'EDIT_RECORD'
    | 'DELETE_RECORD'
    | 'CHANGE_STATUS'
    | 'SERVER_OPERATION'
    | 'TRIGGER_WORKFLOW';
  target_view_id?: string;
  status_field?: string;
  status_value?: string;
  condition_expression?: string;
  allowed_roles: PlatformRole[];
}

export interface AppWorkflowConfigRecord {
  workflow_id: string;
  name: string;
  table_name: string;
  trigger_event: 'ON_CREATE' | 'ON_UPDATE' | 'ON_APPROVAL_REQUEST' | 'ON_STATUS_CHANGE';
  condition_expression: string;
  server_action: string;
  is_enabled: boolean;
  is_implemented_on_server: boolean;
}

export interface AppRolePermissionRecord {
  role_id: string;
  role_name: PlatformRole;
  can_view: boolean;
  can_add: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_print: boolean;
  can_export: boolean;
  can_view_sensitive: boolean;
  can_manage_config: boolean;
  allowed_modules: string[];
}

export interface AppSchemaMigrationRecord {
  migration_id: string;
  title: string;
  change_type: 'CREATE_TABLE' | 'ADD_COLUMN' | 'ALTER_COLUMN' | 'CREATE_METADATA_TABLES' | 'RLS_POLICY';
  target_table: string;
  sql_up: string;
  sql_rollback: string;
  destructive_warning?: string;
  status: 'PREVIEW' | 'APPLIED' | 'FAILED';
  created_by: string;
  created_at: string;
  applied_at?: string;
  result_message?: string;
}

export interface PlatformMetadataBundle {
  version: number;
  updated_at: string;
  app_modules: AppModuleRecord[];
  app_table_configs: AppTableConfigRecord[];
  app_column_configs: AppColumnConfigRecord[];
  app_relationship_configs: AppRelationshipConfigRecord[];
  app_formula_configs: AppFormulaConfigRecord[];
  app_view_configs: AppViewConfigRecord[];
  app_form_configs: AppFormConfigRecord[];
  app_action_configs: AppActionConfigRecord[];
  app_workflow_configs: AppWorkflowConfigRecord[];
  app_role_permissions: AppRolePermissionRecord[];
  app_schema_migrations: AppSchemaMigrationRecord[];
}

export const INITIAL_ROLE_PERMISSIONS: AppRolePermissionRecord[] = [
  {
    role_id: 'ROLE-OWNER',
    role_name: 'Platform Owner',
    can_view: true,
    can_add: true,
    can_edit: true,
    can_delete: true,
    can_print: true,
    can_export: true,
    can_view_sensitive: true,
    can_manage_config: true,
    allowed_modules: ['WMS', 'INVENTORY', 'PRODUCTION', 'QC', 'BUILDER', 'ADMIN'],
  },
  {
    role_id: 'ROLE-PADMIN',
    role_name: 'Platform Admin',
    can_view: true,
    can_add: true,
    can_edit: true,
    can_delete: true,
    can_print: true,
    can_export: true,
    can_view_sensitive: true,
    can_manage_config: false,
    allowed_modules: ['WMS', 'INVENTORY', 'PRODUCTION', 'QC', 'ADMIN'],
  },
  {
    role_id: 'ROLE-ADMIN',
    role_name: 'Administrator',
    can_view: true,
    can_add: true,
    can_edit: true,
    can_delete: false,
    can_print: true,
    can_export: true,
    can_view_sensitive: true,
    can_manage_config: false,
    allowed_modules: ['WMS', 'INVENTORY', 'PRODUCTION', 'QC'],
  },
  {
    role_id: 'ROLE-USER',
    role_name: 'Standard User',
    can_view: true,
    can_add: true,
    can_edit: true,
    can_delete: false,
    can_print: true,
    can_export: false,
    can_view_sensitive: false,
    can_manage_config: false,
    allowed_modules: ['WMS', 'INVENTORY', 'PRODUCTION', 'QC'],
  },
];

export const INITIAL_MODULES: AppModuleRecord[] = [
  {
    module_id: 'WMS',
    name: 'Warehouse & Dispatch',
    code: 'WMS',
    display_order: 1,
    visible_roles: ['Platform Owner', 'Platform Admin', 'Administrator', 'Standard User'],
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    module_id: 'INVENTORY',
    name: 'Inventory & Material Flow',
    code: 'INVENTORY',
    display_order: 2,
    visible_roles: ['Platform Owner', 'Platform Admin', 'Administrator', 'Standard User'],
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    module_id: 'PRODUCTION',
    name: 'Shop-Floor Production',
    code: 'PRODUCTION',
    display_order: 3,
    visible_roles: ['Platform Owner', 'Platform Admin', 'Administrator', 'Standard User'],
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    module_id: 'QC',
    name: 'Quality Control',
    code: 'QC',
    display_order: 4,
    visible_roles: ['Platform Owner', 'Platform Admin', 'Administrator', 'Standard User'],
    updated_at: '2026-10-25T08:00:00Z',
  },
];

export const INITIAL_TABLE_CONFIGS: AppTableConfigRecord[] = [
  {
    table_id: 'TBL-WMS',
    table_name: 'wms',
    display_name: 'Warehouse Bin Stock (wms)',
    module_id: 'INVENTORY',
    primary_key: 'wms_uid',
    label_column: 'LABEL',
    is_discovered_in_supabase: true,
    allow_add: true,
    allow_edit: true,
    allow_delete: false,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-GFG',
    table_name: 'GFG',
    display_name: 'GFG Staging Stock (GFG)',
    module_id: 'WMS',
    primary_key: 'GFG_UID',
    label_column: 'LABEL',
    is_discovered_in_supabase: true,
    allow_add: true,
    allow_edit: true,
    allow_delete: false,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-WIP',
    table_name: 'wip',
    display_name: 'WIP Floor Stock (wip)',
    module_id: 'INVENTORY',
    primary_key: 'wip_uid',
    label_column: 'LABEL',
    is_discovered_in_supabase: true,
    allow_add: true,
    allow_edit: true,
    allow_delete: false,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-MAT-ISSUE',
    table_name: 'material_issue',
    display_name: 'Material Issue & Return (material_issue)',
    module_id: 'INVENTORY',
    primary_key: 'issue_uid',
    label_column: 'Batch No',
    is_discovered_in_supabase: true,
    allow_add: true,
    allow_edit: true,
    allow_delete: true,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-PROD-ENTRY',
    table_name: 'production_entry',
    display_name: 'Production Entry (production_entry)',
    module_id: 'PRODUCTION',
    primary_key: 'ID',
    label_column: 'Product Code',
    is_discovered_in_supabase: true,
    allow_add: true,
    allow_edit: true,
    allow_delete: true,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-PROD-RM',
    table_name: 'production_rm_consumption',
    display_name: 'RM Roll Consumption (production_rm_consumption)',
    module_id: 'PRODUCTION',
    primary_key: 'consumption_uid',
    label_column: 'Batch_No',
    is_discovered_in_supabase: true,
    allow_add: true,
    allow_edit: true,
    allow_delete: true,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-LOAD-MASTER',
    table_name: 'loading_master',
    display_name: 'Dispatch Loading Header (loading_master)',
    module_id: 'WMS',
    primary_key: 'loading_uid',
    label_column: 'DOC NO',
    is_discovered_in_supabase: true,
    allow_add: true,
    allow_edit: true,
    allow_delete: false,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-GFG-DISP',
    table_name: 'GFG_DISPATCH',
    display_name: 'FG Dispatch Lines (GFG_DISPATCH)',
    module_id: 'WMS',
    primary_key: 'dispatch_uid',
    label_column: 'DISPATCH_LABEL',
    is_discovered_in_supabase: true,
    allow_add: true,
    allow_edit: true,
    allow_delete: true,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-PROD-MASTER',
    table_name: 'product_master',
    display_name: 'Product Master Catalog (product_master)',
    module_id: 'WMS',
    primary_key: 'Product_ID',
    label_column: 'Product Code',
    is_discovered_in_supabase: true,
    allow_add: true,
    allow_edit: true,
    allow_delete: false,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-BIN-XFER',
    table_name: 'BIN_TRANSFER',
    display_name: 'BIN_TRANSFER',
    module_id: 'WMS',
    primary_key: 'transfer_uid',
    label_column: 'transfer_uid',
    is_discovered_in_supabase: false,
    allow_add: true,
    allow_edit: true,
    allow_delete: true,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-JOB-REC',
    table_name: 'JOB_RECEIPT',
    display_name: 'JOB_RECEIPT (1)',
    module_id: 'WMS',
    primary_key: 'ID',
    label_column: 'Barcode No',
    is_discovered_in_supabase: false,
    allow_add: true,
    allow_edit: true,
    allow_delete: true,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-QC-DATA',
    table_name: 'QC_DATA',
    display_name: 'QC_DATA',
    module_id: 'QC',
    primary_key: 'UID',
    label_column: 'PRODUCT CODE',
    is_discovered_in_supabase: false,
    allow_add: true,
    allow_edit: true,
    allow_delete: true,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-RACK',
    table_name: 'RACK_MASTER',
    display_name: 'RACK_MASTER',
    module_id: 'WMS',
    primary_key: 'BIN',
    label_column: 'BIN',
    is_discovered_in_supabase: false,
    allow_add: true,
    allow_edit: true,
    allow_delete: false,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-DEPT-PICKER',
    table_name: 'Dept_Picker',
    display_name: 'Dept_Picker',
    module_id: 'PRODUCTION',
    primary_key: 'Dept_Code',
    label_column: 'Dept_Name',
    is_discovered_in_supabase: false,
    allow_add: true,
    allow_edit: true,
    allow_delete: false,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-MACHINE',
    table_name: 'MACHINE_MASTER',
    display_name: 'MACHINE_MASTER',
    module_id: 'PRODUCTION',
    primary_key: 'Machine_Code',
    label_column: 'Machine_Name',
    is_discovered_in_supabase: false,
    allow_add: true,
    allow_edit: true,
    allow_delete: false,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-EMPLOYEE',
    table_name: 'Employee_Master',
    display_name: 'Employee_Master',
    module_id: 'PRODUCTION',
    primary_key: 'Emp_ID',
    label_column: 'Employee_Name',
    is_discovered_in_supabase: false,
    allow_add: true,
    allow_edit: true,
    allow_delete: false,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-CHAT',
    table_name: 'Chat_Messages',
    display_name: 'Chat_Messages',
    module_id: 'PRODUCTION',
    primary_key: 'chat_uid',
    label_column: 'Message',
    is_discovered_in_supabase: false,
    allow_add: true,
    allow_edit: true,
    allow_delete: true,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-JOBFAL',
    table_name: 'JOBFALREPORT',
    display_name: 'JOBFALREPORT',
    module_id: 'PRODUCTION',
    primary_key: 'JOB NO',
    label_column: 'PRODUCT NAME',
    is_discovered_in_supabase: false,
    allow_add: true,
    allow_edit: true,
    allow_delete: false,
    updated_at: '2026-10-25T08:00:00Z',
  },
  {
    table_id: 'TBL-MISMATCH',
    table_name: 'Mismatch_Report',
    display_name: 'Mismatch_Report',
    module_id: 'PRODUCTION',
    primary_key: 'ID',
    label_column: 'Job Number',
    is_discovered_in_supabase: false,
    allow_add: false,
    allow_edit: false,
    allow_delete: false,
    updated_at: '2026-10-25T08:00:00Z',
  },
];

function makeCol(
  table_name: string,
  order: number,
  column_name: string,
  data_type: ColumnDataType,
  overrides: Partial<AppColumnConfigRecord> = {}
): AppColumnConfigRecord {
  return {
    column_id: `${table_name}.${column_name}`,
    table_name,
    column_name,
    display_label: overrides.display_label || column_name.replace(/_/g, ' '),
    data_type,
    column_kind: overrides.column_kind || 'PHYSICAL',
    width: overrides.width || 'md',
    alignment:
      overrides.alignment ||
      (['Integer', 'Decimal', 'Currency', 'Percentage'].includes(data_type)
        ? 'right'
        : 'left'),
    is_key: Boolean(overrides.is_key),
    is_label: Boolean(overrides.is_label),
    is_required: Boolean(overrides.is_required),
    is_visible: overrides.is_visible !== undefined ? overrides.is_visible : true,
    is_editable: overrides.is_editable !== undefined ? overrides.is_editable : true,
    is_searchable:
      overrides.is_searchable !== undefined ? overrides.is_searchable : true,
    is_sortable: overrides.is_sortable !== undefined ? overrides.is_sortable : true,
    is_sensitive: Boolean(overrides.is_sensitive),
    default_value: overrides.default_value || '',
    enum_options: overrides.enum_options || [],
    input_mode: overrides.input_mode || 'Auto',
    allow_other_values: Boolean(overrides.allow_other_values),
    auto_complete_other: Boolean(overrides.auto_complete_other),
    valid_if: overrides.valid_if || '',
    invalid_error_message: overrides.invalid_error_message || '',
    show_if: overrides.show_if || '',
    required_if: overrides.required_if || '',
    editable_if: overrides.editable_if || '',
    formula: overrides.formula || '',
    ref_table: overrides.ref_table,
    ref_column: overrides.ref_column,
    ref_label_column: overrides.ref_label_column,
    display_format: overrides.display_format,
    display_order: order,
  };
}

export const INITIAL_COLUMN_CONFIGS: AppColumnConfigRecord[] = [
  // material_issue (18 discovered columns)
  makeCol('material_issue', 1, 'issue_uid', 'UUID', {
    is_key: true,
    is_required: true,
    is_editable: false,
    default_value: 'UNIQUEID()',
  }),
  makeCol('material_issue', 2, 'Timestamp', 'Timestamp', {
    is_required: true,
    is_editable: false,
    default_value: 'NOW()',
  }),
  makeCol('material_issue', 3, 'Userstamp', 'Enum', {
    is_required: true,
    enum_options: ['PREM', 'SUDHEER'],
    input_mode: 'Buttons',
  }),
  makeCol('material_issue', 4, 'Transaction_Type', 'Enum', {
    is_required: true,
    default_value: '"ISSUE"',
    enum_options: ['ISSUE', 'RETURN', 'WIP_TO_WIP'],
    input_mode: 'Buttons',
  }),
  makeCol('material_issue', 5, 'Batch No', 'Text', {
    is_label: true,
    display_label: 'Batch No (QR Scan)',
  }),
  makeCol('material_issue', 6, 'From_WMS_Bin', 'Enum', {
    enum_options: ['G1AA-01', 'G1AA-02', 'G2RM-01', 'G2RM-02', 'G2RM-03'],
    allow_other_values: true,
    valid_if: 'SORT(wms[BIN], FALSE)',
    required_if: '[Transaction_Type] = "ISSUE"',
    show_if: '[Transaction_Type] = "ISSUE"',
  }),
  makeCol('material_issue', 7, 'wms_stock_uid', 'Ref', {
    ref_table: 'wms',
    ref_column: 'wms_uid',
    ref_label_column: 'LABEL',
    valid_if: 'SELECT(wms[wms_uid], AND([BIN] = [From_WMS_Bin], [Balance_QTY] > 0))',
    required_if: '[Transaction_Type] = "ISSUE"',
    show_if: '[Transaction_Type] = "ISSUE"',
  }),
  makeCol('material_issue', 8, 'From_WIP_Bin', 'Enum', {
    enum_options: ['WIPPB3MR', 'WIPPBCUR', 'WIP_ALU', 'WIP_STRAW', 'WIP_INJ'],
    valid_if: 'SORT(wip[WIP_BIN], FALSE)',
    required_if: 'OR([Transaction_Type] = "RETURN", [Transaction_Type] = "WIP_TO_WIP")',
    show_if: 'OR([Transaction_Type] = "RETURN", [Transaction_Type] = "WIP_TO_WIP")',
  }),
  makeCol('material_issue', 9, 'wip_stock_uid', 'Ref', {
    ref_table: 'wip',
    ref_column: 'wip_uid',
    ref_label_column: 'LABEL',
    required_if: 'OR([Transaction_Type] = "RETURN", [Transaction_Type] = "WIP_TO_WIP")',
    show_if: 'OR([Transaction_Type] = "RETURN", [Transaction_Type] = "WIP_TO_WIP")',
  }),
  makeCol('material_issue', 10, 'To_WIP_Bin', 'Enum', {
    enum_options: ['WIPPB3MR', 'WIPPBCUR', 'WIP_ALU', 'WIP_STRAW', 'WIP_INJ'],
    required_if: 'OR([Transaction_Type] = "ISSUE", [Transaction_Type] = "WIP_TO_WIP")',
    show_if: 'OR([Transaction_Type] = "ISSUE", [Transaction_Type] = "WIP_TO_WIP")',
  }),
  makeCol('material_issue', 11, 'To_WMS_Bin', 'Enum', {
    enum_options: ['G1AA-01', 'G1AA-02', 'G2RM-01', 'G2RM-02', 'G2RM-03', 'FG-RET-01'],
    required_if: '[Transaction_Type] = "RETURN"',
    show_if: '[Transaction_Type] = "RETURN"',
  }),
  makeCol('material_issue', 12, 'Product Code', 'Text', {
    is_editable: false,
    column_kind: 'CALCULATED',
    formula: 'IFS([Transaction_Type] = "ISSUE", [wms_stock_uid].[PRODUCT_CODE], TRUE, [wip_stock_uid].[PRODUCT_CODE])',
  }),
  makeCol('material_issue', 13, 'Description', 'Text', {
    is_editable: false,
    column_kind: 'CALCULATED',
    formula: 'IFS([Transaction_Type] = "ISSUE", [wms_stock_uid].[Description], TRUE, [wip_stock_uid].[Description])',
  }),
  makeCol('material_issue', 14, 'Brand', 'Text', {
    is_editable: false,
    column_kind: 'CALCULATED',
  }),
  makeCol('material_issue', 15, 'Unit', 'Text', {
    is_editable: false,
    column_kind: 'CALCULATED',
  }),
  makeCol('material_issue', 16, 'QTY', 'Decimal', {
    is_required: true,
    valid_if: '[QTY] > 0',
    invalid_error_message: 'Quantity must be greater than zero.',
  }),
  makeCol('material_issue', 17, 'Job No', 'Text', {}),
  makeCol('material_issue', 18, 'Remarks', 'LongText', {}),

  // wms (16 discovered columns)
  makeCol('wms', 1, 'wms_uid', 'UUID', { is_key: true, is_required: true, is_editable: false }),
  makeCol('wms', 2, 'Receipt_Type', 'Enum', {
    is_required: true,
    enum_options: ['PURCHASE', 'FG_RETURN', 'WIP_RETURN'],
    input_mode: 'Buttons',
  }),
  makeCol('wms', 3, 'PO_No', 'Text', { show_if: '[Receipt_Type] = "PURCHASE"' }),
  makeCol('wms', 4, 'Source_Dispatch_UID', 'Ref', {
    ref_table: 'GFG_DISPATCH',
    ref_column: 'dispatch_uid',
    ref_label_column: 'DISPATCH_LABEL',
    show_if: '[Receipt_Type] = "FG_RETURN"',
  }),
  makeCol('wms', 5, 'PRODUCT_CODE', 'Ref', {
    is_required: true,
    ref_table: 'product_master',
    ref_column: 'Product Code',
    ref_label_column: 'des',
  }),
  makeCol('wms', 6, 'Description', 'Text', { is_editable: false }),
  makeCol('wms', 7, 'UNIT', 'Text', { is_editable: false }),
  makeCol('wms', 8, 'Brand', 'Text', { is_editable: false }),
  makeCol('wms', 9, 'Batch_No', 'Text', { is_required: true }),
  makeCol('wms', 10, 'BIN', 'Enum', {
    is_required: true,
    enum_options: ['G1AA-01', 'G1AA-02', 'G1AB-01', 'G2RM-01', 'G2RM-02', 'G2RM-03', 'FG-RET-01'],
  }),
  makeCol('wms', 11, 'QTY_IN_STOCK', 'Decimal', { is_required: true, valid_if: '[QTY_IN_STOCK] > 0' }),
  makeCol('wms', 12, 'Dispatch_QTY', 'Decimal', { is_editable: false, default_value: '0' }),
  makeCol('wms', 13, 'Balance_QTY', 'Decimal', {
    is_editable: false,
    column_kind: 'CALCULATED',
    formula: 'ROUND([QTY_IN_STOCK] - [Dispatch_QTY], 2)',
  }),
  makeCol('wms', 14, 'LABEL', 'Text', {
    is_label: true,
    is_editable: false,
    column_kind: 'CALCULATED',
    formula: 'CONCATENATE([PRODUCT_CODE], " | Bin: ", [BIN], " | Bal: ", [Balance_QTY])',
  }),
  makeCol('wms', 15, 'Remarks', 'LongText', {}),
  makeCol('wms', 16, 'Timestamp', 'Timestamp', { is_editable: false }),

  // GFG (11 columns with Brand)
  makeCol('GFG', 1, 'GFG_UID', 'UUID', { is_key: true, is_required: true, is_editable: false, is_visible: false }),
  makeCol('GFG', 2, 'Product Code', 'Ref', {
    is_required: true,
    ref_table: 'product_master',
    ref_column: 'Product Code',
    ref_label_column: 'des',
  }),
  makeCol('GFG', 3, 'Brand', 'Text', { is_editable: false, default_value: '"HOTPACK"' }),
  makeCol('GFG', 4, 'Description', 'Text', { is_editable: false }),
  makeCol('GFG', 5, 'UNIT', 'Text', { display_label: 'Unit', is_editable: false }),
  makeCol('GFG', 6, 'BALANCE', 'Decimal', {
    display_label: 'Qty',
    is_editable: false,
    column_kind: 'CALCULATED',
    formula: '[QTY_IN] - [QTY_OUT]',
  }),
  makeCol('GFG', 7, 'QTY_IN', 'Decimal', { is_required: true, is_visible: false }),
  makeCol('GFG', 8, 'QTY_OUT', 'Decimal', { is_editable: false, is_visible: false }),
  makeCol('GFG', 9, 'Barcode', 'Text', { is_required: true, is_visible: false }),
  makeCol('GFG', 10, 'STATUS', 'Enum', {
    is_editable: false,
    is_visible: false,
    column_kind: 'CALCULATED',
    enum_options: ['AVAILABLE', 'PARTIAL', 'CLEARED'],
    formula: 'IF([BALANCE] <= 0, "CLEARED", IF([QTY_OUT] > 0, "PARTIAL", "AVAILABLE"))',
  }),
  makeCol('GFG', 11, 'LABEL', 'Text', {
    is_label: true,
    is_editable: false,
    is_visible: false,
    column_kind: 'CALCULATED',
    formula: 'CONCATENATE([Product Code], " • ", [Brand], " • ", [Description], " • ", [BALANCE], " ", [UNIT])',
  }),

  // wip (14 discovered columns)
  makeCol('wip', 1, 'wip_uid', 'UUID', { is_key: true, is_required: true, is_editable: false, is_visible: false }),
  makeCol('wip', 2, 'Source_WMS_UID', 'Ref', { ref_table: 'wms', ref_column: 'wms_uid', is_visible: false }),
  makeCol('wip', 3, 'Batch_No', 'Text', { is_required: true, is_visible: false }),
  makeCol('wip', 4, 'PRODUCT_CODE', 'Ref', {
    display_label: 'Product Code',
    is_required: true,
    ref_table: 'product_master',
    ref_column: 'Product Code',
  }),
  makeCol('wip', 5, 'Brand', 'Text', { is_editable: false }),
  makeCol('wip', 6, 'Description', 'Text', { is_editable: false }),
  makeCol('wip', 7, 'UNIT', 'Text', { display_label: 'Unit', is_editable: false }),
  makeCol('wip', 8, 'Balance_QTY', 'Decimal', {
    display_label: 'Qty',
    is_editable: false,
    column_kind: 'CALCULATED',
    formula: '[QTY_IN] - [Consumed_QTY] - [Returned_QTY]',
  }),
  makeCol('wip', 9, 'WIP_BIN', 'Enum', {
    is_required: true,
    enum_options: ['WIPPB3MR', 'WIPPBCUR', 'WIP_ALU', 'WIP_STRAW', 'WIP_INJ'],
  }),
  makeCol('wip', 10, 'QTY_IN', 'Decimal', { is_required: true, is_visible: false }),
  makeCol('wip', 11, 'Consumed_QTY', 'Decimal', { is_editable: false, is_visible: false }),
  makeCol('wip', 12, 'Returned_QTY', 'Decimal', { is_editable: false, is_visible: false }),
  makeCol('wip', 13, 'STATUS', 'Enum', {
    is_editable: false,
    is_visible: false,
    column_kind: 'CALCULATED',
    formula: 'IF([Balance_QTY] <= 0, "CLEARED", "AVAILABLE")',
  }),
  makeCol('wip', 14, 'LABEL', 'Text', { is_label: true, is_editable: false, is_visible: false }),

  // production_entry (17 columns with Brand)
  makeCol('production_entry', 1, 'ID', 'UUID', { is_key: true, is_required: true, is_editable: false, is_visible: false }),
  makeCol('production_entry', 2, 'Production Date', 'Date', { is_required: true, default_value: 'TODAY()' }),
  makeCol('production_entry', 3, 'SHIFT', 'Enum', {
    is_required: true,
    enum_options: ['DAY 🌞', 'NIGHT 🌜'],
    input_mode: 'Buttons',
  }),
  makeCol('production_entry', 4, 'Status', 'Enum', {
    is_required: true,
    enum_options: ['RUNNING', 'COMPLETED', 'HOLD'],
    input_mode: 'Buttons',
  }),
  makeCol('production_entry', 5, 'Department', 'Enum', {
    is_required: true,
    enum_options: ['PAPER BAG', 'ALUMINIUM & CLING FILM', 'STRAW', 'INJECTION'],
  }),
  makeCol('production_entry', 6, 'Job Number', 'Integer', { is_required: true }),
  makeCol('production_entry', 7, 'Product Code', 'Ref', {
    is_label: true,
    is_required: true,
    ref_table: 'product_master',
    ref_column: 'Product Code',
  }),
  makeCol('production_entry', 8, 'Brand', 'Text', { is_editable: false, default_value: '"HOTPACK"' }),
  makeCol('production_entry', 9, 'Description', 'Text', { is_editable: false }),
  makeCol('production_entry', 10, 'Unit', 'Text', { is_editable: false }),
  makeCol('production_entry', 11, 'Qty', 'Decimal', { is_required: true, valid_if: '[Qty] > 0' }),
  makeCol('production_entry', 12, 'Machine', 'Text', { is_required: true }),
  makeCol('production_entry', 13, 'Operator', 'Text', { is_required: true }),
  makeCol('production_entry', 14, 'RM Code', 'Text', { is_editable: false, column_kind: 'CALCULATED' }),
  makeCol('production_entry', 15, 'Used Qty', 'Decimal', { is_editable: false, column_kind: 'CALCULATED' }),
  makeCol('production_entry', 16, 'Used_RM_Batch', 'Text', { is_editable: false, is_visible: false, column_kind: 'CALCULATED' }),
  makeCol('production_entry', 17, 'Remarks', 'LongText', {}),

  // production_rm_consumption (8 discovered columns)
  makeCol('production_rm_consumption', 1, 'consumption_uid', 'UUID', { is_key: true, is_required: true }),
  makeCol('production_rm_consumption', 2, 'job_entry_uid', 'Ref', {
    is_required: true,
    ref_table: 'production_entry',
    ref_column: 'ID',
  }),
  makeCol('production_rm_consumption', 3, 'Batch_No', 'Text', { is_label: true, is_required: true }),
  makeCol('production_rm_consumption', 4, 'Used_RM_Batch', 'Ref', {
    is_required: true,
    ref_table: 'wip',
    ref_column: 'wip_uid',
  }),
  makeCol('production_rm_consumption', 5, 'RM_Product_Code', 'Text', { is_editable: false }),
  makeCol('production_rm_consumption', 6, 'RM_Available_Qty', 'Decimal', { is_editable: false }),
  makeCol('production_rm_consumption', 7, 'RM_Consumed_Qty', 'Decimal', {
    is_required: true,
    valid_if: 'AND([RM_Consumed_Qty] > 0, [RM_Consumed_Qty] <= [RM_Available_Qty])',
  }),

  // loading_master (9 discovered columns)
  makeCol('loading_master', 1, 'loading_uid', 'UUID', { is_key: true, is_required: true }),
  makeCol('loading_master', 2, 'LOADING_REF', 'Text', { is_required: true }),
  makeCol('loading_master', 3, 'DOC TYPE', 'Enum', {
    is_required: true,
    enum_options: ['INVOICE', 'SALES ORDER', 'DELIVERY NOTE', 'BY CALL', 'BY MAIL', 'BY WhatsApp'],
  }),
  makeCol('loading_master', 4, 'DOC NO', 'Text', { is_label: true, is_required: true }),
  makeCol('loading_master', 5, 'VEHICLE NO', 'Enum', {
    is_required: true,
    enum_options: ['60368 DD DXB', '97386 C DXB', 'OUTSIDE'],
  }),
  makeCol('loading_master', 6, 'DRIVER NAME', 'Enum', {
    enum_options: ['TARIQ', 'SAKEER', 'JABEESH'],
  }),
  makeCol('loading_master', 7, 'HELPER', 'Enum', {
    enum_options: ['LITUPAN', 'PHATIK', 'SIMON', 'RAJABANSI'],
  }),
  makeCol('loading_master', 8, 'USER', 'Enum', {
    enum_options: ['ASKAR', 'SIRAJ', 'SIVA', 'DHANESH', 'IRFAN'],
  }),
  makeCol('loading_master', 9, 'TIMESTAMP', 'Timestamp', { is_editable: false }),

  // GFG_DISPATCH (10 columns with Product Code, Brand, Description, Unit, QTY)
  makeCol('GFG_DISPATCH', 1, 'dispatch_uid', 'UUID', { is_key: true, is_required: true, is_visible: false }),
  makeCol('GFG_DISPATCH', 2, 'loading_ref', 'Ref', {
    is_required: true,
    ref_table: 'loading_master',
    ref_column: 'loading_uid',
    ref_label_column: 'DOC NO',
  }),
  makeCol('GFG_DISPATCH', 3, 'GFG_UID', 'Ref', {
    is_required: true,
    ref_table: 'GFG',
    ref_column: 'GFG_UID',
    ref_label_column: 'LABEL',
    is_visible: false,
  }),
  makeCol('GFG_DISPATCH', 4, 'Product Code', 'Text', { is_editable: false, formula: '[GFG_UID].[Product Code]' }),
  makeCol('GFG_DISPATCH', 5, 'Brand', 'Text', { is_editable: false, formula: '[GFG_UID].[Brand]' }),
  makeCol('GFG_DISPATCH', 6, 'Description', 'Text', { is_editable: false, formula: '[GFG_UID].[Description]' }),
  makeCol('GFG_DISPATCH', 7, 'Unit', 'Text', { is_editable: false, formula: '[GFG_UID].[UNIT]' }),
  makeCol('GFG_DISPATCH', 8, 'QTY', 'Decimal', { display_label: 'Qty', is_required: true, valid_if: '[QTY] > 0' }),
  makeCol('GFG_DISPATCH', 9, 'DISPATCH_LABEL', 'Text', { is_label: true, is_editable: false, is_visible: false }),
  makeCol('GFG_DISPATCH', 10, 'TIMESTAMP', 'Timestamp', { is_editable: false, is_visible: false }),

  // product_master (10 discovered columns in live Supabase)
  makeCol('product_master', 1, 'Product_ID', 'UUID', { is_key: true, is_required: true, is_visible: false }),
  makeCol('product_master', 2, 'Product Code', 'Text', { is_label: true, is_required: true }),
  makeCol('product_master', 3, 'suppl', 'Text', { display_label: 'Brand' }),
  makeCol('product_master', 4, 'des', 'Text', { display_label: 'Description', is_required: true }),
  makeCol('product_master', 5, 'unit', 'Enum', {
    display_label: 'Unit',
    enum_options: ['CTN', 'KGS', 'ROLL', 'PCS'],
  }),
  makeCol('product_master', 6, 'BARCODE NUMBER', 'Text', { is_visible: false }),
  makeCol('product_master', 7, 'dept', 'Enum', {
    display_label: 'Department',
    enum_options: ['PAPER BAG', 'ALUMINIUM & CLING FILM', 'STRAW', 'INJECTION'],
  }),
  makeCol('product_master', 8, 'cat', 'Text', { display_label: 'Category', is_visible: false }),

  // BIN_TRANSFER (Exact 14 columns from user's AppSheet screenshot)
  makeCol('BIN_TRANSFER', 1, '_RowNumber', 'Integer', {
    is_key: false,
    is_label: false,
    is_visible: false,
    is_editable: false,
    is_required: false,
  }),
  makeCol('BIN_TRANSFER', 2, 'transfer_uid', 'Text', {
    is_key: true,
    is_label: true,
    is_visible: true,
    is_editable: true,
    is_required: true,
    default_value: 'UNIQUEID()',
  }),
  makeCol('BIN_TRANSFER', 3, 'stock_uid', 'Ref', {
    ref_table: 'GFG',
    ref_column: 'GFG_UID',
    ref_label_column: 'LABEL',
    is_visible: true,
    show_if: '[Transfer_Type] = "GFG_TO_BIN"',
    is_editable: true,
    is_required: false,
    required_if: '[Transfer_Type] = "GFG_TO_BIN"',
    valid_if: 'SELECT(GFG[GFG_UID], [BALANCE] > 0)',
  }),
  makeCol('BIN_TRANSFER', 4, 'Transfer_Type', 'Enum', {
    enum_options: ['GFG_TO_BIN', 'BIN_TO_BIN'],
    is_visible: true,
    is_editable: true,
    is_required: true,
    default_value: '"GFG_TO_BIN"',
  }),
  makeCol('BIN_TRANSFER', 5, 'From_Location', 'Ref', {
    ref_table: 'RACK_MASTER',
    ref_column: 'BIN',
    ref_label_column: 'BIN',
    is_visible: true,
    show_if: 'IN([Transfer_Type], "GFG_TO_BIN", "BIN_TO_BIN")',
    is_editable: true,
    required_if: 'IN([Transfer_Type], "GFG_TO_BIN", "BIN_TO_BIN")',
  }),
  makeCol('BIN_TRANSFER', 6, 'To_Location', 'Ref', {
    ref_table: 'RACK_MASTER',
    ref_column: 'BIN',
    ref_label_column: 'BIN',
    is_visible: true,
    show_if: 'IN([Transfer_Type], "GFG_TO_BIN", "BIN_TO_BIN")',
    is_editable: true,
    required_if: 'IN([Transfer_Type], "GFG_TO_BIN", "BIN_TO_BIN")',
  }),
  makeCol('BIN_TRANSFER', 7, 'Transfer_QTY', 'Decimal', {
    display_label: 'Qty',
    is_visible: true,
    show_if: 'OR(ISNOTBLANK([stock_uid]), ISNOTBLANK([bin_stock_uid]))',
    is_editable: true,
    is_required: false,
    default_value:
      'IFS([Transfer_Type] = "GFG_TO_BIN", [stock_uid].[BALANCE], [Transfer_Type] = "BIN_TO_BIN", [bin_stock_uid].[Balance_QTY])',
    valid_if: '[Transfer_QTY] > 0',
  }),
  makeCol('BIN_TRANSFER', 8, 'TIMESTAMP', 'Timestamp', {
    is_visible: true,
    is_editable: false,
    is_required: false,
    default_value: 'NOW()',
  }),
  makeCol('BIN_TRANSFER', 9, 'Userstamp', 'Enum', {
    enum_options: ['SIRAJ', 'SAKEER', 'PHATIK', 'ASKAR', 'ADMIN'],
    is_visible: true,
    is_editable: true,
    is_required: false,
  }),
  makeCol('BIN_TRANSFER', 10, 'Description', 'Text', {
    formula:
      'IFS([Transfer_Type] = "GFG_TO_BIN", [stock_uid].[Description], [Transfer_Type] = "BIN_TO_BIN", [bin_stock_uid].[Description])',
    show_if: 'OR(ISNOTBLANK([stock_uid]), ISNOTBLANK([bin_stock_uid]))',
    is_visible: true,
    is_editable: true,
  }),
  makeCol('BIN_TRANSFER', 11, 'Unit', 'Text', {
    formula:
      'IFS([Transfer_Type] = "GFG_TO_BIN", [stock_uid].[UNIT], [Transfer_Type] = "BIN_TO_BIN", [bin_stock_uid].[UNIT])',
    show_if: 'OR(ISNOTBLANK([stock_uid]), ISNOTBLANK([bin_stock_uid]))',
    is_visible: true,
    is_editable: true,
  }),
  makeCol('BIN_TRANSFER', 12, 'Brand', 'Text', {
    formula:
      'IFS([Transfer_Type] = "GFG_TO_BIN", "HOTPACK", [Transfer_Type] = "BIN_TO_BIN", [bin_stock_uid].[Brand])',
    show_if: 'OR(ISNOTBLANK([stock_uid]), ISNOTBLANK([bin_stock_uid]))',
    is_visible: true,
    is_editable: true,
    default_value: '[stock_uid].[Brand]',
  }),
  makeCol('BIN_TRANSFER', 13, 'bin_stock_uid', 'Ref', {
    ref_table: 'wms',
    ref_column: 'wms_uid',
    ref_label_column: 'LABEL',
    show_if: 'AND([Transfer_Type] = "BIN_TO_BIN", ISNOTBLANK([From_Location]))',
    is_visible: true,
    is_editable: true,
    required_if: 'IN([Transfer_Type], "BIN_TO_BIN")',
    default_value:
      'IFS(COUNT(SELECT(wms[wms_uid], TRUE)) = 1, ANY(SELECT(wms[wms_uid], TRUE)))',
  }),
  makeCol('BIN_TRANSFER', 14, 'Product Code', 'Text', {
    formula:
      'IFS([Transfer_Type] = "GFG_TO_BIN", [stock_uid].[Product Code], [Transfer_Type] = "BIN_TO_BIN", [bin_stock_uid].[PRODUCT_CODE])',
    is_visible: true,
    is_editable: false,
    is_required: true,
  }),

  // JOB_RECEIPT
  makeCol('JOB_RECEIPT', 1, 'ID', 'Text', { is_key: true, is_required: true, default_value: 'UNIQUEID()', is_visible: false }),
  makeCol('JOB_RECEIPT', 2, 'Timestamp', 'Timestamp', { is_editable: false, default_value: 'NOW()', is_visible: false }),
  makeCol('JOB_RECEIPT', 3, 'Barcode No', 'Text', { is_label: true, is_required: true, is_visible: false }),
  makeCol('JOB_RECEIPT', 4, 'Product Code', 'Ref', { ref_table: 'product_master', ref_column: 'Product Code', is_required: true }),
  makeCol('JOB_RECEIPT', 5, 'Brand', 'Text', { formula: '[Product Code].[suppl]', is_editable: false, default_value: '"HOTPACK"' }),
  makeCol('JOB_RECEIPT', 6, 'Description', 'Text', { formula: '[Product Code].[des]', is_editable: false }),
  makeCol('JOB_RECEIPT', 7, 'Unit', 'Text', { formula: '[Product Code].[unit]', is_editable: false }),
  makeCol('JOB_RECEIPT', 8, 'Qty', 'Decimal', { is_required: true, valid_if: '[Qty] > 0' }),
  makeCol('JOB_RECEIPT', 9, 'Received By', 'Text', { default_value: 'USEREMAIL()', is_visible: false }),

  // QC_DATA
  makeCol('QC_DATA', 1, 'UID', 'Text', { is_key: true, is_required: true, default_value: 'UNIQUEID()', is_visible: false }),
  makeCol('QC_DATA', 2, 'DATE', 'Date', { is_required: true, default_value: 'TODAY()' }),
  makeCol('QC_DATA', 3, 'DEPARTMENT', 'Text', { is_required: true }),
  makeCol('QC_DATA', 4, 'PAPER SUPPLIER', 'Text', { display_label: 'Brand', is_required: true }),
  makeCol('QC_DATA', 5, 'PRODUCT CODE', 'Ref', { display_label: 'Product Code', ref_table: 'product_master', ref_column: 'Product Code', is_label: true, is_required: true }),
  makeCol('QC_DATA', 6, 'PRODUCT DESCRIPTION', 'Text', { display_label: 'Description', formula: '[PRODUCT CODE].[des]', is_editable: false }),
  makeCol('QC_DATA', 7, 'BATCH NO', 'Text', { is_required: true, is_visible: false }),
  makeCol('QC_DATA', 8, 'PACKING', 'Decimal', { display_label: 'Qty' }),
  makeCol('QC_DATA', 9, 'VERIFIED BY', 'Text', { default_value: 'USEREMAIL()' }),

  // RACK_MASTER
  makeCol('RACK_MASTER', 1, 'BIN', 'Text', { is_key: true, is_label: true, is_required: true }),
  makeCol('RACK_MASTER', 2, 'Zone', 'Enum', { enum_options: ['ZONE-G1', 'ZONE-G2', 'STAGING', 'WIP'] }),
  makeCol('RACK_MASTER', 3, 'Description', 'Text', {}),

  // Dept_Picker
  makeCol('Dept_Picker', 1, 'Dept_Code', 'Text', { is_key: true, is_required: true }),
  makeCol('Dept_Picker', 2, 'Dept_Name', 'Text', { is_label: true, is_required: true }),
  makeCol('Dept_Picker', 3, 'WIP_Bin', 'Text', { is_required: true }),

  // MACHINE_MASTER
  makeCol('MACHINE_MASTER', 1, 'Machine_Code', 'Text', { is_key: true, is_required: true }),
  makeCol('MACHINE_MASTER', 2, 'Machine_Name', 'Text', { is_label: true, is_required: true }),
  makeCol('MACHINE_MASTER', 3, 'Department', 'Ref', { ref_table: 'Dept_Picker', ref_column: 'Dept_Code' }),

  // Employee_Master
  makeCol('Employee_Master', 1, 'Emp_ID', 'Text', { is_key: true, is_required: true }),
  makeCol('Employee_Master', 2, 'Employee_Name', 'Text', { is_label: true, is_required: true }),
  makeCol('Employee_Master', 3, 'Department', 'Text', {}),
  makeCol('Employee_Master', 4, 'Role', 'Enum', { enum_options: ['OPERATOR', 'SUPERVISOR', 'QC', 'LOADER'] }),

  // Chat_Messages
  makeCol('Chat_Messages', 1, 'chat_uid', 'Text', { is_key: true, default_value: 'UNIQUEID()' }),
  makeCol('Chat_Messages', 2, 'Job_No', 'Text', { is_required: true }),
  makeCol('Chat_Messages', 3, 'Sender', 'Text', { default_value: 'USEREMAIL()' }),
  makeCol('Chat_Messages', 4, 'Message', 'LongText', { is_label: true, is_required: true }),
  makeCol('Chat_Messages', 5, 'Timestamp', 'Timestamp', { default_value: 'NOW()', is_editable: false }),

  // JOBFALREPORT
  makeCol('JOBFALREPORT', 1, 'JOB NO', 'Text', { is_key: true, is_required: true }),
  makeCol('JOBFALREPORT', 2, 'PRODUCT CODE', 'Ref', { ref_table: 'product_master', ref_column: 'Product Code' }),
  makeCol('JOBFALREPORT', 3, 'PRODUCT NAME', 'Text', { is_label: true }),
  makeCol('JOBFALREPORT', 4, 'ORDER QTY', 'Decimal', {}),

  // Mismatch_Report
  makeCol('Mismatch_Report', 1, 'ID', 'Ref', { ref_table: 'production_entry', ref_column: 'ID', is_key: true }),
  makeCol('Mismatch_Report', 2, 'Job Number', 'Text', { is_label: true }),
  makeCol('Mismatch_Report', 3, 'Product Code', 'Text', {}),
  makeCol('Mismatch_Report', 4, 'Brand', 'Text', {}),
  makeCol('Mismatch_Report', 5, 'Description', 'Text', {}),
  makeCol('Mismatch_Report', 6, 'Unit', 'Text', {}),
  makeCol('Mismatch_Report', 7, 'Qty', 'Decimal', {}),
];

export const INITIAL_RELATIONSHIP_CONFIGS: AppRelationshipConfigRecord[] = [
  {
    relationship_id: 'REL-MAT-WMS',
    name: 'Material Issue → WMS Bin Stock',
    source_table: 'material_issue',
    source_column: 'wms_stock_uid',
    target_table: 'wms',
    target_key_column: 'wms_uid',
    target_label_column: 'LABEL',
    relationship_type: 'DEPENDENT_DROPDOWN',
    filter_expression: 'AND([BIN] = [From_WMS_Bin], [Balance_QTY] > 0)',
    enforce_foreign_key: true,
  },
  {
    relationship_id: 'REL-MAT-WIP',
    name: 'Material Return / Transfer → WIP Floor Stock',
    source_table: 'material_issue',
    source_column: 'wip_stock_uid',
    target_table: 'wip',
    target_key_column: 'wip_uid',
    target_label_column: 'LABEL',
    relationship_type: 'DEPENDENT_DROPDOWN',
    filter_expression: 'AND([WIP_BIN] = [From_WIP_Bin], [Balance_QTY] > 0)',
    enforce_foreign_key: true,
  },
  {
    relationship_id: 'REL-PROD-RM-PARENT',
    name: 'Production Entry → Child RM Roll Consumptions',
    source_table: 'production_rm_consumption',
    source_column: 'job_entry_uid',
    target_table: 'production_entry',
    target_key_column: 'ID',
    target_label_column: 'Product Code',
    relationship_type: 'PARENT_CHILD_INLINE',
    enforce_foreign_key: true,
  },
  {
    relationship_id: 'REL-DISP-LOAD',
    name: 'Loading Master → Child GFG Dispatch Lines',
    source_table: 'GFG_DISPATCH',
    source_column: 'loading_ref',
    target_table: 'loading_master',
    target_key_column: 'loading_uid',
    target_label_column: 'DOC NO',
    relationship_type: 'PARENT_CHILD_INLINE',
    enforce_foreign_key: true,
  },
  {
    relationship_id: 'REL-WMS-PROD',
    name: 'WMS Stock → Product Master Catalog',
    source_table: 'wms',
    source_column: 'PRODUCT_CODE',
    target_table: 'product_master',
    target_key_column: 'Product Code',
    target_label_column: 'des',
    relationship_type: 'MANY_TO_ONE_REF',
    enforce_foreign_key: true,
  },
];

export const INITIAL_FORMULA_CONFIGS: AppFormulaConfigRecord[] = [
  {
    formula_id: 'FRM-WMS-BAL',
    table_name: 'wms',
    column_name: 'Balance_QTY',
    expression: 'ROUND([QTY_IN_STOCK] - [Dispatch_QTY], 2)',
    run_on: 'ON_RECORD_SAVE',
    is_read_only: true,
    description: 'Computes remaining bin stock balance from QTY_IN_STOCK minus Dispatch_QTY.',
  },
  {
    formula_id: 'FRM-WMS-LABEL',
    table_name: 'wms',
    column_name: 'LABEL',
    expression: 'CONCATENATE([PRODUCT_CODE], " • ", [Brand], " • ", [Description], " • ", [Balance_QTY], " ", [UNIT])',
    run_on: 'ON_RECORD_SAVE',
    is_read_only: true,
    description: 'Generates reference display label for dropdown selectors.',
  },
  {
    formula_id: 'FRM-GFG-BAL',
    table_name: 'GFG',
    column_name: 'BALANCE',
    expression: '[QTY_IN] - [QTY_OUT]',
    run_on: 'ON_RECORD_SAVE',
    is_read_only: true,
    description: 'Computes staging stock balance.',
  },
  {
    formula_id: 'FRM-GFG-STATUS',
    table_name: 'GFG',
    column_name: 'STATUS',
    expression: 'IF([BALANCE] <= 0, "CLEARED", IF([QTY_OUT] > 0, "PARTIAL", "AVAILABLE"))',
    run_on: 'ON_RECORD_SAVE',
    is_read_only: true,
    description: 'Auto-assigns AVAILABLE, PARTIAL, or CLEARED staging status.',
  },
  {
    formula_id: 'FRM-WIP-BAL',
    table_name: 'wip',
    column_name: 'Balance_QTY',
    expression: '[QTY_IN] - [Consumed_QTY] - [Returned_QTY]',
    run_on: 'ON_RELATED_CHANGE',
    is_read_only: true,
    description: 'Computes remaining shop-floor roll balance after production consumption and returns.',
  },
];

export const INITIAL_VIEW_CONFIGS: AppViewConfigRecord[] = [
  {
    view_id: 'VIEW-FIND-PRODUCT',
    view_name: 'Find Product',
    table_name: 'wms',
    module_id: 'WMS',
    view_type: 'Table',
    target_dashboard_id: 'find_product',
    visible_columns: ['BIN', 'Batch_No', 'PRODUCT_CODE', 'Brand', 'Description', 'Balance_QTY', 'UNIT'],
    sort_column: 'Timestamp',
    sort_direction: 'DESC',
    filter_expression: '[Balance_QTY] > 0',
    page_size: 25,
    enable_search: true,
    row_actions: [],
  },
  {
    view_id: 'VIEW-FG-DISPATCH',
    view_name: 'FG Dispatch',
    table_name: 'GFG_DISPATCH',
    module_id: 'WMS',
    view_type: 'Form',
    target_dashboard_id: 'fg_dispatch',
    visible_columns: ['loading_ref', 'Product Code', 'Brand', 'Description', 'QTY', 'Unit'],
    sort_direction: 'DESC',
    page_size: 25,
    enable_search: true,
    row_actions: [],
  },
  {
    view_id: 'VIEW-FG-RECEIPT',
    view_name: 'FG Receipt',
    table_name: 'JOB_RECEIPT',
    module_id: 'WMS',
    view_type: 'Form',
    target_dashboard_id: 'fg_receipt',
    visible_columns: ['Pallet No#', 'Job Number', 'Product Code', 'Brand', 'Qty', 'Unit', 'USER'],
    sort_direction: 'DESC',
    page_size: 25,
    enable_search: true,
    row_actions: [],
  },
  {
    view_id: 'VIEW-BIN-TRANSFER',
    view_name: 'Bin Transfer',
    table_name: 'BIN_TRANSFER',
    module_id: 'WMS',
    view_type: 'Form',
    target_dashboard_id: 'bin_transfer',
    visible_columns: ['Transfer_Type', 'Product Code', 'Brand', 'To_Bin', 'Transfer_QTY', 'Unit', 'Userstamp'],
    sort_direction: 'DESC',
    page_size: 25,
    enable_search: true,
    row_actions: [],
  },
  {
    view_id: 'VIEW-MAT-FORM',
    view_name: 'Material Issue & Return',
    table_name: 'material_issue',
    module_id: 'INVENTORY',
    view_type: 'Form',
    target_dashboard_id: 'material_issue',
    visible_columns: ['Transaction_Type', 'Batch No', 'Product Code', 'Brand', 'QTY', 'Unit', 'To_WIP_Bin'],
    sort_direction: 'DESC',
    page_size: 25,
    enable_search: false,
    row_actions: [],
  },
  {
    view_id: 'VIEW-WIP-TRANSFER',
    view_name: 'WIP-to-WIP Transfer',
    table_name: 'wip',
    module_id: 'INVENTORY',
    view_type: 'Form',
    target_dashboard_id: 'wip_transfer',
    visible_columns: ['WIP_BIN', 'Batch_No', 'PRODUCT_CODE', 'Brand', 'QTY_IN', 'Consumed_QTY', 'Balance_QTY', 'UNIT'],
    sort_direction: 'DESC',
    page_size: 25,
    enable_search: true,
    row_actions: [],
  },
  {
    view_id: 'VIEW-STOCK-RECEIPT',
    view_name: 'Stock Receipt',
    table_name: 'wms',
    module_id: 'INVENTORY',
    view_type: 'Form',
    target_dashboard_id: 'stock_receipt',
    visible_columns: ['BIN', 'Batch_No', 'PRODUCT_CODE', 'Brand', 'Description', 'Balance_QTY', 'UNIT'],
    sort_direction: 'DESC',
    page_size: 25,
    enable_search: true,
    row_actions: [],
  },
  {
    view_id: 'VIEW-PRODUCTION-ENTRY',
    view_name: 'Production Entry',
    table_name: 'production_entry',
    module_id: 'PRODUCTION',
    view_type: 'Form',
    target_dashboard_id: 'production_entry',
    visible_columns: ['Job Number', 'Department', 'Machine', 'SHIFT', 'Product Code', 'Brand', 'Qty', 'Unit', 'Used Qty'],
    sort_direction: 'DESC',
    page_size: 25,
    enable_search: true,
    row_actions: [],
  },
  {
    view_id: 'VIEW-PRODUCTION-SUMMARY',
    view_name: 'Production Summary',
    table_name: 'production_entry',
    module_id: 'PRODUCTION',
    view_type: 'Table',
    target_dashboard_id: 'production_summary',
    visible_columns: ['Job Number', 'Department', 'Machine', 'SHIFT', 'Product Code', 'Brand', 'Qty', 'Unit', 'Used Qty'],
    sort_direction: 'DESC',
    page_size: 30,
    enable_search: true,
    row_actions: [],
  },
  {
    view_id: 'VIEW-MISMATCH-REPORT',
    view_name: 'Mismatch Report',
    table_name: 'Mismatch_Report',
    module_id: 'PRODUCTION',
    view_type: 'Table',
    target_dashboard_id: 'mismatch_report',
    visible_columns: ['Job Number', 'Department', 'Machine', 'Product Code', 'Brand', 'Qty', 'Used Qty', 'Unit'],
    sort_direction: 'DESC',
    page_size: 25,
    enable_search: true,
    row_actions: [],
  },
  {
    view_id: 'VIEW-QC-SPEC',
    view_name: 'QC Spec Entry',
    table_name: 'QC_DATA',
    module_id: 'QC',
    view_type: 'Form',
    target_dashboard_id: 'qc_spec',
    visible_columns: ['JOB ID', 'DEPARTMENT', 'PRODUCT CODE', 'PAPER SUPPLIER', 'PRODUCT DESCRIPTION', 'PACKING'],
    sort_direction: 'DESC',
    page_size: 25,
    enable_search: true,
    row_actions: [],
  },
];

export const INITIAL_FORM_CONFIGS: AppFormConfigRecord[] = [
  {
    form_id: 'FORM-MAT-ISSUE',
    table_name: 'material_issue',
    form_title: 'Material Issue & Return',
    layout_mode: 'SECTIONS',
    sections: [
      {
        section_id: 'SEC-SCAN',
        title: 'Mode & Barcode Scan',
        columns: [
          { column_name: 'Transaction_Type', width: '1/2' },
          { column_name: 'Batch No', width: '1/2' },
        ],
      },
      {
        section_id: 'SEC-ROUTING',
        title: 'Source & Destination Routing',
        columns: [
          { column_name: 'From_WMS_Bin', width: '1/3' },
          { column_name: 'wms_stock_uid', width: '1/3' },
          { column_name: 'To_WIP_Bin', width: '1/3' },
        ],
      },
      {
        section_id: 'SEC-QTY',
        title: 'Item Metadata & Quantity',
        columns: [
          { column_name: 'Product Code', width: '1/3' },
          { column_name: 'Description', width: '1/3' },
          { column_name: 'QTY', width: '1/3' },
          { column_name: 'Userstamp', width: '1/2' },
          { column_name: 'Remarks', width: '1/2' },
        ],
      },
    ],
  },
  {
    form_id: 'FORM-WMS-RECEIPT',
    table_name: 'wms',
    form_title: 'Warehouse Stock Receipt',
    layout_mode: 'SECTIONS',
    sections: [
      {
        section_id: 'SEC-WMS-1',
        title: 'Receipt Source & Item',
        columns: [
          { column_name: 'Receipt_Type', width: '1/3' },
          { column_name: 'PO_No', width: '1/3' },
          { column_name: 'PRODUCT_CODE', width: '1/3' },
        ],
      },
      {
        section_id: 'SEC-WMS-2',
        title: 'Batch, Bin & Quantity',
        columns: [
          { column_name: 'Batch_No', width: '1/3' },
          { column_name: 'BIN', width: '1/3' },
          { column_name: 'QTY_IN_STOCK', width: '1/3' },
          { column_name: 'Remarks', width: 'full' },
        ],
      },
    ],
  },
];

export const INITIAL_ACTION_CONFIGS: AppActionConfigRecord[] = [
  {
    action_id: 'ACT-OPEN-DETAIL',
    name: 'Open Record Detail',
    table_name: 'wms',
    action_type: 'OPEN_RECORD',
    allowed_roles: ['Platform Owner', 'Platform Admin', 'Administrator', 'Standard User'],
  },
  {
    action_id: 'ACT-ISSUE-TO-WIP',
    name: 'Issue Batch to WIP',
    table_name: 'wms',
    action_type: 'NAVIGATE_VIEW',
    target_view_id: 'VIEW-MAT-FORM',
    condition_expression: '[Balance_QTY] > 0',
    allowed_roles: ['Platform Owner', 'Platform Admin', 'Administrator', 'Standard User'],
  },
  {
    action_id: 'ACT-MARK-COMPLETED',
    name: 'Mark Job Completed',
    table_name: 'production_entry',
    action_type: 'CHANGE_STATUS',
    status_field: 'Status',
    status_value: 'COMPLETED',
    condition_expression: '[Status] = "RUNNING"',
    allowed_roles: ['Platform Owner', 'Platform Admin', 'Administrator'],
  },
];

export const INITIAL_WORKFLOW_CONFIGS: AppWorkflowConfigRecord[] = [
  {
    workflow_id: 'WF-WMS-BALANCE',
    name: 'Recalculate WMS Bin Balance on Stock Receipt / Issue',
    table_name: 'wms',
    trigger_event: 'ON_CREATE',
    condition_expression: '[QTY_IN_STOCK] > 0',
    server_action: 'trg_calc_wms_balance',
    is_enabled: true,
    is_implemented_on_server: true,
  },
  {
    workflow_id: 'WF-MAT-ISSUE-SYNC',
    name: 'Sync Material Issue / Return with WMS & WIP Ledgers',
    table_name: 'material_issue',
    trigger_event: 'ON_CREATE',
    condition_expression: '[QTY] > 0',
    server_action: 'trg_process_material_issue',
    is_enabled: true,
    is_implemented_on_server: true,
  },
  {
    workflow_id: 'WF-PROD-RM-SYNC',
    name: 'Deduct Consumed Roll Quantities from WIP Ledger',
    table_name: 'production_rm_consumption',
    trigger_event: 'ON_CREATE',
    condition_expression: '[RM_Consumed_Qty] > 0',
    server_action: 'trg_sync_wip_consumption',
    is_enabled: true,
    is_implemented_on_server: true,
  },
];

export const INITIAL_SCHEMA_MIGRATIONS: AppSchemaMigrationRecord[] = [
  {
    migration_id: 'MIG-001-METADATA',
    title: 'Create App Builder Metadata Tables & Missing Operational Tables',
    change_type: 'CREATE_METADATA_TABLES',
    target_table: 'app_table_configs',
    sql_up: `-- Non-destructive migration: creates App Builder metadata tables and missing operational tables if not present
CREATE TABLE IF NOT EXISTS public.app_modules (
  module_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  display_order INTEGER DEFAULT 1,
  visible_roles JSONB DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.app_table_configs (
  table_id TEXT PRIMARY KEY,
  table_name TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  module_id TEXT NOT NULL,
  primary_key TEXT NOT NULL,
  label_column TEXT NOT NULL,
  is_discovered_in_supabase BOOLEAN DEFAULT TRUE,
  allow_add BOOLEAN DEFAULT TRUE,
  allow_edit BOOLEAN DEFAULT TRUE,
  allow_delete BOOLEAN DEFAULT FALSE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.app_column_configs (
  column_id TEXT PRIMARY KEY,
  table_name TEXT NOT NULL,
  column_name TEXT NOT NULL,
  display_label TEXT NOT NULL,
  data_type TEXT NOT NULL,
  column_kind TEXT DEFAULT 'PHYSICAL',
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  display_order INTEGER DEFAULT 1,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.app_relationship_configs (
  relationship_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source_table TEXT NOT NULL,
  source_column TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_key_column TEXT NOT NULL,
  target_label_column TEXT NOT NULL,
  relationship_type TEXT NOT NULL,
  filter_expression TEXT,
  enforce_foreign_key BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.app_formula_configs (
  formula_id TEXT PRIMARY KEY,
  table_name TEXT NOT NULL,
  column_name TEXT NOT NULL,
  expression TEXT NOT NULL,
  run_on TEXT DEFAULT 'ON_RECORD_SAVE',
  is_read_only BOOLEAN DEFAULT TRUE,
  description TEXT
);

CREATE TABLE IF NOT EXISTS public.app_view_configs (
  view_id TEXT PRIMARY KEY,
  view_name TEXT NOT NULL,
  table_name TEXT NOT NULL,
  module_id TEXT NOT NULL,
  view_type TEXT NOT NULL,
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS public.app_form_configs (
  form_id TEXT PRIMARY KEY,
  table_name TEXT NOT NULL,
  form_title TEXT NOT NULL,
  layout_mode TEXT DEFAULT 'SECTIONS',
  sections_json JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS public.app_action_configs (
  action_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  table_name TEXT NOT NULL,
  action_type TEXT NOT NULL,
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS public.app_workflow_configs (
  workflow_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  table_name TEXT NOT NULL,
  trigger_event TEXT NOT NULL,
  condition_expression TEXT,
  server_action TEXT NOT NULL,
  is_enabled BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.app_role_permissions (
  role_id TEXT PRIMARY KEY,
  role_name TEXT UNIQUE NOT NULL,
  permissions_json JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS public.app_schema_migrations (
  migration_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  change_type TEXT NOT NULL,
  target_table TEXT NOT NULL,
  sql_up TEXT NOT NULL,
  sql_rollback TEXT NOT NULL,
  status TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  applied_at TIMESTAMPTZ,
  result_message TEXT
);

CREATE TABLE IF NOT EXISTS public."BIN_TRANSFER" (
  transfer_uid TEXT PRIMARY KEY,
  "TIMESTAMP" TIMESTAMPTZ DEFAULT NOW(),
  "Transfer_Type" TEXT NOT NULL,
  stock_uid TEXT,
  bin_stock_uid TEXT,
  "From_Location" TEXT,
  "To_Location" TEXT,
  "From_Bin" TEXT,
  "To_Bin" TEXT,
  "Product Code" TEXT NOT NULL,
  "Description" TEXT,
  "Unit" TEXT,
  "Brand" TEXT,
  "Transfer_QTY" NUMERIC NOT NULL,
  "Userstamp" TEXT
);`,
    sql_rollback: `-- Non-destructive rollback (metadata tables only)
DROP TABLE IF EXISTS public.app_schema_migrations;
DROP TABLE IF EXISTS public.app_role_permissions;
DROP TABLE IF EXISTS public.app_workflow_configs;
DROP TABLE IF EXISTS public.app_action_configs;
DROP TABLE IF EXISTS public.app_form_configs;
DROP TABLE IF EXISTS public.app_view_configs;
DROP TABLE IF EXISTS public.app_formula_configs;
DROP TABLE IF EXISTS public.app_relationship_configs;
DROP TABLE IF EXISTS public.app_column_configs;
DROP TABLE IF EXISTS public.app_table_configs;
DROP TABLE IF EXISTS public.app_modules;`,
    status: 'PREVIEW',
    created_by: 'gamingcopzz@gmail.com',
    created_at: '2026-10-25T08:00:00Z',
  },
];

const PLATFORM_METADATA_STORAGE_KEY = 'jtrone5_platform_metadata_v11';

export function savePlatformMetadata(bundle: PlatformMetadataBundle): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PLATFORM_METADATA_STORAGE_KEY, JSON.stringify(bundle));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function getInitialPlatformMetadata(): PlatformMetadataBundle {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(PLATFORM_METADATA_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.app_table_configs) && (parsed.version ?? 0) >= 20) {
          return parsed;
        }
      }
    }
  } catch {
    // Fallback to initial defaults
  }
  return {
    version: 20,
    updated_at: new Date().toISOString(),
    app_modules: INITIAL_MODULES,
    app_table_configs: INITIAL_TABLE_CONFIGS,
    app_column_configs: INITIAL_COLUMN_CONFIGS,
    app_relationship_configs: INITIAL_RELATIONSHIP_CONFIGS,
    app_formula_configs: INITIAL_FORMULA_CONFIGS,
    app_view_configs: INITIAL_VIEW_CONFIGS,
    app_form_configs: INITIAL_FORM_CONFIGS,
    app_action_configs: INITIAL_ACTION_CONFIGS,
    app_workflow_configs: INITIAL_WORKFLOW_CONFIGS,
    app_role_permissions: INITIAL_ROLE_PERMISSIONS,
    app_schema_migrations: INITIAL_SCHEMA_MIGRATIONS,
  };
}

