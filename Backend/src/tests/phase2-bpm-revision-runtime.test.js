/**
 * ============================================================================
 * PATH       : Backend/src/tests/phase2-bpm-revision-runtime.test.js
 * DATETIME   : 2026-12-29T17:30:00+07:00
 * VERSION    : 1.0.0-PHASE2-RUNTIME-TESTS
 * DESCRIPTION: Runtime regression tests cho toàn bộ Phase 2 BPM revision loops:
 *              CODE-GAP-08, CODE-GAP-09, CODE-GAP-13, CODE-GAP-14, CODE-GAP-16.
 * CHANGELOGS :
 *   - 2026-12-29 (v1.0.0): Khởi tạo bộ test runtime cho Phase 2 (Tuân thủ QX Q1-Q4).
 * ============================================================================
 */

'use strict';

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/test_db';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'phase2_runtime_test_jwt_secret_minimum_32_chars_ok';
process.env.BREVO_API_KEY = process.env.BREVO_API_KEY || 'test-brevo-key';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const SRC = path.resolve(__dirname, '..');

test('CODE-GAP-09: mfoPlanProcess entryCondition Fail-Closed on empty RETURN_FOR_REVISION & missing requester_item_replies', async () => {
  const def = require(path.join(SRC, 'modules/mfo/definitions/mfoPlanProcess.definition.js'));

  await assert.rejects(
    () => def.entryCondition({ action: 'RETURN_FOR_REVISION', payload: { reason: '', note: '', review_scs: [] }, instance: {} }),
    (err) => err && err.statusCode === 422
  );

  await def.entryCondition({
    action: 'RETURN_FOR_REVISION',
    payload: { review_scs: [{ item_id: 'L1', depth: 1, decision: 'REJECT', admin_note: 'Thiếu năm sinh' }] },
    instance: {},
  });

  const needsRevInstance = {
    status: 'NEEDS_REVISION',
    target_id: 'm-1',
    payload: {
      lot_mode: 'ANCHORED',
      total_depth: 2,
      submission_history: [
        { review_scs: [{ item_id: 'L1', depth: 1, decision: 'REJECT', admin_note: 'Thiếu năm sinh' }] },
      ],
    },
  };
  await assert.rejects(
    () => def.entryCondition({ action: 'SUBMIT', payload: { lot_mode: 'ANCHORED', target_member_id: 'm-1', requester_item_replies: {} }, instance: needsRevInstance }),
    (err) => err && err.statusCode === 422
  );

  await def.entryCondition({
    action: 'SUBMIT',
    payload: {
      lot_mode: 'ANCHORED',
      target_member_id: 'm-1',
      requester_item_replies: { L1: 'Đã bổ sung năm sinh 1950' },
    },
    instance: needsRevInstance,
  });
});

test('CODE-GAP-09: mfoResultProcess entryCondition Fail-Closed on Gate 2 RETURN_FOR_REVISION & missing requester_item_replies', async () => {
  const def = require(path.join(SRC, 'modules/mfo/definitions/mfoResultProcess.definition.js'));

  const baseInstance = {
    status: 'UNDER_REVIEW',
    payload: { plan_ok: true, lot_mode: 'ANCHORED', nodes: [] },
  };

  await assert.rejects(
    () => def.entryCondition({ action: 'RETURN_FOR_REVISION', payload: { reason: '   ', review_scs: [] }, instance: baseInstance }),
    (err) => err && err.statusCode === 422
  );

  await def.entryCondition({
    action: 'RETURN_FOR_REVISION',
    payload: { review_scs: [{ item_id: 'C2', depth: 2, decision: 'REJECT', admin_note: 'Sai giới tính' }] },
    instance: baseInstance,
  });

  const needsRevResInstance = {
    status: 'NEEDS_REVISION',
    payload: {
      plan_ok: true,
      lot_mode: 'ANCHORED',
      nodes: [],
      submission_history: [
        { review_scs: [{ item_id: 'C2', depth: 2, decision: 'REJECT', admin_note: 'Sai giới tính' }] },
      ],
    },
  };
  await assert.rejects(
    () => def.entryCondition({ action: 'SUBMIT', payload: { requester_item_replies: {} }, instance: needsRevResInstance }),
    (err) => err && err.statusCode === 422
  );
});

test('CODE-GAP-13: nopRevisionExpire.worker transitions >72h NEEDS_REVISION to SOFT_REJECTED, writes BPL & emits via Orchestrator idempotently', async () => {
  const worker = require(path.join(SRC, 'workers/nopRevisionExpire.worker.js'));
  const now = new Date('2026-12-29T12:00:00Z');
  const overdueCase = {
    id: 'case-72h-1',
    user_id: 'user-1',
    tenant_id: 'tenant-1',
    status: 'NEEDS_REVISION',
    correlation_id: 'case-corr-72h',
    updated_at: new Date('2026-12-25T00:00:00Z'),
    metadata: { revision_deadline_at: '2026-12-28T11:59:59Z' },
  };
  const freshCase = {
    id: 'case-fresh-1',
    user_id: 'user-2',
    tenant_id: 'tenant-1',
    status: 'NEEDS_REVISION',
    updated_at: new Date('2026-12-29T10:00:00Z'),
    metadata: { revision_deadline_at: '2027-01-01T10:00:00Z' },
  };

  assert.equal(worker.isCaseOverdueForRevision(overdueCase, now.getTime()), true);
  assert.equal(worker.isCaseOverdueForRevision(freshCase, now.getTime()), false);

  const bplCalls = [];
  const emitted = [];
  let updatedData = null;
  let callCount = 0;

  const mockPrisma = {
    onboarding_cases: {
      findMany: async () => [overdueCase, freshCase],
    },
    $transaction: async (fn) => {
      const tx = {
        onboarding_cases: {
          updateMany: async ({ data }) => {
            callCount += 1;
            if (callCount > 1) return { count: 0 };
            updatedData = data;
            return { count: 1 };
          },
        },
      };
      return fn(tx);
    },
  };

  const out1 = await worker.runOnce({
    now,
    prismaClient: mockPrisma,
    writeBplFn: async (args) => { bplCalls.push(args); return { id: 'bpl-1' }; },
    emitFn: async (ev, payload, meta) => { emitted.push({ ev, payload, meta }); return { ok: true }; },
  });

  assert.equal(out1.claimed, 1);
  assert.equal(out1.results[0].ok, true);
  assert.equal(out1.results[0].status, 'SOFT_REJECTED');
  assert.equal(updatedData.status, 'REJECTED');
  assert.equal(updatedData.metadata.rejection_kind, 'SOFT_REJECTED');
  assert.equal(updatedData.metadata.soft_rejected, true);
  assert.equal(bplCalls.length, 1);
  assert.equal(bplCalls[0].action, 'NOP_REVISION_SLA_72H_SOFT_REJECTED');
  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].ev, 'ONBOARDING_REJECTED');
  assert.equal(emitted[0].payload.metadata.rejection_kind, 'SOFT_REJECTED');

  const out2 = await worker.expireRevisionCase(overdueCase, {
    now,
    prismaClient: mockPrisma,
    writeBplFn: async (args) => { bplCalls.push(args); },
    emitFn: async (ev, payload) => { emitted.push({ ev, payload }); },
  });
  assert.equal(out2.ok, false);
  assert.equal(out2.reason, 'ALREADY_CHANGED');
  assert.equal(bplCalls.length, 1);
  assert.equal(emitted.length, 1);
});

test('CODE-GAP-16: provisional-tree.service supports NEEDS_REVISION transition & resubmit from NEEDS_REVISION', async () => {
  const prismaPath = require.resolve(path.join(SRC, 'lib/prisma.js'));
  const origPrisma = require(prismaPath);

  let currentStatus = 'SUBMITTED_GATE1';
  const auditLogs = [];

  const mockWithTx = async (_ctx, fn) => {
        const tx = {
          provisional_trees: {
            findFirst: async () => ({
              id: 'pt-1',
              code: 'PT-001',
              tenant_id: 't-1',
              created_by_user_id: 'u-owner',
              status: currentStatus,
              review_note: null,
              _count: { nodes: 2 },
            }),
            update: async ({ data }) => {
              currentStatus = data.status;
              return { id: 'pt-1', code: 'PT-001', ...data };
            },
          },
          users: { findFirst: async () => ({ id: 'u-owner', role: 'USER', status: 'DA_DUYET' }) },
          user_member_links: { findFirst: async () => ({ id: 'uml-1', user_id: 'u-owner', tenant_id: 't-1', member_id: 'm-1', role_in_tenant: 'USER', status: 'DA_DUYET' }) },
          member_offices: { findMany: async () => [] },
          branches: { findMany: async () => [] },
          profile_edit_grants: { findMany: async () => [] },
          audit_logs: {
            create: async ({ data }) => {
              auditLogs.push(data);
              return data;
            },
          },
        };
        return fn(tx);
  };
  require.cache[prismaPath].exports = {
    ...origPrisma,
    withTransaction: mockWithTx,
    prisma: {
      ...origPrisma.prisma,
      withTransaction: mockWithTx,
    },
  };

  try {
    delete require.cache[require.resolve(path.join(SRC, 'modules/mfo/provisional-tree.service.js'))];
    const ptSvc = require(path.join(SRC, 'modules/mfo/provisional-tree.service.js'));

    await assert.rejects(
      () => ptSvc.returnProvisionalTreeForRevision('t-1', 'u-admin', 'pt-1', { reason: '' }),
      (err) => err && (err.code === 'ERR_VALIDATION_FAILED' || err.statusCode === 422 || err.status === 422)
    );

    const returned = await ptSvc.returnProvisionalTreeForRevision('t-1', 'u-admin', 'pt-1', {
      reason: 'Bổ sung năm sinh cụ tổ',
    });
    assert.equal(returned.status, 'NEEDS_REVISION');
    assert.equal(returned.review_note, 'Bổ sung năm sinh cụ tổ');
    assert.equal(auditLogs.length, 1);

    const resubmitted = await ptSvc.submitProvisionalTreeGate1('t-1', 'u-owner', 'pt-1');
    assert.equal(resubmitted.status, 'SUBMITTED_GATE1');
  } finally {
    require.cache[prismaPath].exports = origPrisma;
    delete require.cache[require.resolve(path.join(SRC, 'modules/mfo/provisional-tree.service.js'))];
  }
});
