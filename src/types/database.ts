export interface ProductMasterRow {
  row_id: number;
  Product_ID: string;
  'Product Code': string;
  PRODUCT_CODE?: string;
  'BARCODE NUMBER': string;
  'PRODUCT BARCODE': string;
  Barcode?: string;
  des: string;
  Description: string;
  unit: string;
  UNIT: string;
  df_unit?: string;
  deffr?: number;
  u_id?: number | string;
  product_group?: string;
  SEARCH_LABEL?: string;
  suppl: string;
  Brand: string;
  dept: string;
  cat: string;
  sub_cat?: string;
  SourceBU?: string;
}

export interface RackMasterRow {
  row_id: number;
  'RACK ID': string;
  RACK_ID: string;
  BIN: string;
  Area: string;
}

export interface DeptPickerRow {
  ID: number;
  'Choose Dept': string;
  WIP_BIN: string;
  Description: string;
}

export interface MachineMasterRow {
  'Machine ID': string;
  'Machine Description': string;
  'Category/ Division': string;
}

export interface EmployeeMasterRow {
  'Employee ID': string;
  'EMPLOYEE NAME': string;
  Section: string;
}

export interface JobFalReportRow {
  doc_no: number;
  part_no: string;
  des: string;
  unit: string;
  suppl: string;
  qty: number;
  out_qty: number;
  plan_qty: number;
  status: string;
  doc_date: string;
}

export type GfgStatus = 'AVAILABLE' | 'PARTIAL' | 'CLEARED';

export interface GfgRow {
  GFG_UID: string;
  SOURCE_TYPE?: string;
  PARENT_UID?: string;
  'Job Number'?: number;
  'Product Code': string;
  Brand?: string;
  Barcode: string;
  Description: string;
  UNIT: string;
  QTY_IN: number;
  QTY_OUT: number;
  BALANCE: number;
  STATUS: GfgStatus;
  LABEL: string;
}

export type WmsReceiptType = 'PURCHASE' | 'FG_RETURN' | 'WIP_RETURN';

export interface WmsRow {
  wms_uid: string;
  Receipt_Type: WmsReceiptType;
  PO_No?: string;
  Source_Dispatch_UID?: string;
  Source_GFG_UID?: string;
  PRODUCT_CODE: string;
  Description: string;
  UNIT: string;
  Brand: string;
  Batch_No: string;
  BIN: string;
  RACK_ID?: string;
  QTY_IN_STOCK: number;
  Dispatch_QTY: number;
  Balance_QTY: number;
  'Balance QTY'?: number;
  STATUS?: 'FULL QTY' | 'PARTIAL DISPATCH' | 'OUT OF STOCK';
  LABEL: string;
  Remarks?: string;
  Txn_User?: string;
  Timestamp: string;
}

export type WipStatus = 'AVAILABLE' | 'PARTIAL' | 'CLEARED';

export interface WipRow {
  wip_uid: string;
  Source_WMS_UID: string;
  Batch_No: string;
  PRODUCT_CODE: string;
  Description: string;
  UNIT: string;
  Brand: string;
  WIP_BIN: string;
  QTY_IN: number;
  QTY?: number;
  Consumed_QTY: number;
  Returned_QTY: number;
  Balance_QTY: number;
  STATUS: WipStatus;
  LABEL: string;
  Timestamp?: string;
}

export type DocType =
  | 'INVOICE'
  | 'SALES ORDER'
  | 'DELIVERY NOTE'
  | 'BY CALL'
  | 'BY MAIL'
  | 'BY WhatsApp';

export interface LoadingMasterRow {
  loading_uid: string;
  LOADING_REF: string;
  USER: string;
  TIMESTAMP: string;
  'VEHICLE NO': string;
  'DRIVER NAME': string;
  HELPER: string;
  'DOC TYPE': DocType;
  'DOC NO': string;
}

export interface GfgDispatchRow {
  dispatch_uid: string;
  loading_ref: string;
  GFG_UID: string;
  QTY: number;
  TIMESTAMP: string;
  DISPATCH_LABEL?: string;
}

export type TransferType = 'GFG_TO_BIN' | 'BIN_TO_GFG' | 'BIN_TO_BIN';

export interface BinTransferRow {
  transfer_uid: string;
  Transfer_Type: TransferType;
  stock_uid?: string;
  bin_stock_uid?: string;
  From_Location?: string;
  To_Location?: string;
  From_Bin?: string;
  To_Bin?: string;
  'Product Code': string;
  Description: string;
  Unit: string;
  Brand: string;
  Transfer_QTY: number;
  Userstamp: string;
  TIMESTAMP: string;
}

export type MaterialTransactionType = 'ISSUE' | 'RETURN' | 'WIP_TO_WIP';

export interface MaterialIssueRow {
  issue_uid: string;
  Transaction_Type: MaterialTransactionType;
  'Batch No'?: string;
  From_WMS_Bin?: string;
  wms_stock_uid?: string;
  To_WIP_Bin?: string;
  From_WIP_Bin?: string;
  wip_stock_uid?: string;
  To_WMS_Bin?: string;
  Department?: string;
  Machine?: string;
  'Job No'?: string;
  'Product Code': string;
  Description: string;
  Brand: string;
  Unit: string;
  QTY: number;
  Remarks?: string;
  Userstamp: string;
  Timestamp: string;
}

export type ProductionStatus = 'RUNNING' | 'COMPLETED' | 'HOLD';

export interface ProductionRmConsumptionRow {
  consumption_uid: string;
  job_entry_uid: string;
  Batch_No: string;
  Used_RM_Batch: string; // references wip.wip_uid
  RM_Product_Code: string;
  RM_Available_Qty: number;
  RM_Consumed_Qty: number;
  Timestamp: string;
}

export interface ProductionEntryRow {
  ID: string;
  'Production Date': string;
  Timestamp: string;
  Usermail: string;
  Status: ProductionStatus;
  SHIFT: 'DAY 🌞' | 'NIGHT 🌜';
  Department: 'PAPER BAG' | 'ALUMINIUM & CLING FILM' | 'STRAW' | 'INJECTION';
  Machine: string;
  Operator: string;
  'Job Number': number;
  'Product Code': string;
  Description: string;
  Unit: string;
  Qty: number; // FG Output Qty
  Remarks?: string;
  'Material Shade'?: string;
  'RM Supplier'?: string;
  'Bag Size'?: string;
  'Bag Type'?: string;
  'Gross Weight'?: string;
  'Net Weight'?: string;
  'Carton Size'?: string;
  GSM?: string;
  'RM SIZE'?: string;
  'RM Code': string;
  'Used Qty': number;
  Used_RM_Batch: string;
}

export interface JobReceiptRow {
  ID: string;
  'Production Date': string;
  Timestamp: string;
  Usermail: string;
  USER: string;
  'Job Number': number;
  'Product Code': string;
  Description: string;
  Unit: string;
  Qty: number;
  'Barcode No': string;
  Remarks?: string;
  'Pallet No#'?: string;
  'CTN No'?: string;
}

export interface QcDataRow {
  UID: string;
  DATE: string;
  DEPARTMENT: 'PAPER BAG' | 'ALUMINIUM & CLING FILM' | 'STRAW' | 'INJECTION';
  'JOB ID': number;
  'PRODUCT CODE': string;
  'PRODUCT DESCRIPTION': string;
  RM: string;
  HOLDER?: string;
  CORE?: string;
  LENGTH?: string;
  'PRODUCT SIZE'?: string;
  'PAPER SHADE'?: string;
  'PAPER SUPPLIER'?: string;
  'BATCH NO': string;
  'BAG TYPE'?: string;
  'HANDLE COLOUR'?: string;
  'NET WEIGHT/PCS (gm)'?: string;
  'GROSS WEIGHT (kg)'?: string;
  PACKING?: string;
  MACHINE: string;
  OPERATOR: string;
  'VERIFIED BY': string;
  'REMARKS/COMPLAINT'?: string;
  'REPORT A COMPLAINT': boolean;
}

export interface ChatMessageRow {
  Message_ID: string;
  Timestamp: string;
  User_Email: string;
  User_Name: string;
  Message: string;
  Job_No: string;
}

export type UserRole =
  | 'SUPERADMIN'
  | 'ADMIN'
  | 'APPROVER'
  | 'USER'
  | 'WMS_STAFF'
  | 'QC_STAFF'
  | 'PRODUCTION_STAFF'
  | 'VIEW_ONLY';

export type DepartmentSide = 'WMS' | 'INVENTORY' | 'PRODUCTION' | 'QC';

export interface ModuleActionPermissions {
  canView: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canPrint: boolean;
}

export interface GranularPermissions {
  canView: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canPrint: boolean;
  canApprove: boolean;
  allowedSides: DepartmentSide[];
  modulePermissions?: Partial<Record<DepartmentSide, ModuleActionPermissions>>;
}

export interface UserAccessRow {
  uid: string;
  company: string;
  branch: string;
  username: string;
  usermail: string;
  pin?: string;
  role: UserRole;
  access: string[];
  permissions?: GranularPermissions;
}

export type ApprovalSideKey =
  | 'WMS_DISPATCH'
  | 'WMS_BIN_TRANSFER'
  | 'WMS_FG_RECEIPT'
  | 'INV_MATERIAL_ISSUE'
  | 'INV_WIP_TRANSFER'
  | 'INV_STOCK_RECEIPT'
  | 'PROD_ENTRY'
  | 'QC_SPEC_ENTRY';

export interface ApprovalRuleConfig {
  key: ApprovalSideKey;
  side: DepartmentSide;
  label: string;
  requireApproval: boolean;
  approverRoles: UserRole[];
}

export interface ApprovalRequestItem {
  approval_uid: string;
  sideKey: ApprovalSideKey;
  side: DepartmentSide;
  moduleLabel: string;
  summary: string;
  requestedBy: string;
  requestedAt: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewedBy?: string;
  reviewedAt?: string;
  payload: Record<string, unknown>;
}

// ============================================================================
// APPSHEET-STYLE NO-CODE SCHEMA & VIEW DESIGNER TYPES
// ============================================================================
export type AppSheetColumnType =
  | 'Text'
  | 'LongText'
  | 'Number'
  | 'Decimal'
  | 'Enum'
  | 'EnumList'
  | 'Ref'
  | 'Date'
  | 'DateTime'
  | 'Yes/No';

export type AppSheetInputMode = 'Auto' | 'Buttons' | 'Stack' | 'Dropdown';

export interface AppSheetColumnSchema {
  name: string;
  type: AppSheetColumnType;
  isKey?: boolean;
  isLabel?: boolean;
  show: boolean;
  showIf?: string;
  editable: boolean;
  editableIf?: string;
  require: boolean;
  requireIf?: string;
  initialValue?: string;
  appFormula?: string;
  validIf?: string;
  invalidValueError?: string;
  // Type Details for Enum / Ref
  enumValues?: string[];
  allowOtherValues?: boolean;
  autoCompleteOtherValues?: boolean;
  baseType?: 'Text' | 'Number';
  inputMode?: AppSheetInputMode;
  referencedTable?: string;
}

export interface AppSheetTableSchema {
  tableName: string;
  sourcePath: string;
  dataSource: string;
  updateMode: 'ALL_CHANGES' | 'ADDS_AND_UPDATES' | 'ADDS_ONLY' | 'READ_ONLY';
  securityFilter?: string;
  columns: AppSheetColumnSchema[];
}

export type AppSheetViewType = 'form' | 'table' | 'dashboard';

export interface AppSheetViewConfig {
  viewId: string;
  viewName: string;
  sourceTable: string;
  viewType: AppSheetViewType;
  position: 'WMS' | 'INVENTORY' | 'PRODUCTION' | 'QC' | 'CUSTOM';
  visibleColumns: string[];
  autoSave?: boolean;
  autoReopen?: boolean;
  dashboardSubViews?: string[];
}
