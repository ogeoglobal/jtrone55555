import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTargetedTableEvent,
  checkOptimisticConcurrency,
  EventDeduplicator,
  isUserAuthorizedForRealtimeEvent,
  buildTableSyncRegistry,
  generateSupabaseRealtimeMigrationSql,
  RealtimeDatabaseEvent,
} from './realtimeSyncEngine';
import { getInitialPlatformMetadata } from './platformMetadata';

describe('RealtimeSyncEngine — Targeted Updates, Concurrency & Security', () => {
  it('applies targeted INSERT idempotently without duplicating existing records', () => {
    const initialRows = [
      { wms_uid: 'WMS-101', PRODUCT_CODE: 'P-100', QTY_IN_STOCK: 50, _version: 1 },
    ];
    const insertEvent: RealtimeDatabaseEvent = {
      eventId: 'EVT-1',
      tableName: 'wms',
      operation: 'INSERT',
      primaryKeyColumn: 'wms_uid',
      recordId: 'WMS-102',
      record: { wms_uid: 'WMS-102', PRODUCT_CODE: 'P-200', QTY_IN_STOCK: 120 },
      version: 1,
      committedAt: '2026-10-26T20:00:00.000Z',
      originClientId: 'client-a',
    };

    const firstApply = applyTargetedTableEvent(initialRows, insertEvent);
    assert.equal(firstApply.changed, true);
    assert.equal(firstApply.updatedRows.length, 2);
    assert.equal(firstApply.updatedRows[0].wms_uid, 'WMS-102');

    // Re-applying same INSERT event is idempotent (does not duplicate row)
    const secondApply = applyTargetedTableEvent(firstApply.updatedRows, insertEvent);
    assert.equal(secondApply.updatedRows.length, 2);
  });

  it('applies targeted UPDATE to a single record and ignores stale out-of-order updates', () => {
    const rows = [
      { GFG_UID: 'GFG-1', Balance_QTY: 100, _version: 2 },
      { GFG_UID: 'GFG-2', Balance_QTY: 250, _version: 1 },
    ];

    const validUpdate: RealtimeDatabaseEvent = {
      eventId: 'EVT-2',
      tableName: 'GFG',
      operation: 'UPDATE',
      primaryKeyColumn: 'GFG_UID',
      recordId: 'GFG-1',
      record: { GFG_UID: 'GFG-1', Balance_QTY: 80 },
      version: 3,
      committedAt: '2026-10-26T20:01:00.000Z',
      originClientId: 'client-b',
    };

    const res1 = applyTargetedTableEvent(rows, validUpdate);
    assert.equal(res1.changed, true);
    assert.equal(res1.updatedRows[0].Balance_QTY, 80);
    assert.equal(res1.updatedRows[0]._version, 3);
    // Unrelated row GFG-2 is untouched
    assert.strictEqual(res1.updatedRows[1], rows[1]);

    // Out-of-order stale event (version 2 < current version 3) must be ignored
    const staleUpdate: RealtimeDatabaseEvent = {
      ...validUpdate,
      eventId: 'EVT-STALE',
      record: { GFG_UID: 'GFG-1', Balance_QTY: 999 },
      version: 2,
    };
    const res2 = applyTargetedTableEvent(res1.updatedRows, staleUpdate);
    assert.equal(res2.changed, false);
    assert.equal(res2.updatedRows[0].Balance_QTY, 80);
  });

  it('applies targeted DELETE idempotently', () => {
    const rows = [
      { transfer_uid: 'XFER-1', Transfer_QTY: 10 },
      { transfer_uid: 'XFER-2', Transfer_QTY: 20 },
    ];
    const delEvent: RealtimeDatabaseEvent = {
      eventId: 'EVT-3',
      tableName: 'BIN_TRANSFER',
      operation: 'DELETE',
      primaryKeyColumn: 'transfer_uid',
      recordId: 'XFER-1',
      committedAt: '2026-10-26T20:02:00.000Z',
      originClientId: 'client-a',
    };

    const afterDel = applyTargetedTableEvent(rows, delEvent);
    assert.equal(afterDel.changed, true);
    assert.equal(afterDel.updatedRows.length, 1);
    assert.equal(afterDel.updatedRows[0].transfer_uid, 'XFER-2');

    // Deleting again is a safe no-op
    const repeatDel = applyTargetedTableEvent(afterDel.updatedRows, delEvent);
    assert.equal(repeatDel.changed, false);
    assert.equal(repeatDel.updatedRows.length, 1);
  });

  it('detects optimistic concurrency conflicts when two users edit the same record', () => {
    const serverRow = {
      ID: 'PROD-100',
      Qty: 500,
      _version: 4,
      Timestamp: '2026-10-26T20:10:00.000Z',
    };

    // User with stale version 3 tries to overwrite version 4
    const conflictCheck = checkOptimisticConcurrency(serverRow, 3);
    assert.equal(conflictCheck.conflict, true);
    assert.equal(conflictCheck.currentVersion, 4);

    // User with current version 4 succeeds
    const validCheck = checkOptimisticConcurrency(serverRow, 4);
    assert.equal(validCheck.conflict, false);
  });

  it('deduplicates events with bounded LRU set', () => {
    const dedup = new EventDeduplicator(3);
    assert.equal(dedup.markSeen('evt-1'), true);
    assert.equal(dedup.markSeen('evt-1'), false);
    assert.equal(dedup.hasSeen('evt-1'), true);

    dedup.markSeen('evt-2');
    dedup.markSeen('evt-3');
    dedup.markSeen('evt-4'); // evicts evt-1
    assert.equal(dedup.size(), 3);
    assert.equal(dedup.hasSeen('evt-1'), false);
    assert.equal(dedup.hasSeen('evt-4'), true);
  });

  it('enforces company, branch, and department side authorization on realtime events', () => {
    const wmsEvent: RealtimeDatabaseEvent = {
      eventId: 'EVT-SEC-1',
      tableName: 'GFG',
      operation: 'UPDATE',
      primaryKeyColumn: 'GFG_UID',
      recordId: 'GFG-10',
      company: 'HOTPACK GLOBAL',
      branch: '15 DXB DIP',
      committedAt: '2026-10-26T20:15:00.000Z',
      originClientId: 'c1',
    };

    // User restricted to QC only cannot receive WMS event
    assert.equal(
      isUserAuthorizedForRealtimeEvent(wmsEvent, {
        role: 'USER',
        company: 'HOTPACK GLOBAL',
        branch: '15 DXB DIP',
        allowedSides: ['QC'],
      }),
      false
    );

    // User from a different branch cannot receive branch-scoped event
    assert.equal(
      isUserAuthorizedForRealtimeEvent(wmsEvent, {
        role: 'USER',
        company: 'HOTPACK GLOBAL',
        branch: '99 OTHER BRANCH',
        allowedSides: ['WMS'],
      }),
      false
    );

    // Authorized WMS user in same company & branch receives the event
    assert.equal(
      isUserAuthorizedForRealtimeEvent(wmsEvent, {
        role: 'USER',
        company: 'HOTPACK GLOBAL',
        branch: '15 DXB DIP',
        allowedSides: ['WMS'],
      }),
      true
    );
  });

  it('registers newly added Studio tables and generates valid Supabase Realtime SQL migrations', () => {
    const meta = getInitialPlatformMetadata();
    meta.app_table_configs.push({
      table_id: 'TBL-CUSTOM-1',
      table_name: 'CUSTOM_AUDIT_LOG',
      display_name: 'Custom Audit Log',
      module_id: 'QC',
      primary_key: 'audit_uid',
      label_column: 'summary',
      is_discovered_in_supabase: true,
      allow_add: true,
      allow_edit: true,
      allow_delete: false,
      updated_at: new Date().toISOString(),
    });

    const reg = buildTableSyncRegistry(meta);
    assert.ok(reg.CUSTOM_AUDIT_LOG);
    assert.equal(reg.CUSTOM_AUDIT_LOG.primaryKey, 'audit_uid');
    assert.equal(reg.CUSTOM_AUDIT_LOG.moduleSide, 'QC');

    const sql = generateSupabaseRealtimeMigrationSql(['GFG', 'CUSTOM_AUDIT_LOG']);
    assert.ok(sql.includes('ALTER PUBLICATION supabase_realtime ADD TABLE'));
    assert.ok(sql.includes('tr_jtrone6_realtime_CUSTOM_AUDIT_LOG'));
  });
});
