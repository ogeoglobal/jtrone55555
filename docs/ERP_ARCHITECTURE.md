# JTRONE6 LITE — ERP ARCHITECTURE & SUPABASE DATABASE AUDIT

## 1. Executive Summary & Live Database Audit

**Connected Supabase Instance**: `https://yzhxmxziucpiexuxemqa.supabase.co`

### 1.1 Verified Physical Tables & Live Row Counts
An automated schema and data audit against `yzhxmxziucpiexuxemqa.supabase.co` confirmed **12 populated physical tables** in the `public` schema:

| # | Physical Table Name | Live Rows | Primary / Business Key | Key Columns Verified in PostgreSQL |
|---|---|---:|---|---|
| 1 | `public.product_master` | 1 | `Product_ID` (`bigint`), `"Product Code"` + `suppl` | `row_id`, `Product_ID`, `"BARCODE NUMBER"`, `branch`, `"Product Code"`, `suppl` (Brand), `des` (Description), `unit` (Base Unit), `u_id`, `STOCK`, `dept`, `cat`, `sub_cat`, `pclass`, `des1`, `df_unit` (Secondary Unit), `deffr` (Conversion Factor), `branch_name`, `suppl_name`, `loc_name`, `dept_name`, `cat_name`, `sub_name`, `materialtype1`, `"PRODUCT BARCODE"`, `"TOTAL QTY"` |
| 2 | `public.wms` | 12 | `wms_uid` (`text`), `row_id` (`bigint`) | `row_id`, `wms_uid`, `Lookup_Type`, `"Job Number"`, `Scanned_Barcode`, `PRODUCT_CODE`, `Brand`, `Description`, `UNIT`, `QTY_IN_STOCK`, `Txn_User`, `STATUS`, `Remarks`, `Timestamp`, `"Zone ID"`, `Dispatch_QTY`, `Balance_QTY`, `Batch_No`, `Source_GFG_UID`, `BIN`, `LABEL`, `Receipt_Type`, `Source_Dispatch_UID`, `PO_No`, `qty2` |
| 3 | `public."bin transfer"` | 6 | `transfer_uid` (`text`) | `transfer_uid`, `stock_uid`, `Transfer_Type`, `From_Location`, `To_Location`, `Transfer_QTY`, `TIMESTAMP`, `Userstamp`, `Description`, `Unit`, `Brand`, `bin_stock_uid`, `"Product Code"` |
| 4 | `public.racm_master` | 230 | `"RACK ID"` / `RACK_ID` (`text`) | `row_id`, `"RACK ID"`, `RACK_ID`, `Area` |
| 5 | `public.material_issue` | 11 | `issue_uid` (`text`) | `issue_uid`, `Timestamp`, `Userstamp`, `Department`, `Machine`, `"Product Code"`, `Description`, `Unit`, `"Job No"` (`bigint`), `Remarks`, `Transaction_Type`, `From_WMS_Bin`, `wms_stock_uid`, `From_WIP_Bin`, `wip_stock_uid`, `To_WIP_Bin`, `To_WMS_Bin`, `Brand`, `QTY`, `Selection_Mode`, `"Batch No"`, `qty2` |
| 6 | `public.wip` | 5 | `wip_uid` (`text`) | `wip_uid`, `Batch_No`, `Source_WMS_UID`, `WIP_BIN`, `PRODUCT_CODE`, `Description`, `UNIT`, `QTY`, `Consumed_QTY`, `Balance_QTY`, `STATUS`, `Timestamp`, `Brand`, `QTY_IN`, `Returned_QTY`, `LABEL`, `qty2` |
| 7 | `public.production_entry` | 7 | `ID` (`text`) | `row_id`, `ID`, `"Production Date"`, `Timestamp`, `Usermail`, `"Job Number"` (`bigint`), `"Product Code"`, `Description`, `Unit`, `Qty`, `"RM Code"`, `"Batch Available Qty"`, `"Used Qty"`, `Status`, `Remarks`, `SHIFT`, `Department`, `"Material Shade"`, `"RM Supplier"`, `"Bag Size"`, `"Bag Type"`, `"Gross Weight"`, `"Net Weight"`, `"Carton Size"`, `Machine`, `Operator`, `GSM`, `"RM SIZE"`, `Used_RM_Batch`, `Batch_No` |
| 8 | `public.production_rm_consumption` | 1 | `consumption_uid` (`text`) | `consumption_uid`, `job_entry_uid`, `Used_RM_Batch`, `RM_Product_Code`, `RM_Available_Qty`, `RM_Consumed_Qty`, `Timestamp`, `Batch_No` |
| 9 | `public."fg receipt"` | 7 | `ID` (`text`) | `row_id`, `ID`, `"Production Date"`, `Timestamp`, `Usermail`, `USER`, `"Job Number"` (`bigint`), `"Product Code"`, `Description`, `Unit`, `Qty`, `"Barcode No"`, `Remarks`, `"Pallet No#"`, `"CTN No"`, `"Barcode Verification"` |
| 10 | `public."GFG"` | 7 | `GFG_UID` (`text`) | `GFG_UID`, `SOURCE_TYPE`, `PARENT_UID`, `"Job Number"`, `"Product Code"`, `Brand`, `Description`, `UNIT`, `QTY_IN`, `QTY_OUT`, `BALANCE`, `STATUS`, `Barcode`, `LABEL`, `qty2` |
| 11 | `public."GFG_DISPATCH"` | 5 | `dispatch_uid` (`text`) | `dispatch_uid`, `loading_ref`, `GFG_UID`, `QTY`, `TIMESTAMP`, `DISPATCH_LABEL` |
| 12 | `public.loading_master` | 4 | `loading_uid` (`text`) | `loading_uid`, `LOADING_REF`, `USER`, `TIMESTAMP`, `"VEHICLE NO"`, `"DRIVER NAME"`, `HELPER`, `"DOC TYPE"`, `"DOC NO"` |

---

## 2. Identified Data & Schema Findings

1. **Composite Product Identity (`Product_ID`, `"Product Code"`, `suppl`)**:
   - In `public.product_master`, `"Product Code"` alone is not globally unique across brands (`suppl`). `Product_ID` is the primary product identity, while `"Product Code"`, `suppl` (Brand), `des` (Description), `unit` (Base Unit), `df_unit` (Secondary Unit), and `deffr` (Conversion Factor) must be stored and displayed as independent columns.
   - Historical transaction rows in `wms`, `GFG`, `production_entry`, and `"fg receipt"` reference 14 distinct products (e.g. `01PN3333LOSTBD`, `02PBBFH321638CFUAE`, `02PCBBTH381445BABYS`, `STRAW250HP`, `02PCBWTH301833TRANSF`, `02PCBWTH301833MAWJAN`, `02PCBBTH10513PROSOU`, `8582HPB`, `AF452P5KGHP`, `AF301KGHP`, `MC1500L`, `CP21`, `02PCBBSB2313365GUYS`, `RMPT303875BHP`). The shared ERP catalog resolves `Product_ID`, `unit`, `df_unit`, and `deffr` across both `product_master` and historical transaction references without mutating historical records.
2. **Historical Data Anomalies Detected (Preserved & Flagged in Reconciliation)**:
   - `public."GFG"` record `GFG_UID = 'a18adb47'` (`02PCBWTH301833MAWJAN`, Job `180720`) has `QTY_IN = 500`, `QTY_OUT = 950`, `BALANCE = -450` caused by a historical unvalidated transfer/dispatch before stock validation was enforced.
   - `public.wms` rows `row_id IN (7, 8, 11, 12)` contain prefixed bin strings (`"2: G1AO4104"`, `"4: G1AO4304"`) and `row_id = 2` has a trailing newline (`"G1AO1404\n"`). The warehouse bin engine normalizes bin codes at read time while preserving original row identifiers.
   - `public.production_entry` row `ID = '4f9ddef3'` has lowercase status `"runing"` and lowercase unit `"kgs"`. The status and unit normalization engine maps `"runing"` → `RUNNING` and `"kgs"` → `KG` for analytics without overwriting historical audit fields.
3. **Extended ERP Tables**:
   - Tables `production_fg_output`, `jobfalreport`, `dept_picker`, `machine_master`, `employee_master`, `quotations`, `mockup_requests`, `sales_orders`, `production_specifications`, `quality_inspections`, and `stock_ledger` are defined in the additive migration `supabase/migrations/20261028_jtrone6_lite_erp.sql` and backed by the server's authoritative persistence store + automatic Supabase table sync when created.

---

## 3. Target System Architecture & 7-Domain Route Map

```
Frontend (React 19 + TypeScript + Tailwind CSS)
  ├── 1. Overview & Analytics (Executive Dashboard, Stock & Warehouse Hub, Production & Machine Hub, Reconciliation & Audit)
  ├── 2. Commercial / Pre-Production (Quotation Estimator, Mockup / Artwork Workflow, Sales Orders & Job Cards)
  ├── 3. Production & Shop Floor (Production Entry Workspace, Production Summary, Mismatch Report, Prod Spec Entry, Pallet Queue)
  ├── 4. Warehouse / WMS (Find Product, Stock Receipt, FG Receipt [Strict CLOSED_FULL], Bin Transfer, FG Dispatch)
  ├── 5. Inventory & WIP (Material Issue & Return, WIP-to-WIP Transfer, Stock Ledger & Audit)
  ├── 6. Quality Control (QC Spec Entry, Quality Inspections & CoA)
  └── 7. Administration & Studio (Database Explorer, AppSheet Studio, Role & Access, Approval Master)
        │
        ▼
Shared ERP Business & Transaction Engine (src/lib/erpEngine.ts & server.ts)
  ├── Parent-Child Foreign Key Sync (`syncProductionForeignKeys`: ID == production_id == job_entry_uid)
  ├── Cross-Shift Partial Pallet Continuation (`executePartialPalletContinuation`: OPEN_PARTIAL -> CLOSED_FULL)
  ├── Strict Warehouse FG Receipt Filter (`filterWarehouseReceivablePallets`: ONLY pallet_status === 'CLOSED_FULL')
  └── Live Supabase PostgreSQL Sync (`yzhxmxziucpiexuxemqa.supabase.co` + `supabase/migrations/20261028_jtrone6_lite_erp.sql`)
```

---

## 4. Database Triggers & Atomic RPC Specification (`supabase/migrations/20261028_jtrone6_lite_erp.sql`)

1. **`fn_sync_production_keys()`**:
   - Eliminates the `"ID"` vs `"production_id"` vs `"job_entry_uid"` split-brain across `public.production_entry`, `public.production_fg_output`, and `public.production_rm_consumption` by auto-populating all three columns from whichever identifier is provided (`BEFORE INSERT OR UPDATE`).
2. **`fn_sync_total_produced_qty()` & `fn_sync_total_rm_consumed_qty()`**:
   - Automatically recalculates `TOTAL_PRODUCED_QTY`, `Qty`, and `"Used Qty"` on `public.production_entry` whenever child rows in `public.production_fg_output` or `public.production_rm_consumption` are inserted, updated, or deleted.
3. **`fn_handle_partial_pallet_continuation()`**:
   - When a child row is inserted into `public.production_fg_output` with `existing_pallet_ref` pointing to an earlier `OPEN_PARTIAL` pallet, updates the original pallet (`produced_qty = produced_qty + NEW.produced_qty`, `pallet_status = NEW.pallet_status`, `variation_qty = (produced_qty + NEW.produced_qty) - received_qty`) while preserving the new shift's `production_id` output credit.
4. **`rpc_receive_closed_full_pallet()`**:
   - Atomically validates `pallet_status = 'CLOSED_FULL'`, updates `received_qty`, `variation_qty`, and `receipt_status` (`PENDING` → `PARTIAL` → `RECEIVED`), inserts into `public."fg receipt"`, `public."GFG"`, and `public.material_transactions`, and writes any discrepancy (`variation_qty <> 0`) to `public.mismatch_report`.

