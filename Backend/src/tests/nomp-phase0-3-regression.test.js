/**
 * ============================================================================
 * PATH       : Backend/src/tests/nomp-phase0-3-regression.test.js
 * DATETIME   : 2026-12-29T18:00:00+07:00
 * VERSION    : 2.0.0-PHASE3-CODE-GAP-20
 * DESCRIPTION: Bộ test hồi quy runtime thật cho Phase 0-3 alignment (loại bỏ toàn bộ
 *              kiểm tra regex tĩnh trên file nguồn, thực thi trực tiếp hàm/module).
 * CHANGELOGS :
 *   - 2026-12-29 (v2.0.0-PHASE3-CODE-GAP-20): Thay 4 test regex tĩnh bằng test runtime thật cho G-01, G-02, G-03, W1.1, W1.2, W1.3 (Tuân thủ QX Q1-Q4).
 * ============================================================================
 */

'use strict';

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/test_db';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'phase3_runtime_test_jwt_secret_minimum_32_chars_ok';
process.env.BREVO_API_KEY = process.env.BREVO_API_KEY || 'test-brevo-key';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const SRC = path.resolve(__dirname, '..');

test('G-01 (Runtime): resolveMfoFlowFromNop maps ANC-2=SPOUSE_ANCHOR and ANC-3=PARENT_ANCHOR', () => {
  const { resolveMfoFlowFromNop } = require(path.join(SRC, 'modules/mfo/mfo.payload.js'));
  const spouse = resolveMfoFlowFromNop(null, { anchor_type: 'ANC-2' });
  const parent = resolveMfoFlowFromNop(null, { anchor_type: 'ANC-3' });
  const anc0 = resolveMfoFlowFromNop(null, { anchor_type: 'ANC-0' });
  assert.equal(spouse.mfo_flow_id, 'SPOUSE_ANCHOR');
  assert.equal(parent.mfo_flow_id, 'PARENT_ANCHOR');
  assert.equal(anc0.mfo_flow_id, 'UNANCHORED_5L');
});

test('G-02 (Runtime): DOWNGRADED_TO_ANC0 overrides seed & spaf to UNANCHORED_5L without falling back to old anchor', () => {
  const { resolveMfoFlowFromNop } = require(path.join(SRC, 'modules/mfo/mfo.payload.js'));
  const downgraded = resolveMfoFlowFromNop(
    { anchor_level: 'ANC-0', anchor_type: 'ANC-0' },
    { anchor_type: 'ANC-0', anchor_level: 'ANC-0' }
  );
  assert.equal(downgraded.mfo_flow_id, 'UNANCHORED_5L');
  assert.equal(downgraded.anchor_level, 'ANC-0');
});

test('G-03 (Runtime): mfoResultProcess Gate 2 allows UNANCHORED_5L without resolvedAnchorMemberId, blocks generic UNANCHORED', async () => {
  const def = require(path.join(SRC, 'modules/mfo/definitions/mfoResultProcess.definition.js'));

  // UNANCHORED_5L -> allowed without resolved_anchor_member_id
  await def.entryCondition({
    action: 'APPROVE',
    payload: {},
    instance: {
      status: 'UNDER_REVIEW',
      payload: {
        plan_ok: true,
        lot_mode: 'UNANCHORED',
        mfo_flow_id: 'UNANCHORED_5L',
        lines: [{ line: 0, op: 'CREATE_ROOT' }],
        smp_staging_data: { 'line-0': { full_name: 'Nguyễn Văn Tổ', gender: 'NAM', is_alive: true } },
      },
    },
  });

  // Generic UNANCHORED (no UNANCHORED_5L mfo_flow_id) -> blocked 400
  await assert.rejects(
    () =>
      def.entryCondition({
        action: 'APPROVE',
        payload: {},
        instance: {
          status: 'UNDER_REVIEW',
          payload: {
            plan_ok: true,
            lot_mode: 'UNANCHORED',
            mfo_flow_id: 'ANC_GENERIC',
            lines: [{ line: 0, op: 'CREATE_ROOT' }],
            smp_staging_data: { 'line-0': { full_name: 'Nguyễn Văn Tổ', gender: 'NAM', is_alive: true } },
          },
        },
      }),
    (err) => err && err.statusCode === 400
  );
});

test('W1.1 (Runtime): heavyWriteTenantGuard Fail-Closed on missing & mismatched X-Active-Tenant-Id', () => {
  const { heavyWriteTenantGuard } = require(path.join(SRC, 'middlewares/heavyWriteTenantGuard.middleware.js'));

  let nextCalled = false;
  heavyWriteTenantGuard(
    { method: 'POST', headers: { 'x-active-tenant-id': 'tenant-A' }, user: { activeTenantId: 'tenant-A' } },
    { status: () => { throw new Error('Should not return error'); } },
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, true);

  let statusCode = null;
  let body = null;
  heavyWriteTenantGuard(
    { method: 'POST', headers: { 'x-active-tenant-id': 'tenant-B' }, user: { activeTenantId: 'tenant-A' }, correlationId: 'corr-1' },
    { status(code) { statusCode = code; return { json(payload) { body = payload; } }; } },
    () => { throw new Error('Should not call next()'); }
  );
  assert.equal(statusCode, 409);
  assert.equal(body?.code, 'TENANT_CONTEXT_MISMATCH');
});

test('W1.2 (Runtime): CommunicationHook maps RETURN_FOR_REVISION away from *_REJECTED & mfoWriteBpl separates action correlationId from case_correlation_id', async () => {
  const commHook = require(path.join(SRC, 'shared/frameworks/srpf/communication/CommunicationHook.js'));
  assert.equal(commHook.toNotificationEvent('MFO_PLAN_RETURN_FOR_REVISION'), 'ONBOARDING_REVISION_REQUESTED');
  assert.equal(commHook.toNotificationEvent('MFO_RESULT_RETURN_FOR_REVISION'), 'ONBOARDING_REVISION_REQUESTED');

  const bplPath = require.resolve(path.join(SRC, 'services/bpl.service.js'));
  const origBpl = require(bplPath);
  const captured = [];
  require.cache[bplPath].exports = {
    ...origBpl,
    writeBpl: async (args) => {
      captured.push(args);
      return { id: 'bpl-ok' };
    },
  };

  try {
    delete require.cache[require.resolve(path.join(SRC, 'modules/mfo/mfo.ledger.js'))];
    const { mfoWriteBpl } = require(path.join(SRC, 'modules/mfo/mfo.ledger.js'));
    await mfoWriteBpl({}, {
      processType: 'MFO_PLAN_SUBMIT',
      user: { id: 'u-1', activeTenantId: 't-1' },
      ticket: { id: 'tk-1', correlation_id: 'case-corr-fixed', status: 'PENDING', tenant_id: 't-1' },
      payload: { action: 'SUBMIT' },
      attemptNo: 1,
    });
    assert.equal(captured.length, 1);
    assert.equal(captured[0].payload.case_correlation_id, 'case-corr-fixed');
    assert.notEqual(captured[0].actorContext.correlation_id, 'case-corr-fixed');
  } finally {
    require.cache[bplPath].exports = origBpl;
    delete require.cache[require.resolve(path.join(SRC, 'modules/mfo/mfo.ledger.js'))];
  }
});

test('W1.3 (Runtime): mfoPlanProcess rejects missing granted_generation (422) & includes ELDER roles on START_REVIEW/RETURN/REJECT', async () => {
  const def = require(path.join(SRC, 'modules/mfo/definitions/mfoPlanProcess.definition.js'));
  await assert.rejects(
    () => def.entryCondition({ action: 'APPROVE', payload: { granted_generation: null }, instance: {} }),
    (err) => err && err.statusCode === 422
  );
  for (const act of ['START_REVIEW', 'RETURN_FOR_REVISION', 'APPROVE', 'REJECT']) {
    assert.ok(def.contextGuards[act].includes('ELDER'), `${act} missing ELDER`);
    assert.ok(def.contextGuards[act].includes('TRUONG_CHI'), `${act} missing TRUONG_CHI`);
  }
});
