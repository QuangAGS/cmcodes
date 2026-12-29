/**
 * ============================================================================
 * PATH       : Backend/src/tests/phase1-alignment-runtime.test.js
 * DATETIME   : 2026-12-29T16:30:00+07:00
 * VERSION    : 1.0.0-PHASE1-RUNTIME-TESTS
 * DESCRIPTION: Runtime regression tests cho toàn bộ Phase 1 alignment:
 *              CODE-GAP-04, CODE-GAP-07, CODE-GAP-10, CODE-GAP-11, CODE-GAP-12, CODE-GAP-15.
 * CHANGELOGS :
 *   - 2026-12-29 (v1.0.0): Khởi tạo bộ test runtime thực thi trực tiếp middleware, routes, CommunicationHook, mfoPlanProcess, legacyToSpafAdapter và mfo.controller (Tuân thủ QX Q1-Q4).
 * ============================================================================
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/test_db';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'phase1_runtime_test_jwt_secret_minimum_32_chars_ok';
process.env.BREVO_API_KEY = process.env.BREVO_API_KEY || 'test-brevo-key';
const SRC = path.resolve(__dirname, '..');

test('CODE-GAP-07: heavyWriteTenantGuard Fail-Closed on missing & mismatched X-Active-Tenant-Id, skips GET', () => {
  const { heavyWriteTenantGuard } = require(path.join(SRC, 'middlewares/heavyWriteTenantGuard.middleware.js'));

  const runGuard = (req) => {
    let nextCalled = false;
    let statusCode = null;
    let body = null;
    heavyWriteTenantGuard(
      req,
      {
        status(code) {
          statusCode = code;
          return {
            json(payload) {
              body = payload;
            },
          };
        },
      },
      () => {
        nextCalled = true;
      }
    );
    return { nextCalled, statusCode, body };
  };

  // GET skipped even without header
  const rGet = runGuard({ method: 'GET', headers: {}, user: { activeTenantId: 'tenant-A' } });
  assert.equal(rGet.nextCalled, true);

  // POST missing header with activeTenantId -> 409 TENANT_CONTEXT_REQUIRED
  const rMissing = runGuard({ method: 'POST', headers: {}, user: { activeTenantId: 'tenant-A' }, correlationId: 'c-1' });
  assert.equal(rMissing.nextCalled, false);
  assert.equal(rMissing.statusCode, 409);
  assert.equal(rMissing.body?.code, 'TENANT_CONTEXT_REQUIRED');

  // POST mismatched header -> 409 TENANT_CONTEXT_MISMATCH
  const rMismatch = runGuard({
    method: 'POST',
    headers: { 'x-active-tenant-id': 'tenant-B' },
    user: { activeTenantId: 'tenant-A' },
    correlationId: 'c-2',
  });
  assert.equal(rMismatch.nextCalled, false);
  assert.equal(rMismatch.statusCode, 409);
  assert.equal(rMismatch.body?.code, 'TENANT_CONTEXT_MISMATCH');

  // POST matched header -> passes
  const rOk = runGuard({
    method: 'POST',
    headers: { 'x-active-tenant-id': 'tenant-A' },
    user: { activeTenantId: 'tenant-A' },
  });
  assert.equal(rOk.nextCalled, true);
});

test('CODE-GAP-07: heavyWriteTenantGuard is mounted on Express heavy-write routes', () => {
  const { heavyWriteTenantGuard } = require(path.join(SRC, 'middlewares/heavyWriteTenantGuard.middleware.js'));
  const routeChecks = [
    { rel: 'modules/mfo/mfo.routes.js', path: '/plans/:id/approve', method: 'post' },
    { rel: 'modules/mfo/mfo.routes.js', path: '/plans/:id/result/approve', method: 'post' },
    { rel: 'modules/mfo/provisional-tree.routes.js', path: '/:id/gate2-commit', method: 'post' },
    { rel: 'modules/auth/auth.routes.js', path: '/process-approval', method: 'post' },
    { rel: 'modules/membership/membership.routes.js', path: '/cases/:caseId/approve', method: 'post' },
    { rel: 'modules/members/member.routes.js', path: '/:memberId/unlink-user', method: 'post' },
    { rel: 'modules/genealogy/entity-resolution.routes.js', path: '/merge', method: 'post' },
  ];

  for (const check of routeChecks) {
    const router = require(path.join(SRC, check.rel));
    const layer = router.stack.find(
      (l) => l.route && l.route.path === check.path && l.route.methods[check.method]
    );
    assert.ok(layer, `Route ${check.method.toUpperCase()} ${check.path} missing in ${check.rel}`);
    const hasGuard = layer.route.stack.some((s) => s.handle === heavyWriteTenantGuard);
    assert.equal(hasGuard, true, `heavyWriteTenantGuard not mounted on ${check.rel} ${check.path}`);
  }
});

test('CODE-GAP-10: CommunicationHook maps RETURN_FOR_REVISION to ONBOARDING_REVISION_REQUESTED (not *_REJECTED) with MFO revision copy', async () => {
  const silentModPath = require.resolve(path.join(SRC, 'modules/notifications/services/silentNotificationEmit.service.js'));
  const origSilent = require(silentModPath);
  const emitted = [];
  require.cache[silentModPath].exports = {
    silentEmit: async (eventName, payload, meta) => {
      emitted.push({ eventName, payload, meta });
      return { ok: true };
    },
  };

  try {
    delete require.cache[require.resolve(path.join(SRC, 'shared/frameworks/srpf/communication/CommunicationHook.js'))];
    const commHook = require(path.join(SRC, 'shared/frameworks/srpf/communication/CommunicationHook.js'));

    assert.equal(commHook.toNotificationEvent('MFO_PLAN_RETURN_FOR_REVISION'), 'ONBOARDING_REVISION_REQUESTED');
    assert.equal(commHook.toNotificationEvent('MFO_RESULT_RETURN_FOR_REVISION'), 'ONBOARDING_REVISION_REQUESTED');
    assert.notEqual(commHook.toNotificationEvent('MFO_PLAN_RETURN_FOR_REVISION'), 'MFO_PLAN_REJECTED');
    assert.notEqual(commHook.toNotificationEvent('MFO_RESULT_RETURN_FOR_REVISION'), 'MFO_RESULT_REJECTED');

    await commHook.emit({
      event: 'MFO_RESULT_RETURN_FOR_REVISION',
      correlationId: 'corr-rev-1',
      instance: {
        id: 'ticket-1',
        user_id: '11111111-1111-1111-1111-111111111111',
        target_name: 'Lô 5L Chi 2',
        status: 'NEEDS_REVISION',
      },
      actorContext: { actor_id: '22222222-2222-2222-2222-222222222222' },
    });

    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].eventName, 'ONBOARDING_REVISION_REQUESTED');
    assert.match(emitted[0].payload.title, /Cửa 2/);
    assert.equal(emitted[0].payload.metadata.target_name, 'Lô 5L Chi 2');
    assert.equal(emitted[0].payload.metadata.srpf_event, 'MFO_RESULT_RETURN_FOR_REVISION');
  } finally {
    require.cache[silentModPath].exports = origSilent;
    delete require.cache[require.resolve(path.join(SRC, 'shared/frameworks/srpf/communication/CommunicationHook.js'))];
  }
});

test('CODE-GAP-15: mfoPlanProcess opens START_REVIEW to ELDER & TRUONG_* roles', () => {
  const def = require(path.join(SRC, 'modules/mfo/definitions/mfoPlanProcess.definition.js'));
  const startRoles = def.contextGuards.START_REVIEW;
  for (const role of ['CLAN_ADMIN', 'SYSTEM_ADMIN', 'ELDER', 'BRANCH_HEAD', 'TRUONG_HO', 'TRUONG_TOC', 'TRUONG_NGANH', 'TRUONG_CHI']) {
    assert.ok(startRoles.includes(role), `START_REVIEW missing role ${role}`);
  }
});

test('CODE-GAP-12: CLAN_SETUP auto-pass Gate 1 writes explicit BPL entry inside tx', async () => {
  const ledgerPath = require.resolve(path.join(SRC, 'modules/mfo/mfo.ledger.js'));
  const prismaPath = require.resolve(path.join(SRC, 'lib/prisma.js'));
  const origLedger = require(ledgerPath);
  const origPrisma = require(prismaPath);

  const bplCalls = [];
  require.cache[ledgerPath].exports = {
    ...origLedger,
    mfoWriteBpl: async (tx, args) => {
      bplCalls.push({ tx, args });
      return { id: 'bpl-1' };
    },
  };
  require.cache[prismaPath].exports = {
    ...origPrisma,
    audit: { create: async () => ({ id: 'audit-1' }) },
  };

  try {
    delete require.cache[require.resolve(path.join(SRC, 'modules/mfo/definitions/mfoPlanProcess.definition.js'))];
    const def = require(path.join(SRC, 'modules/mfo/definitions/mfoPlanProcess.definition.js'));

    const fakeTx = {
      proposals: {
        update: async () => ({ id: 'p-1', status: 'UNDER_REVIEW' }),
      },
    };
    const instance = {
      id: 'p-1',
      tenant_id: 't-1',
      status: 'DRAFT',
      correlation_id: 'case-corr-1',
      payload: { lot_mode: 'CLAN_SETUP', total_depth: 2, nodes: [] },
    };
    await def.sideEffects.PENDING(instance, fakeTx, {
      id: 'u-1',
      activeTenantId: 't-1',
      _payload: { lot_mode: 'CLAN_SETUP', granted_generation: 1 },
    });

    assert.equal(bplCalls.length, 1);
    assert.equal(bplCalls[0].tx, fakeTx);
    assert.equal(bplCalls[0].args.processType, 'MFO_PLAN_APPROVE');
    assert.equal(bplCalls[0].args.payload.action, 'AUTO_PASS_CLAN_SETUP');
    assert.equal(bplCalls[0].args.ticket.status, 'UNDER_REVIEW');
  } finally {
    require.cache[ledgerPath].exports = origLedger;
    require.cache[prismaPath].exports = origPrisma;
    delete require.cache[require.resolve(path.join(SRC, 'modules/mfo/definitions/mfoPlanProcess.definition.js'))];
  }
});

test('CODE-GAP-04: legacyToSpafAdapter does not silently fallback to ANC-0 when anchor is undeclared', () => {
  const { inferLegacyContextAndAnchor } = require(path.join(SRC, 'modules/onboarding/spaf/legacyToSpafAdapter.js'));

  const proxyNoAnchor = inferLegacyContextAndAnchor({ is_proxy: true, case_type: 'MEMBER_JOIN' }, {});
  assert.equal(proxyNoAnchor.context_code, 'CTX-03');
  assert.equal(proxyNoAnchor.anchor_type, null);

  const defaultNoAnchor = inferLegacyContextAndAnchor({ case_type: 'MEMBER_JOIN' }, {});
  assert.equal(defaultNoAnchor.context_code, 'CTX-04');
  assert.equal(defaultNoAnchor.anchor_type, null);

  // Explicit ANC-0 in registration_profile is still respected
  const explicitAnc0 = inferLegacyContextAndAnchor(
    { case_type: 'MEMBER_JOIN' },
    { registration_profile: { anchor_level: 'ANC-0' } }
  );
  assert.equal(explicitAnc0.anchor_type, 'ANC-0');
});

test('CODE-GAP-11: mfo.controller.approvePlan does not silently default granted_generation to 1', async () => {
  const def = require(path.join(SRC, 'modules/mfo/definitions/mfoPlanProcess.definition.js'));
  await assert.rejects(
    () => def.entryCondition({ action: 'APPROVE', payload: { granted_generation: null }, instance: {} }),
    (err) => err && err.statusCode === 422
  );
});
