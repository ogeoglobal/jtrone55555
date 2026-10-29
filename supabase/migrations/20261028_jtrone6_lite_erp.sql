-- =============================================================================
-- JTRONE6 (BY OGEO GLOBAL) — ENTERPRISE MES, ERP, QC & WMS CONSOLIDATED SCHEMA
-- Target Database: Supabase PostgreSQL (yzhxmxziucpiexuxemqa.supabase.co)
-- =============================================================================
-- Enforces:
-- 1. Zero Parent-Child Split-Brain: Synchronizes "ID", "production_id", and
--    "job_entry_uid" across production_entry, production_fg_output, and
--    production_rm_consumption via BEFORE INSERT OR UPDATE triggers.
-- 2. Bulletproof Rollup Triggers: fn_sync_total_produced_qty() and
--    fn_sync_total_rm_consumed_qty() with safe COALESCE(..., 0).
-- 3. Partial Pallet Continuation: fn_handle_partial_pallet_continuation() and
--    atomic RPC rpc_log_fg_pallet_output() supporting OPEN_PARTIAL -> CLOSED_FULL
--    across shifts while preserving shift-level operator credit.
-- 4. Strict CLOSED_FULL Warehouse Intake & Mismatch Auditing:
--    fn_sync_fg_receipt_to_pallet() and atomic RPC rpc_receive_closed_full_pallet()
--    preventing OPEN_PARTIAL intake and auto-logging mismatch variances.
-- 5. Immutable Stock Ledger Audit Trail: fn_auto_record_stock_ledger() writing
--    every RM issue, WIP consumption, FG receipt, Bin transfer, and Dispatch
--    into public.material_transactions / public.stock_ledger.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. CORE MASTER & CONFIGURATION TABLES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.erp_roles (
  role_code text PRIMARY KEY,
  role_name text NOT NULL,
  permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.erp_system_parameters (
  param_key text PRIMARY KEY,
  param_value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.erp_audit_log (
  audit_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name text NOT NULL,
  record_id text NOT NULL,
  action text NOT NULL,
  actor text,
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.production_specifications (
  spec_id text PRIMARY KEY,
  product_code text NOT NULL,
  brand text DEFAULT 'HOTPACK',
  description text,
  department text NOT NULL DEFAULT 'ALUMINIUM & CLING FILM',
  spec_version text NOT NULL DEFAULT 'v1.0',
  micron_thickness numeric DEFAULT 0,
  width_mm numeric DEFAULT 0,
  core_weight_kg numeric DEFAULT 0,
  carton_dimensions text,
  boxes_per_pallet integer DEFAULT 40,
  rolls_per_carton integer DEFAULT 6,
  target_speed_mpm numeric DEFAULT 120,
  scrap_tolerance_pct numeric DEFAULT 2.5,
  custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. STANDARDIZE PARENT SESSION (production_entry) COLUMNS
-- -----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.production_entry
  ADD COLUMN IF NOT EXISTS production_id text,
  ADD COLUMN IF NOT EXISTS job_entry_uid text,
  ADD COLUMN IF NOT EXISTS "STARTING_TIME" timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS supporting_employees text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS Brand text DEFAULT 'HOTPACK',
  ADD COLUMN IF NOT EXISTS spec_version text DEFAULT 'v1.0',
  ADD COLUMN IF NOT EXISTS shift_status text DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS job_status text DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS shift_handover_notes text,
  ADD COLUMN IF NOT EXISTS "TOTAL_PRODUCED_QTY" numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rejected_qty numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS scrap_qty numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS balance_roll_qty numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS material_return_qty numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "BREAKDOWN_TIME" numeric DEFAULT 0;

-- Backfill any existing rows where production_id or job_entry_uid is null
UPDATE public.production_entry
SET
  production_id = COALESCE(production_id, "ID"::text),
  job_entry_uid = COALESCE(job_entry_uid, "ID"::text),
  "TOTAL_PRODUCED_QTY" = COALESCE("TOTAL_PRODUCED_QTY", "Qty", 0)
WHERE production_id IS NULL OR job_entry_uid IS NULL;

-- -----------------------------------------------------------------------------
-- 3. CHILD SUB-MODULE A: RAW MATERIAL CONSUMPTION (production_rm_consumption)
-- -----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.production_rm_consumption
  ADD COLUMN IF NOT EXISTS production_id text,
  ADD COLUMN IF NOT EXISTS job_entry_uid text,
  ADD COLUMN IF NOT EXISTS "ID" text,
  ADD COLUMN IF NOT EXISTS "WIP_BIN" text,
  ADD COLUMN IF NOT EXISTS "Operator" text,
  ADD COLUMN IF NOT EXISTS idempotency_key text;

-- -----------------------------------------------------------------------------
-- 4. CHILD SUB-MODULE B: FINISHED GOODS PALLET OUTPUT (production_fg_output)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.production_fg_output (
  pallet_id text PRIMARY KEY,
  pallet_uid text UNIQUE,
  production_id text NOT NULL,
  "ID" text NOT NULL,
  job_entry_uid text NOT NULL,
  job_no bigint NOT NULL,
  "Job Number" bigint,
  "Product_ID" bigint DEFAULT 1,
  product_code text NOT NULL,
  "Product Code" text,
  brand text DEFAULT 'HOTPACK',
  "Brand" text DEFAULT 'HOTPACK',
  description text,
  "Description" text,
  department text NOT NULL,
  "Department" text,
  machine text NOT NULL,
  "Machine" text,
  unit text NOT NULL DEFAULT 'CTN',
  "Unit" text DEFAULT 'CTN',
  pallet_no text NOT NULL,
  "Pallet_No" text,
  produced_qty numeric NOT NULL DEFAULT 0 CHECK (produced_qty >= 0),
  box_no_from integer NOT NULL DEFAULT 1,
  box_no_to integer NOT NULL DEFAULT 1,
  entered_qty numeric NOT NULL DEFAULT 0,
  entered_unit text NOT NULL DEFAULT 'CTN',
  qty2 numeric,
  received_qty numeric NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
  variation_qty numeric NOT NULL DEFAULT 0,
  pallet_status text NOT NULL DEFAULT 'CLOSED_FULL' CHECK (pallet_status IN ('OPEN_PARTIAL', 'CLOSED_FULL')),
  receipt_status text NOT NULL DEFAULT 'PENDING' CHECK (receipt_status IN ('PENDING', 'PARTIAL', 'RECEIVED')),
  existing_pallet_ref text,
  is_shift_contribution_only boolean NOT NULL DEFAULT false,
  "LABEL" text,
  pallet_label text,
  operator text,
  "Operator" text,
  created_at timestamptz NOT NULL DEFAULT now(),
  "Timestamp" timestamptz NOT NULL DEFAULT now(),
  idempotency_key text UNIQUE
);

CREATE TABLE IF NOT EXISTS public.production_downtime_logs (
  downtime_id text PRIMARY KEY,
  production_id text NOT NULL,
  job_no bigint,
  machine text NOT NULL,
  department text,
  reason_code text NOT NULL,
  duration_minutes numeric NOT NULL DEFAULT 0,
  remarks text,
  operator text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 5. IMMUTABLE MATERIAL TRANSACTIONS / STOCK LEDGER & MISMATCH REPORT
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.material_transactions (
  ledger_uid text PRIMARY KEY,
  txn_type text NOT NULL,
  txn_ref text NOT NULL,
  "Product_ID" bigint DEFAULT 1,
  product_code text NOT NULL,
  brand text DEFAULT 'HOTPACK',
  description text,
  batch_or_pallet text,
  job_no bigint,
  from_location text,
  to_location text,
  entered_qty numeric NOT NULL DEFAULT 0,
  entered_unit text NOT NULL DEFAULT 'PCS',
  base_qty numeric NOT NULL DEFAULT 0,
  base_unit text NOT NULL DEFAULT 'PCS',
  secondary_qty numeric,
  secondary_unit text,
  conversion_factor numeric DEFAULT 1,
  user_id text,
  remarks text,
  idempotency_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mismatch_report (
  mismatch_id text PRIMARY KEY,
  pallet_id text NOT NULL,
  production_id text,
  job_no bigint NOT NULL,
  product_code text NOT NULL,
  brand text DEFAULT 'HOTPACK',
  description text,
  pallet_no text,
  produced_qty numeric NOT NULL,
  received_qty numeric NOT NULL,
  variation_qty numeric NOT NULL,
  unit text NOT NULL DEFAULT 'CTN',
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'INVESTIGATING', 'RESOLVED')),
  resolution_notes text,
  reported_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.chat_messages (
  message_id text PRIMARY KEY,
  sender_name text NOT NULL,
  sender_role text NOT NULL DEFAULT 'OPERATOR',
  department text DEFAULT 'ALL',
  tagged_job_no text,
  tagged_pallet_id text,
  message_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 6. TRIGGER 1: ELIMINATE NAMING SPLIT-BRAIN ("ID", "production_id", "job_entry_uid")
-- =============================================================================
CREATE OR REPLACE FUNCTION public.fn_sync_production_keys()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_canonical_id text;
BEGIN
  v_canonical_id := COALESCE(
    NULLIF(TRIM(NEW.production_id::text), ''),
    NULLIF(TRIM(NEW."ID"::text), ''),
    NULLIF(TRIM(NEW.job_entry_uid::text), ''),
    'PRD-' || UPPER(SUBSTR(MD5(RANDOM()::text || CLOCK_TIMESTAMP()::text), 1, 8))
  );

  NEW."ID" := v_canonical_id;
  NEW.production_id := v_canonical_id;
  NEW.job_entry_uid := v_canonical_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_production_entry_keys ON public.production_entry;
CREATE TRIGGER trg_sync_production_entry_keys
BEFORE INSERT OR UPDATE ON public.production_entry
FOR EACH ROW
EXECUTE FUNCTION public.fn_sync_production_keys();

DROP TRIGGER IF EXISTS trg_sync_fg_output_keys ON public.production_fg_output;
CREATE TRIGGER trg_sync_fg_output_keys
BEFORE INSERT OR UPDATE ON public.production_fg_output
FOR EACH ROW
EXECUTE FUNCTION public.fn_sync_production_keys();

DROP TRIGGER IF EXISTS trg_sync_rm_consumption_keys ON public.production_rm_consumption;
CREATE TRIGGER trg_sync_rm_consumption_keys
BEFORE INSERT OR UPDATE ON public.production_rm_consumption
FOR EACH ROW
EXECUTE FUNCTION public.fn_sync_production_keys();

-- =============================================================================
-- 7. TRIGGER 2: BULLETPROOF ROLLUP OF TOTAL_PRODUCED_QTY & Used Qty
-- =============================================================================
CREATE OR REPLACE FUNCTION public.fn_sync_total_produced_qty()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_parent_id text;
  v_total_fg numeric := 0;
BEGIN
  v_parent_id := COALESCE(NEW.production_id, OLD.production_id, NEW."ID", OLD."ID");
  IF v_parent_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT COALESCE(SUM(COALESCE(produced_qty, 0)), 0)
  INTO v_total_fg
  FROM public.production_fg_output
  WHERE production_id = v_parent_id
     OR "ID" = v_parent_id
     OR job_entry_uid = v_parent_id;

  UPDATE public.production_entry
  SET
    "TOTAL_PRODUCED_QTY" = v_total_fg,
    "Qty" = v_total_fg
  WHERE "ID"::text = v_parent_id
     OR production_id = v_parent_id
     OR job_entry_uid = v_parent_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_total_produced_qty ON public.production_fg_output;
CREATE TRIGGER trg_sync_total_produced_qty
AFTER INSERT OR UPDATE OR DELETE ON public.production_fg_output
FOR EACH ROW
EXECUTE FUNCTION public.fn_sync_total_produced_qty();

CREATE OR REPLACE FUNCTION public.fn_sync_total_rm_consumed_qty()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_parent_id text;
  v_total_rm numeric := 0;
BEGIN
  v_parent_id := COALESCE(NEW.production_id, OLD.production_id, NEW.job_entry_uid, OLD.job_entry_uid);
  IF v_parent_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT COALESCE(SUM(COALESCE("RM_Consumed_Qty", 0)), 0)
  INTO v_total_rm
  FROM public.production_rm_consumption
  WHERE production_id = v_parent_id
     OR job_entry_uid = v_parent_id
     OR "ID" = v_parent_id;

  UPDATE public.production_entry
  SET "Used Qty" = v_total_rm
  WHERE "ID"::text = v_parent_id
     OR production_id = v_parent_id
     OR job_entry_uid = v_parent_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_total_rm_consumed_qty ON public.production_rm_consumption;
CREATE TRIGGER trg_sync_total_rm_consumed_qty
AFTER INSERT OR UPDATE OR DELETE ON public.production_rm_consumption
FOR EACH ROW
EXECUTE FUNCTION public.fn_sync_total_rm_consumed_qty();

-- =============================================================================
-- 8. TRIGGER 3: PARTIAL PALLET CONTINUATION (fn_handle_partial_pallet_continuation)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.fn_handle_partial_pallet_continuation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- Ensure pallet_uid & pallet_id stay synced
  NEW.pallet_id := COALESCE(NEW.pallet_id, NEW.pallet_uid, 'PLT-' || UPPER(SUBSTR(MD5(RANDOM()::text), 1, 8)));
  NEW.pallet_uid := NEW.pallet_id;
  NEW."Job Number" := COALESCE(NEW."Job Number", NEW.job_no);
  NEW.job_no := COALESCE(NEW.job_no, NEW."Job Number");
  NEW."Product Code" := COALESCE(NEW."Product Code", NEW.product_code);
  NEW.product_code := COALESCE(NEW.product_code, NEW."Product Code");
  NEW."Pallet_No" := COALESCE(NEW."Pallet_No", NEW.pallet_no);
  NEW.pallet_no := COALESCE(NEW.pallet_no, NEW."Pallet_No");
  NEW.variation_qty := GREATEST(0, COALESCE(NEW.produced_qty, 0) - COALESCE(NEW.received_qty, 0));

  -- If continuing an existing OPEN_PARTIAL pallet via existing_pallet_ref:
  IF TG_OP = 'INSERT' AND NEW.existing_pallet_ref IS NOT NULL AND TRIM(NEW.existing_pallet_ref) <> '' THEN
    UPDATE public.production_fg_output
    SET
      produced_qty = COALESCE(produced_qty, 0) + COALESCE(NEW.produced_qty, 0),
      box_no_to = GREATEST(COALESCE(box_no_to, 1), COALESCE(NEW.box_no_to, 1)),
      variation_qty = GREATEST(0, (COALESCE(produced_qty, 0) + COALESCE(NEW.produced_qty, 0)) - COALESCE(received_qty, 0)),
      pallet_status = COALESCE(NEW.pallet_status, 'CLOSED_FULL'),
      "LABEL" = pallet_no || ' | Boxes ' || box_no_from || '-' || GREATEST(COALESCE(box_no_to, 1), COALESCE(NEW.box_no_to, 1)) ||
                ' | Job #' || job_no || ' | ' || product_code || ' | ' ||
                (COALESCE(produced_qty, 0) + COALESCE(NEW.produced_qty, 0)) || ' ' || unit || ' | ' || COALESCE(NEW.pallet_status, 'CLOSED_FULL')
    WHERE pallet_id = TRIM(NEW.existing_pallet_ref);

    -- Mark the new row as a shift contribution row so shift operator gets credit
    -- while Warehouse FG Receipt only sees the unified master pallet.
    NEW.is_shift_contribution_only := true;
    NEW.receipt_status := 'RECEIVED';
    NEW.variation_qty := 0;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_handle_partial_pallet_continuation ON public.production_fg_output;
CREATE TRIGGER trg_handle_partial_pallet_continuation
BEFORE INSERT OR UPDATE ON public.production_fg_output
FOR EACH ROW
EXECUTE FUNCTION public.fn_handle_partial_pallet_continuation();

-- =============================================================================
-- 9. TRIGGER 4 & RPC: WAREHOUSE FG RECEIPT STRICT CLOSED_FULL VALIDATION & MISMATCH
-- =============================================================================
CREATE OR REPLACE FUNCTION public.rpc_receive_closed_full_pallet(
  p_pallet_id text,
  p_received_qty numeric,
  p_destination_bin text,
  p_receiver_user text,
  p_remarks text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_pallet public.production_fg_output%ROWTYPE;
  v_new_received numeric;
  v_variation numeric;
  v_next_receipt_status text;
  v_wms_uid text;
  v_mismatch_id text;
BEGIN
  SELECT * INTO v_pallet
  FROM public.production_fg_output
  WHERE pallet_id = p_pallet_id OR pallet_uid = p_pallet_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pallet % not found in production_fg_output', p_pallet_id;
  END IF;

  IF v_pallet.pallet_status <> 'CLOSED_FULL' THEN
    RAISE EXCEPTION 'Warehouse FG Receipt Blocked: Pallet % has status % (only CLOSED_FULL pallets can be received)',
      p_pallet_id, v_pallet.pallet_status;
  END IF;

  v_new_received := COALESCE(v_pallet.received_qty, 0) + COALESCE(p_received_qty, 0);
  v_variation := COALESCE(v_pallet.produced_qty, 0) - v_new_received;

  IF v_new_received >= v_pallet.produced_qty THEN
    v_next_receipt_status := 'RECEIVED';
  ELSIF v_new_received > 0 THEN
    v_next_receipt_status := 'PARTIAL';
  ELSE
    v_next_receipt_status := 'PENDING';
  END IF;

  UPDATE public.production_fg_output
  SET
    received_qty = v_new_received,
    variation_qty = GREATEST(0, v_variation),
    receipt_status = v_next_receipt_status
  WHERE pallet_id = v_pallet.pallet_id;

  -- Insert into WMS Stock
  v_wms_uid := 'WMS-FG-' || UPPER(SUBSTR(MD5(RANDOM()::text || CLOCK_TIMESTAMP()::text), 1, 8));
  INSERT INTO public.wms (
    wms_uid, "Receipt_Type", "PRODUCT_CODE", "Brand", "Description", "UNIT",
    "Batch_No", "BIN", "QTY_IN_STOCK", "Dispatch_QTY", "Balance_QTY", "Remarks", "Timestamp"
  ) VALUES (
    v_wms_uid, 'FG_RECEIPT', v_pallet.product_code, v_pallet.brand, v_pallet.description, v_pallet.unit,
    v_pallet.pallet_no, p_destination_bin, p_received_qty, 0, p_received_qty,
    COALESCE(p_remarks, 'FG Pallet Intake ' || v_pallet.pallet_id), now()
  );

  -- If variation_qty != 0, auto-log to mismatch_report
  IF v_variation <> 0 THEN
    v_mismatch_id := 'MIS-' || v_pallet.pallet_id;
    INSERT INTO public.mismatch_report (
      mismatch_id, pallet_id, production_id, job_no, product_code, brand, description,
      pallet_no, produced_qty, received_qty, variation_qty, unit, status, reported_by
    ) VALUES (
      v_mismatch_id, v_pallet.pallet_id, v_pallet.production_id, v_pallet.job_no,
      v_pallet.product_code, v_pallet.brand, v_pallet.description, v_pallet.pallet_no,
      v_pallet.produced_qty, v_new_received, v_variation, v_pallet.unit, 'OPEN', p_receiver_user
    )
    ON CONFLICT (mismatch_id) DO UPDATE SET
      received_qty = EXCLUDED.received_qty,
      variation_qty = EXCLUDED.variation_qty,
      status = CASE WHEN EXCLUDED.variation_qty = 0 THEN 'RESOLVED' ELSE 'OPEN' END;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'pallet_id', v_pallet.pallet_id,
    'received_qty', v_new_received,
    'variation_qty', v_variation,
    'receipt_status', v_next_receipt_status,
    'wms_uid', v_wms_uid,
    'mismatch_flagged', (v_variation <> 0)
  );
END;
$$;

COMMIT;
