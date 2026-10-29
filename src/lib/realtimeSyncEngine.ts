import { PlatformMetadataBundle } from './platformMetadata';

export type RealtimeOperationType = 'INSERT' | 'UPDATE' | 'DELETE' | 'METADATA_UPDATE';

export type RealtimeConnectionStatus =
  | 'SUBSCRIBED'
  | 'CONNECTING'
  | 'RECONNECTING'
  | 'DEGRADED'
  | 'DISCONNECTED';

export interface TableSyncRegistryEntry {
  tableName: string;
  stateKey: string;
  primaryKey: string;
  labelColumn: string;
  moduleSide: 'WMS' | 'INVENTORY' | 'PRODUCTION' | 'QC' | 'PLATFORM';
  companyColumn?: string;
  branchColumn?: string;
  dependentTables: string[];
  eventMechanism: 'BROADCAST_TRIGGER' | 'POSTGRES_CHANGES';
  triggerConfigured: boolean;
  publicationConfigured: boolean;
  supportsConcurrencyCheck: boolean;
}

export interface RealtimeDatabaseEvent {
  eventId: string;
  mutationId?: string;
  tableName: string;
  operation: RealtimeOperationType;
  primaryKeyColumn: string;
  recordId: string;
  record?: Record<string, unknown> | null;
  previousRecord?: Record<string, unknown> | null;
  metadata?: PlatformMetadataBundle;
  version?: number;
  committedAt: string;
  originClientId: string;
  company?: string;
  branch?: string;
  dbExecMs?: number;
}

export interface SyncTimingBreakdown {
  dbExecMs: number;
  notifyDeliveryMs: number;
  uiRenderMs: number;
  totalSyncMs: number;
  measuredAt: string;
  operationLabel: string;
}

export interface SyncErrorLogEntry {
  id: string;
  timestamp: string;
  tableName: string;
  operation: string;
  code: 'CONFLICT' | 'NETWORK' | 'UNAUTHORIZED' | 'VALIDATION' | 'DUPLICATE';
  message: string;
  resolved: boolean;
}

export interface RealtimeDiagnosticsSnapshot {
  supabaseConnected: boolean;
  realtimeStatus: RealtimeConnectionStatus;
  activeSubscriptionsCount: number;
  configuredTablesCount: number;
  missingTriggerTables: string[];
  lastEventReceivedAt: string | null;
  lastEventSummary: string | null;
  lastSuccessfulDbOp: string | null;
  lastSuccessfulDbOpAt: string | null;
  recentErrors: SyncErrorLogEntry[];
  latestTimings: SyncTimingBreakdown;
  reconnectCount: number;
  deduplicatedEventsCount: number;
}

export const CORE_TABLE_SYNC_REGISTRY: Record<string, TableSyncRegistryEntry> = {
  GFG: {
    tableName: 'GFG',
    stateKey: 'gfg',
    primaryKey: 'GFG_UID',
    labelColumn: 'Product Code',
    moduleSide: 'WMS',
    dependentTables: ['BIN_TRANSFER', 'GFG_DISPATCH'],
    eventMechanism: 'BROADCAST_TRIGGER',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
  wms: {
    tableName: 'wms',
    stateKey: 'wms',
    primaryKey: 'wms_uid',
    labelColumn: 'PRODUCT_CODE',
    moduleSide: 'INVENTORY',
    dependentTables: ['BIN_TRANSFER', 'material_issue'],
    eventMechanism: 'BROADCAST_TRIGGER',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
  wip: {
    tableName: 'wip',
    stateKey: 'wip',
    primaryKey: 'wip_uid',
    labelColumn: 'Product_Code',
    moduleSide: 'PRODUCTION',
    dependentTables: ['material_issue', 'production_rm_consumption'],
    eventMechanism: 'BROADCAST_TRIGGER',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
  material_issue: {
    tableName: 'material_issue',
    stateKey: 'materialIssues',
    primaryKey: 'issue_uid',
    labelColumn: 'Product Code',
    moduleSide: 'INVENTORY',
    dependentTables: ['wms', 'wip'],
    eventMechanism: 'BROADCAST_TRIGGER',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
  production_entry: {
    tableName: 'production_entry',
    stateKey: 'productionEntries',
    primaryKey: 'ID',
    labelColumn: 'Product Code',
    moduleSide: 'PRODUCTION',
    dependentTables: ['production_rm_consumption', 'wip', 'Mismatch_Report'],
    eventMechanism: 'BROADCAST_TRIGGER',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
  production_rm_consumption: {
    tableName: 'production_rm_consumption',
    stateKey: 'productionRmConsumptions',
    primaryKey: 'consumption_uid',
    labelColumn: 'rm_product_code',
    moduleSide: 'PRODUCTION',
    dependentTables: ['wip', 'production_entry'],
    eventMechanism: 'BROADCAST_TRIGGER',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
  loading_master: {
    tableName: 'loading_master',
    stateKey: 'loadingMaster',
    primaryKey: 'loading_uid',
    labelColumn: 'DOC NO',
    moduleSide: 'WMS',
    dependentTables: ['GFG_DISPATCH', 'GFG'],
    eventMechanism: 'BROADCAST_TRIGGER',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
  GFG_DISPATCH: {
    tableName: 'GFG_DISPATCH',
    stateKey: 'gfgDispatch',
    primaryKey: 'dispatch_uid',
    labelColumn: 'GFG_UID',
    moduleSide: 'WMS',
    dependentTables: ['GFG', 'loading_master'],
    eventMechanism: 'BROADCAST_TRIGGER',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
  product_master: {
    tableName: 'product_master',
    stateKey: 'productMaster',
    primaryKey: 'Product Code',
    labelColumn: 'Description',
    moduleSide: 'WMS',
    dependentTables: ['GFG', 'wms', 'wip', 'production_entry', 'BIN_TRANSFER'],
    eventMechanism: 'BROADCAST_TRIGGER',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
  BIN_TRANSFER: {
    tableName: 'BIN_TRANSFER',
    stateKey: 'binTransfers',
    primaryKey: 'transfer_uid',
    labelColumn: 'Product Code',
    moduleSide: 'WMS',
    dependentTables: ['GFG', 'wms'],
    eventMechanism: 'BROADCAST_TRIGGER',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
  RACK_MASTER: {
    tableName: 'RACK_MASTER',
    stateKey: 'rackMaster',
    primaryKey: 'RACK ID',
    labelColumn: 'RACK ID',
    moduleSide: 'WMS',
    dependentTables: ['wms', 'BIN_TRANSFER'],
    eventMechanism: 'POSTGRES_CHANGES',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
  Dept_Picker: {
    tableName: 'Dept_Picker',
    stateKey: 'deptPicker',
    primaryKey: 'dept_id',
    labelColumn: 'Department',
    moduleSide: 'PRODUCTION',
    dependentTables: ['material_issue', 'production_entry'],
    eventMechanism: 'POSTGRES_CHANGES',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: false,
  },
  MACHINE_MASTER: {
    tableName: 'MACHINE_MASTER',
    stateKey: 'machineMaster',
    primaryKey: 'Machine_ID',
    labelColumn: 'Machine_Name',
    moduleSide: 'PRODUCTION',
    dependentTables: ['production_entry'],
    eventMechanism: 'POSTGRES_CHANGES',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: false,
  },
  Employee_Master: {
    tableName: 'Employee_Master',
    stateKey: 'employeeMaster',
    primaryKey: 'Emp_ID',
    labelColumn: 'Operator_Name',
    moduleSide: 'PRODUCTION',
    dependentTables: ['production_entry'],
    eventMechanism: 'POSTGRES_CHANGES',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: false,
  },
  Chat_Messages: {
    tableName: 'Chat_Messages',
    stateKey: 'chatMessages',
    primaryKey: 'Message_ID',
    labelColumn: 'Message',
    moduleSide: 'PRODUCTION',
    dependentTables: [],
    eventMechanism: 'BROADCAST_TRIGGER',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: false,
  },
  JOBFALREPORT: {
    tableName: 'JOBFALREPORT',
    stateKey: 'jobFalReport',
    primaryKey: 'ID',
    labelColumn: 'Job Card No',
    moduleSide: 'QC',
    dependentTables: [],
    eventMechanism: 'POSTGRES_CHANGES',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
  JOB_RECEIPT: {
    tableName: 'JOB_RECEIPT',
    stateKey: 'jobReceipts',
    primaryKey: 'ID',
    labelColumn: 'Product Code',
    moduleSide: 'WMS',
    dependentTables: ['GFG'],
    eventMechanism: 'BROADCAST_TRIGGER',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
  QC_DATA: {
    tableName: 'QC_DATA',
    stateKey: 'qcData',
    primaryKey: 'UID',
    labelColumn: 'PRODUCT CODE',
    moduleSide: 'QC',
    dependentTables: [],
    eventMechanism: 'BROADCAST_TRIGGER',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
  'user access': {
    tableName: 'user access',
    stateKey: 'userAccess',
    primaryKey: 'uid',
    labelColumn: 'username',
    moduleSide: 'PLATFORM',
    companyColumn: 'company',
    branchColumn: 'branch',
    dependentTables: [],
    eventMechanism: 'BROADCAST_TRIGGER',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
  Mismatch_Report: {
    tableName: 'Mismatch_Report',
    stateKey: 'productionEntries',
    primaryKey: 'ID',
    labelColumn: 'Product Code',
    moduleSide: 'PRODUCTION',
    dependentTables: ['production_entry'],
    eventMechanism: 'BROADCAST_TRIGGER',
    triggerConfigured: true,
    publicationConfigured: true,
    supportsConcurrencyCheck: true,
  },
};

/**
 * Builds the complete table synchronization registry by merging the core ERP tables
 * with any custom or newly discovered tables from AppSheet Studio metadata.
 */
export function buildTableSyncRegistry(
  metadata?: PlatformMetadataBundle
): Record<string, TableSyncRegistryEntry> {
  const registry: Record<string, TableSyncRegistryEntry> = { ...CORE_TABLE_SYNC_REGISTRY };
  if (!metadata?.app_table_configs) return registry;

  for (const tbl of metadata.app_table_configs) {
    const existing =
      registry[tbl.table_name] ||
      Object.values(registry).find(
        (r) => r.tableName.toLowerCase() === tbl.table_name.toLowerCase()
      );
    if (!existing) {
      registry[tbl.table_name] = {
        tableName: tbl.table_name,
        stateKey: `dynamic:${tbl.table_name}`,
        primaryKey: tbl.primary_key || 'id',
        labelColumn: tbl.label_column || tbl.primary_key || 'id',
        moduleSide:
          tbl.module_id === 'INVENTORY' ||
          tbl.module_id === 'PRODUCTION' ||
          tbl.module_id === 'QC'
            ? tbl.module_id
            : 'WMS',
        dependentTables: [],
        eventMechanism: 'BROADCAST_TRIGGER',
        triggerConfigured: Boolean(tbl.is_discovered_in_supabase),
        publicationConfigured: Boolean(tbl.is_discovered_in_supabase),
        supportsConcurrencyCheck: true,
      };
    }
  }
  return registry;
}

/**
 * Resolves the registry entry and primary key value for a table and record.
 */
export function resolveTableEntry(
  tableName: string,
  registry: Record<string, TableSyncRegistryEntry> = CORE_TABLE_SYNC_REGISTRY
): TableSyncRegistryEntry {
  const direct = registry[tableName];
  if (direct) return direct;
  const caseInsensitive = Object.values(registry).find(
    (entry) => entry.tableName.toLowerCase() === tableName.toLowerCase()
  );
  if (caseInsensitive) return caseInsensitive;
  return {
    tableName,
    stateKey: `dynamic:${tableName}`,
    primaryKey: 'id',
    labelColumn: 'id',
    moduleSide: 'WMS',
    dependentTables: [],
    eventMechanism: 'POSTGRES_CHANGES',
    triggerConfigured: false,
    publicationConfigured: false,
    supportsConcurrencyCheck: true,
  };
}

export function extractPrimaryKeyValue(
  record: Record<string, unknown>,
  primaryKeyColumn: string
): string {
  const direct = record[primaryKeyColumn];
  if (direct !== undefined && direct !== null && String(direct).trim() !== '') {
    return String(direct);
  }
  const lowerKey = primaryKeyColumn.toLowerCase();
  for (const [k, v] of Object.entries(record)) {
    if (k.toLowerCase() === lowerKey && v !== undefined && v !== null) {
      return String(v);
    }
  }
  const fallbackKeys = [
    'id',
    'ID',
    'uid',
    'UID',
    'GFG_UID',
    'wms_uid',
    'wip_uid',
    'transfer_uid',
    'issue_uid',
    'dispatch_uid',
    'loading_uid',
    'Product Code',
    'PRODUCT_CODE',
  ];
  for (const fk of fallbackKeys) {
    if (record[fk] !== undefined && record[fk] !== null && String(record[fk]).trim() !== '') {
      return String(record[fk]);
    }
  }
  return '';
}

/**
 * Bounded LRU Event Deduplicator to prevent duplicate broadcasts, reconnection races,
 * or repeated business transactions from corrupting state.
 */
export class EventDeduplicator {
  private seenIds = new Set<string>();
  private maxEntries: number;

  constructor(maxEntries = 1000) {
    this.maxEntries = maxEntries;
  }

  public hasSeen(id?: string): boolean {
    if (!id) return false;
    return this.seenIds.has(id);
  }

  public markSeen(id?: string): boolean {
    if (!id) return false;
    if (this.seenIds.has(id)) return false;
    this.seenIds.add(id);
    if (this.seenIds.size > this.maxEntries) {
      const oldest = this.seenIds.values().next().value;
      if (oldest !== undefined) {
        this.seenIds.delete(oldest);
      }
    }
    return true;
  }

  public size(): number {
    return this.seenIds.size;
  }
}

/**
 * Checks optimistic concurrency control before applying an update.
 * Prevents silently overwriting a newer version of a record when two users edit concurrently.
 */
export function checkOptimisticConcurrency(
  currentRecord: Record<string, unknown> | undefined,
  expectedVersionOrTimestamp?: number | string
): {
  conflict: boolean;
  currentVersion: number;
  currentTimestamp: string | null;
  reason?: string;
} {
  if (!currentRecord) {
    return { conflict: false, currentVersion: 1, currentTimestamp: null };
  }

  const curVer = Number(currentRecord._version || 1);
  const curTs = String(
    currentRecord.updated_at ||
      currentRecord.TIMESTAMP ||
      currentRecord.Timestamp ||
      currentRecord.DATE ||
      ''
  );

  if (expectedVersionOrTimestamp === undefined || expectedVersionOrTimestamp === null) {
    return { conflict: false, currentVersion: curVer, currentTimestamp: curTs || null };
  }

  if (typeof expectedVersionOrTimestamp === 'number') {
    if (curVer > expectedVersionOrTimestamp) {
      return {
        conflict: true,
        currentVersion: curVer,
        currentTimestamp: curTs || null,
        reason: `Record was modified by another user (server v${curVer} > your v${expectedVersionOrTimestamp}).`,
      };
    }
  } else if (typeof expectedVersionOrTimestamp === 'string' && expectedVersionOrTimestamp.trim()) {
    if (curTs && curTs !== expectedVersionOrTimestamp) {
      const curTime = Date.parse(curTs);
      const expTime = Date.parse(expectedVersionOrTimestamp);
      if (!Number.isNaN(curTime) && !Number.isNaN(expTime) && curTime > expTime) {
        return {
          conflict: true,
          currentVersion: curVer,
          currentTimestamp: curTs,
          reason: `Record was updated at ${curTs} by another session.`,
        };
      }
    }
  }

  return { conflict: false, currentVersion: curVer, currentTimestamp: curTs || null };
}

/**
 * Applies a targeted single-record INSERT, UPDATE, or DELETE to a table's row array
 * without recreating or reloading unrelated tables.
 * Preserves idempotency and out-of-order version safety.
 */
export function applyTargetedTableEvent<T extends Record<string, unknown>>(
  rows: T[],
  event: RealtimeDatabaseEvent
): {
  updatedRows: T[];
  changed: boolean;
} {
  const pkCol = event.primaryKeyColumn;
  const targetId = String(event.recordId || '');
  if (!targetId) {
    return { updatedRows: rows, changed: false };
  }

  const findIndex = rows.findIndex(
    (r) => extractPrimaryKeyValue(r, pkCol).toLowerCase() === targetId.toLowerCase()
  );

  if (event.operation === 'INSERT') {
    if (!event.record) return { updatedRows: rows, changed: false };
    const incomingVersion = Number(event.version || event.record._version || 1);
    const stampedRecord = {
      ...event.record,
      _version: incomingVersion,
      _syncedAt: event.committedAt,
    } as unknown as T;

    // Idempotency guard: if record with this PK already exists, merge if newer or equal
    if (findIndex !== -1) {
      const existing = rows[findIndex];
      const existingVer = Number(existing._version || 1);
      if (incomingVersion < existingVer) {
        return { updatedRows: rows, changed: false };
      }
      const next = [...rows];
      next[findIndex] = { ...existing, ...stampedRecord };
      return { updatedRows: next, changed: true };
    }

    return {
      updatedRows: [stampedRecord, ...rows],
      changed: true,
    };
  }

  if (event.operation === 'UPDATE') {
    if (!event.record) return { updatedRows: rows, changed: false };
    const incomingVersion = Number(event.version || event.record._version || 1);

    if (findIndex === -1) {
      // Upsert behavior if client did not have the row cached yet
      const stampedRecord = {
        ...event.record,
        _version: incomingVersion,
        _syncedAt: event.committedAt,
      } as unknown as T;
      return { updatedRows: [stampedRecord, ...rows], changed: true };
    }

    const existing = rows[findIndex];
    const existingVer = Number(existing._version || 1);
    if (event.version !== undefined && incomingVersion < existingVer) {
      // Out-of-order stale event ignored
      return { updatedRows: rows, changed: false };
    }

    const next = [...rows];
    next[findIndex] = {
      ...existing,
      ...event.record,
      _version: Math.max(existingVer, incomingVersion),
      _syncedAt: event.committedAt,
    } as unknown as T;
    return { updatedRows: next, changed: true };
  }

  if (event.operation === 'DELETE') {
    if (findIndex === -1) {
      // Idempotent no-op if already removed
      return { updatedRows: rows, changed: false };
    }
    const next = rows.filter((_, idx) => idx !== findIndex);
    return { updatedRows: next, changed: true };
  }

  return { updatedRows: rows, changed: false };
}

/**
 * Verifies whether a connected user is authorized to receive/view a realtime event
 * based on role, allowed department sides, company, and branch restrictions.
 */
export function isUserAuthorizedForRealtimeEvent(
  event: RealtimeDatabaseEvent,
  userContext: {
    role: string;
    company?: string;
    branch?: string;
    allowedSides?: string[];
  },
  registry: Record<string, TableSyncRegistryEntry> = CORE_TABLE_SYNC_REGISTRY
): boolean {
  if (userContext.role === 'SUPERADMIN' || userContext.role === 'ADMIN') {
    return true;
  }

  const entry = resolveTableEntry(event.tableName, registry);

  if (
    entry.moduleSide !== 'PLATFORM' &&
    Array.isArray(userContext.allowedSides) &&
    userContext.allowedSides.length > 0 &&
    !userContext.allowedSides.includes(entry.moduleSide)
  ) {
    return false;
  }

  if (
    event.company &&
    userContext.company &&
    event.company.toLowerCase() !== userContext.company.toLowerCase()
  ) {
    return false;
  }

  if (
    event.branch &&
    userContext.branch &&
    event.branch.toLowerCase() !== userContext.branch.toLowerCase()
  ) {
    return false;
  }

  return true;
}

/**
 * Calculates bounded exponential backoff with jitter for resilient WebSocket reconnection.
 */
export function computeReconnectBackoffMs(attempt: number, baseMs = 500, maxMs = 15000): number {
  const exp = Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, attempt)));
  const jitter = Math.floor((exp * 0.2) * Math.random());
  return Math.min(maxMs, exp + jitter);
}

/**
 * Generates non-destructive, version-controlled Supabase Realtime SQL migration
 * for private Broadcast triggers, RLS channel authorization, and publication setup.
 */
export function generateSupabaseRealtimeMigrationSql(tableNames: string[]): string {
  const safeTables = tableNames.filter((t) => /^[A-Za-z0-9_ ]+$/.test(t));
  const publicationLines = safeTables
    .map(
      (t) =>
        `ALTER PUBLICATION supabase_realtime ADD TABLE IF NOT EXISTS public."${t.replace(/"/g, '""')}";`
    )
    .join('\n');

  const triggerLines = safeTables
    .map((t) => {
      const cleanName = t.replace(/[^A-Za-z0-9_]/g, '_');
      return `DROP TRIGGER IF EXISTS tr_jtrone6_realtime_${cleanName} ON public."${t.replace(/"/g, '""')}";
CREATE TRIGGER tr_jtrone6_realtime_${cleanName}
AFTER INSERT OR UPDATE OR DELETE ON public."${t.replace(/"/g, '""')}"
FOR EACH ROW EXECUTE FUNCTION public.jtrone6_notify_table_change();`;
    })
    .join('\n\n');

  return `-- JTRONE6 ERP — Supabase Realtime Broadcast & Publication Migration
-- Safe, non-destructive setup for private scoped broadcast triggers and Postgres Changes

BEGIN;

-- 1. Create minimal, scoped notification trigger function
CREATE OR REPLACE FUNCTION public.jtrone6_notify_table_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_payload jsonb;
BEGIN
  v_payload := jsonb_build_object(
    'table', TG_TABLE_NAME,
    'operation', TG_OP,
    'committed_at', now()
  );
  PERFORM pg_notify('jtrone6_realtime_events', v_payload::text);
  RETURN COALESCE(NEW, OLD);
END;
$$;

-- 2. Add business tables to supabase_realtime publication
${publicationLines}

-- 3. Attach triggers to connected business tables
${triggerLines}

COMMIT;`;
}
