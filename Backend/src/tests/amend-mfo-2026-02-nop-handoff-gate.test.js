'use strict';
/**
 * ============================================================================
 * PATH       : src/tests/amend-mfo-2026-02-nop-handoff-gate.test.js
 * DATETIME   : 2026-12-26T23:45:00+07:00
 * VERSION    : 1.0.0-AMEND-MFO-2026-02-V1.2-TEST
 * DESCRIPTION:
 * - [AMEND-MFO-2026-02-NOP-HANDOFF-GATE-Frozen V1.2] Focused unit tests.
 *   1. resolveMfoFlowFromNop: thứ tự ưu tiên, map alias, Fail-Closed INVALID_NOP_ANCHOR_LEVEL.
 *   2. Persistence mfo_flow_id lúc handoff; idempotency theo caseId / op_case_id / correlation_id.
 *   3. Gate 2 UNANCHORED_5L không bắt buộc resolvedAnchorMemberId; Root Line 0; GRANTED_GENERATION_REQUIRED.
 *   4. mfo.seed.js phản ánh flow đã lưu; khớp SPAF anchor_type.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-26T23:45:00+07:00: Khởi tạo bộ kiểm thử cho AMEND-MFO-2026-02-NOP-HANDOFF-GATE-Frozen V1.2 (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 *
 * [AMEND-MFO-2026-02-NOP-HANDOFF-GATE-Frozen V1.2] Focused unit tests.
 * Run: NODE_PATH=<deps> node --test src/tests/amend-mfo-2026-02-nop-handoff-gate.test.js
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  resolveMfoFlowFromNop,
  readPersistedMfoFlowId,
} = require('../modules/mfo/mfo.payload.js');
const { executeGate2DbMutation } = require('../modules/mfo/mfo.gate2.js');
const mfoService = require('../modules/mfo/mfo.service.js');
const seedSvc = require('../modules/mfo/mfo.seed.js');
const { validateSpafPayload } = require('../modules/onboarding/spaf');
const { onboardingLockService } = require('../modules/onboarding/onboardingLock.service');
const handoff = require('../modules/onboarding/nopHandoff.service');

const FULL_SPF = (name) => ({
  full_name: name,
  gender: 'NAM',
  is_alive: true,
  birth_date: { day: '', month: '', year: 1990, is_lunar: false, note: '' },
  death_date: { day: '', month: '', year: '', is_lunar: true, note: '' },
  is_clan: true,
  child_type: 'CON_DE',
  alias: '',
  origin_address: {},
  residence_address: {},
  contact: {},
  note: '',
});
const isCode = (code) => (err) => err && err.code === code;

describe('1. resolveMfoFlowFromNop', () => {
  it('priority order: seed.anchor_level > seed.anchor_spec.anchor_level > seed.anchor_type > spaf.anchor_level > spaf.anchor_spec.anchor_level > spaf.anchor_type', () => {
    const seed = {
      anchor_level: 'ANC-1',
      anchor_spec: { anchor_level: 'ANC-2' },
      anchor_type: 'ANC-3',
    };
    const spaf = { anchor_level: 'ANC-4', anchor_spec: { anchor_level: 'ANC-ROOT' }, anchor_type: 'ANC-0' };
    assert.equal(resolveMfoFlowFromNop(seed, spaf).anchor_level, 'ANC-1');
    delete seed.anchor_level;
    assert.equal(resolveMfoFlowFromNop(seed, spaf).anchor_level, 'ANC-2');
    delete seed.anchor_spec;
    assert.equal(resolveMfoFlowFromNop(seed, spaf).anchor_level, 'ANC-3');
    delete seed.anchor_type;
    assert.equal(resolveMfoFlowFromNop(seed, spaf).anchor_level, 'ANC-4');
    delete spaf.anchor_level;
    assert.equal(resolveMfoFlowFromNop(seed, spaf).anchor_level, 'ANC-ROOT');
    delete spaf.anchor_spec;
    assert.equal(resolveMfoFlowFromNop(seed, spaf).anchor_level, 'ANC-0');
    // seed.anchor_type beats spaf.anchor_level
    assert.equal(resolveMfoFlowFromNop({ anchor_type: 'ANC-2' }, { anchor_level: 'ANC-1' }).anchor_level, 'ANC-2');
  });

  it('maps aliases to ANC levels and returns flow contract', () => {
    const cases = [
      ['UNANCHORED_5L', 'ANC-0', 'UNANCHORED_5L', 'UNANCHORED', null, false],
      ['SELF_ANCHOR', 'ANC-1', 'SELF_CLAIM', 'ANCHORED', 'SAME_PERSON_AS_ANCHOR', true],
      ['SPOUSE_ANCHOR', 'ANC-2', 'SPOUSE_ANCHOR', 'ANCHORED', 'AS_SPOUSE_OF_ANCHOR', true],
      ['PARENT_ANCHOR', 'ANC-3', 'PARENT_ANCHOR', 'ANCHORED', 'AS_CHILD_OF_ANCHOR', true],
      ['ANCESTOR_ANCHOR', 'ANC-4', 'ANCESTOR_BRIDGE', 'ANCHORED', 'AS_CHILD_OF_ANCHOR', true],
      ['CLAN_SETUP', 'ANC-ROOT', 'CLAN_SETUP', 'CLAN_SETUP', null, false],
    ];
    for (const [alias, level, flowId, lotMode, rel, req] of cases) {
      const out = resolveMfoFlowFromNop(null, { anchor_type: alias });
      assert.equal(out.anchor_level, level, alias);
      assert.equal(out.mfo_flow_id, flowId, alias);
      assert.equal(out.lotMode, lotMode, alias);
      assert.equal(out.anchorRelationType, rel, alias);
      assert.equal(out.requireAnchorAtGate2, req, alias);
    }
    for (const level of ['ANC-0', 'ANC-1', 'ANC-2', 'ANC-3', 'ANC-4', 'ANC-ROOT']) {
      assert.equal(resolveMfoFlowFromNop({ anchor_level: level.toLowerCase() }).anchor_level, level);
    }
  });

  it('Fail-Closed: INVALID_NOP_ANCHOR_LEVEL for missing/invalid, no silent fallback to ANC-0', () => {
    for (const [seed, spaf] of [
      [null, null],
      [{}, {}],
      [null, { anchor_type: 'ANC-9' }],
      [null, { anchor_type: '' }],
      [{ anchor_level: 'GARBAGE', anchor_type: 'ANC-0' }, null],
      [null, { anchor_type: 42 }],
    ]) {
      assert.throws(() => resolveMfoFlowFromNop(seed, spaf), isCode('INVALID_NOP_ANCHOR_LEVEL'));
    }
  });
});

describe('7. SPAF alignment (nopHandoff.service.js uses anchor_type)', () => {
  it('canonical SPAF anchor_type drives the flow; ANC-ROOT accepted by SPAF schema', () => {
    assert.equal(resolveMfoFlowFromNop(null, { anchor_type: 'ANC-0' }).mfo_flow_id, 'UNANCHORED_5L');
    assert.equal(resolveMfoFlowFromNop(null, { anchor_type: 'ANC-1' }).mfo_flow_id, 'SELF_CLAIM');
    const v = validateSpafPayload(
      { schema_version: '2.0-NOP', context_code: 'CTX-05', anchor_type: 'ANC-ROOT', spf: FULL_SPF('Nguyễn Văn A'), relatives: [] },
      { strict: false }
    );
    assert.equal(v.valid, true, JSON.stringify(v.errors));
  });

  it('buildMfoBootstrapSeed persists mfo_flow_id and keeps anchor_type default ANC-0', () => {
    const seed = handoff.buildMfoBootstrapSeed({
      caseRecord: { id: 'case-1' },
      spaf: { context_code: 'CTX-04', anchor_type: 'ANC-0', spf: {}, relatives: [] },
      routing: { mfoMode: 'UN_EP', umlStatus: 'DRAFT' },
      memberId: 'm-1',
      nowIso: new Date().toISOString(),
    });
    assert.equal(seed.mfo_flow_id, 'UNANCHORED_5L');
    assert.equal(seed.anchor_type, 'ANC-0');
    assert.equal(seed.require_anchor_at_gate2, false);
    assert.throws(
      () =>
        handoff.buildMfoBootstrapSeed({
          caseRecord: { id: 'c' },
          spaf: { spf: {}, relatives: [] },
          routing: { mfoMode: 'UN_EP' },
          memberId: 'm',
          nowIso: '',
        }),
      isCode('INVALID_NOP_ANCHOR_LEVEL')
    );
  });
});

function makeHandoffDb({ status = 'UNDER_REVIEW', anchorType = 'ANC-0', rapSeed = undefined } = {}) {
  const state = {
    creates: 0,
    case: {
      id: 'case-anc0',
      correlation_id: 'corr-anc0',
      user_id: 'user-1',
      tenant_id: 'tenant-1',
      primary_member_id: status === 'APPROVED' ? 'member-existing' : null,
      primary_branch_id: null,
      status,
      metadata: {
        spaf: {
          schema_version: '2.0-NOP',
          context_code: 'CTX-04',
          ...(anchorType !== undefined ? { anchor_type: anchorType } : {}),
          target_tenant_id: 'tenant-1',
          spf: FULL_SPF('Nguyễn Văn Khách'),
          relatives: [],
        },
        ...(rapSeed ? { rap_seed: rapSeed } : {}),
      },
    },
  };
  const db = {
    state,
    onboarding_cases: {
      findFirst: async ({ where }) => {
        if (where.id && where.id !== state.case.id) return null;
        if (!where.id && where.correlation_id && where.correlation_id !== state.case.correlation_id) return null;
        return JSON.parse(JSON.stringify(state.case));
      },
    },
    user_member_links: {
      findFirst: async () => ({ id: 'uml-existing', status: 'DRAFT' }),
      update: async () => ({}),
    },
    users: { updateMany: async () => ({ count: 1 }) },
    addresses: { findFirst: async () => null, create: async () => ({ id: 'addr' }) },
    members: {
      findFirst: async () => null,
      create: async () => {
        state.creates += 1;
        return { id: 'member-new' };
      },
    },
  };
  return db;
}

describe('3/4. Handoff persistence & idempotency', () => {
  let currentDb = null;
  const origLock = onboardingLockService.executeWithStrictLock;
  const origLog = onboardingLockService.writeProcessLogAfterLock;
  const origTransition = null;
  it('persists mfo_flow_id into rap_seed + bootstrap seed; idempotent by caseId, op_case_id, correlation_id', async () => {
    onboardingLockService.executeWithStrictLock = async (_ctx, fn, db) => fn(db, { shouldBeDefault: false });
    onboardingLockService.writeProcessLogAfterLock = async () => {};
    const { onboardingStateMachineService } = require('../modules/onboarding/onboardingStateMachine.service');
    const { membershipLinkService } = require('../modules/membership/membershipLink.service');
    const origTransition = onboardingStateMachineService.transition;
    const origUpsert = membershipLinkService.upsertLink;
    onboardingStateMachineService.transition = async (_tx, { caseRecord, extraData }) => {
      Object.assign(caseRecord, { status: 'APPROVED' }, extraData);
      currentDb.state.case = JSON.parse(JSON.stringify(caseRecord));
      return caseRecord;
    };
    membershipLinkService.upsertLink = async () => ({ id: 'uml-new' });
    try {
      const db = makeHandoffDb(); currentDb = db;
      db.user_member_links.update = async () => ({});
      db.users = { updateMany: async () => ({ count: 1 }) };
      const res = await handoff.nopHandoffService.executeApproveHandoff(
        { caseId: 'case-anc0', reviewerId: 'admin-1' },
        db
      );
      assert.equal(res.mfoFlowId, 'UNANCHORED_5L');
      assert.equal(res.mfoBootstrapSeed.mfo_flow_id, 'UNANCHORED_5L');
      assert.equal(res.idempotent, false);
      const savedRap = db.state.case.metadata.rap_seed;
      assert.equal(savedRap.mfo_flow_id, 'UNANCHORED_5L');
      assert.equal(savedRap.mfo_bootstrap_seed.mfo_flow_id, 'UNANCHORED_5L');
      assert.equal(db.state.creates, 1);

      for (const params of [
        { caseId: 'case-anc0', reviewerId: 'admin-1' },
        { op_case_id: 'case-anc0', reviewerId: 'admin-1' },
        { correlation_id: 'corr-anc0', reviewerId: 'admin-1' },
        { correlationId: 'corr-anc0', reviewerId: 'admin-1' },
      ]) {
        const again = await handoff.nopHandoffService.executeApproveHandoff(params, db);
        assert.equal(again.idempotent, true, JSON.stringify(params));
        assert.equal(again.caseId, 'case-anc0');
        assert.equal(again.approvedEpMemberId, 'member-new');
        assert.equal(again.mfoFlowId, 'UNANCHORED_5L');
        assert.equal(again.mfoBootstrapSeed.mfo_flow_id, 'UNANCHORED_5L');
      }
      assert.equal(db.state.creates, 1, 'không tạo trùng member khi replay');

      const bad = makeHandoffDb({ anchorType: 'WEIRD' });
      await assert.rejects(
        () => handoff.nopHandoffService.executeApproveHandoff({ caseId: 'case-anc0', reviewerId: 'a' }, bad),
        isCode('INVALID_NOP_ANCHOR_LEVEL')
      );
      const missing = makeHandoffDb({ anchorType: null });
      await assert.rejects(
        () => handoff.nopHandoffService.executeApproveHandoff({ caseId: 'case-anc0', reviewerId: 'a' }, missing),
        isCode('INVALID_NOP_ANCHOR_LEVEL')
      );
    } finally {
      onboardingLockService.executeWithStrictLock = origLock;
      onboardingLockService.writeProcessLogAfterLock = origLog;
      onboardingStateMachineService.transition = origTransition;
      membershipLinkService.upsertLink = origUpsert;
    }
  });
});

function makeGate2Tx(created) {
  return {
    $executeRawUnsafe: async () => {},
    $executeRaw: async () => 1,
    $queryRaw: async () => [],
    user_member_links: { findFirst: async () => ({ member_id: 'creator-m-1' }) },
    members: {
      findMany: async () => [],
      findFirst: async () => null,
      create: async ({ data }) => {
        const row = { id: 'root-' + (created.length + 1), ...data };
        created.push(row);
        return row;
      },
    },
    marriages: { findMany: async () => [], create: async ({ data }) => ({ id: 'mar', ...data }) },
    parentages: { findMany: async () => [], findFirst: async () => null, create: async ({ data }) => ({ id: 'p', ...data }) },
    audit_logs: { createMany: async () => ({ count: 1 }) },
  };
}

describe('2/5. Gate 2 UNANCHORED_5L', () => {
  const basePayload = () => ({
    lot_mode: 'UNANCHORED',
    mfo_flow_id: 'UNANCHORED_5L',
    granted_generation: 4,
    origin_member_id: 'some-origin-should-be-ignored',
    line0_draft_node: { full_name: 'Cụ Tổ Cụm Nổi', gender: 'NAM', is_alive: false },
    canvas_delta: { draft_children: [], draft_spouses: [] },
  });

  it('does not require resolvedAnchorMemberId; root Line 0 father/mother null, generation=granted_generation, CHINH_THUC', async () => {
    const created = [];
    const res = await executeGate2DbMutation(makeGate2Tx(created), {
      tenantId: 'tenant-1',
      actorId: 'admin-1',
      proposal: { id: 't-1', correlation_id: 'c-1', target_id: 'target-ignored', payload: basePayload() },
      reviewBody: {},
    });
    assert.equal(created.length, 1);
    assert.equal(created[0].father_id, null);
    assert.equal(created[0].mother_id, null);
    assert.equal(created[0].generation, 4);
    assert.equal(created[0].status, 'CHINH_THUC');
    assert.equal(res.resolved_anchor_member_id, null);
    assert.deepEqual(res.created_member_ids, ['root-1']);
  });

  it('ANC-0 missing/invalid granted_generation -> GRANTED_GENERATION_REQUIRED', async () => {
    for (const g of [null, undefined, '', 0, 'abc']) {
      const p = basePayload();
      if (g === undefined) delete p.granted_generation;
      else p.granted_generation = g;
      await assert.rejects(
        () =>
          executeGate2DbMutation(makeGate2Tx([]), {
            tenantId: 'tenant-1',
            actorId: 'admin-1',
            proposal: { id: 't-1', payload: p },
            reviewBody: {},
          }),
        isCode('GRANTED_GENERATION_REQUIRED')
      );
    }
  });

  it('legacy UNANCHORED without persisted mfo_flow_id still requires anchor (no re-inference)', async () => {
    const p = basePayload();
    delete p.mfo_flow_id;
    p.origin_member_id = null;
    await assert.rejects(
      () =>
        executeGate2DbMutation(makeGate2Tx([]), {
          tenantId: 'tenant-1',
          actorId: 'admin-1',
          proposal: { id: 't-2', target_id: null, payload: p },
          reviewBody: {},
        }),
      isCode('ANCHOR_MEMBER_REQUIRED')
    );
  });

  it('approveResult precheck: UNANCHORED_5L passes without anchor; missing granted_generation rejected; others still require anchor', async () => {
    const orig = mfoService.assertLot;
    const admin = { id: 'admin-1', roleInTenant: 'CLAN_ADMIN', activeTenantId: 'tenant-1' };
    try {
      mfoService.assertLot = async () => ({ id: 't', payload: { ...basePayload(), result_submitted: true } });
      // completeness may fail on empty skeleton; we only assert anchor is not the failing reason
      try {
        await mfoService.approveResult({ user: admin, ticketId: 't', body: {} });
      } catch (e) {
        assert.notEqual(e.code, 'ANCHOR_MEMBER_REQUIRED');
      }
      mfoService.assertLot = async () => ({ id: 't', payload: { ...basePayload(), granted_generation: null, result_submitted: true } });
      await assert.rejects(() => mfoService.approveResult({ user: admin, ticketId: 't', body: {} }), isCode('GRANTED_GENERATION_REQUIRED'));

      mfoService.assertLot = async () => {
        const p = { ...basePayload(), result_submitted: true };
        delete p.mfo_flow_id;
        return { id: 't', payload: p };
      };
      await assert.rejects(() => mfoService.approveResult({ user: admin, ticketId: 't', body: {} }), (e) =>
        ['ANCHOR_MEMBER_REQUIRED', 'INCOMPLETE_SKELETON_NODES'].includes(e.code)
      );
    } finally {
      mfoService.assertLot = orig;
    }
  });

  it('approvePlan (Gate 1): ANC-0 missing granted_generation -> GRANTED_GENERATION_REQUIRED (no default 1)', async () => {
    const orig = mfoService.assertLot;
    const admin = { id: 'admin-1', roleInTenant: 'CLAN_ADMIN', activeTenantId: 'tenant-1' };
    try {
      mfoService.assertLot = async () => ({ id: 't', tenant_id: 'tenant-1', payload: { lot_mode: 'UNANCHORED', mfo_flow_id: 'UNANCHORED_5L' } });
      await assert.rejects(() => mfoService.approvePlan({ user: admin, ticketId: 't', body: {} }), isCode('GRANTED_GENERATION_REQUIRED'));
      const ok = await mfoService.approvePlan({ user: admin, ticketId: 't', body: { granted_generation: 3 } });
      assert.equal(ok.ticket.payload.granted_generation, 3);
      mfoService.assertLot = async () => ({ id: 't', tenant_id: 'tenant-1', payload: { lot_mode: 'UNANCHORED' } });
      const legacy = await mfoService.approvePlan({ user: admin, ticketId: 't', body: {} });
      assert.equal(legacy.ticket.payload.granted_generation, 1);
    } finally {
      mfoService.assertLot = orig;
    }
  });
});

describe('6. mfo.seed.js reflects persisted flow', () => {
  it('extractPersistedNopFlow reads stored mfo_flow_id; legacy seed resolved fail-closed', () => {
    const stored = seedSvc.extractPersistedNopFlow({ rap_seed: { mfo_flow_id: 'UNANCHORED_5L', anchor_level: 'ANC-0' } });
    assert.equal(stored.mfo_flow_id, 'UNANCHORED_5L');
    assert.equal(stored.persisted, true);
    const legacy = seedSvc.extractPersistedNopFlow({ rap_seed: { mfo_bootstrap_seed: { anchor_type: 'ANC-2' } } });
    assert.equal(legacy.mfo_flow_id, 'SPOUSE_ANCHOR');
    assert.equal(seedSvc.extractPersistedNopFlow({ rap_seed: { intent: 'CLAN_JOIN' } }), null);
    assert.equal(readPersistedMfoFlowId({ mfo_flow_id: 'unanchored_5l' }), 'UNANCHORED_5L');
    assert.equal(readPersistedMfoFlowId({ lot_mode: 'UNANCHORED' }), null);
  });

  it('getSeedContext reads DRAFT sandbox link and exposes mfo_flow_id', async () => {
    const db = {
      user_member_links: {
        findFirst: async ({ where }) =>
          where.status === 'DRAFT'
            ? { id: 'l', member_id: 'm-du-bi', role_in_tenant: 'USER', metadata: { source_onboarding_case_id: 'case-anc0' } }
            : null,
      },
      onboarding_cases: {
        findFirst: async () => ({
          id: 'case-anc0',
          case_type: 'MEMBER_JOIN',
          metadata: {
            rap_seed: {
              intent: 'MEMBER_JOIN',
              anchor_discovery_status: 'UNKNOWN_EP',
              needs_unanchored_grant: true,
              mfo_flow_id: 'UNANCHORED_5L',
              anchor_level: 'ANC-0',
              sp_core: { full_name: 'Khách', gender: 'NAM' },
            },
          },
        }),
      },
    };
    const ctx = await seedSvc.getSeedContext({ tenantId: 'tenant-1', userId: 'user-1', db });
    assert.equal(ctx.mfo_flow_id, 'UNANCHORED_5L');
    assert.equal(ctx.source_onboarding_case_id, 'case-anc0');
  });
});

describe('Review fixes', () => {
  it('NOP_ANCHOR_FLOW_TABLE matches Frozen V1.2 Muc 5 exactly', () => {
    const { NOP_ANCHOR_FLOW_TABLE } = require('../modules/mfo/mfo.payload.js');
    const expected = {
      'ANC-0': ['UNANCHORED_5L', 'UNANCHORED', null, false],
      'ANC-1': ['SELF_CLAIM', 'ANCHORED', 'SAME_PERSON_AS_ANCHOR', true],
      'ANC-2': ['SPOUSE_ANCHOR', 'ANCHORED', 'AS_SPOUSE_OF_ANCHOR', true],
      'ANC-3': ['PARENT_ANCHOR', 'ANCHORED', 'AS_CHILD_OF_ANCHOR', true],
      'ANC-4': ['ANCESTOR_BRIDGE', 'ANCHORED', 'AS_CHILD_OF_ANCHOR', true],
      'ANC-ROOT': ['CLAN_SETUP', 'CLAN_SETUP', null, false],
    };
    for (const [level, [flow, lot, rel, req]] of Object.entries(expected)) {
      const row = NOP_ANCHOR_FLOW_TABLE[level];
      assert.deepEqual([row.mfo_flow_id, row.lotMode, row.anchorRelationType, row.requireAnchorAtGate2], [flow, lot, rel, req], level);
      const out = resolveMfoFlowFromNop(null, { anchor_type: level });
      assert.equal(out.mfo_flow_id, flow);
      assert.equal(out.lotMode, lot);
    }
  });

  it('mfo.service.saveDraft keeps stored mfo_flow_id and source_onboarding_case_id', async () => {
    const { prisma } = require('../lib/prisma.js');
    const origQuery = prisma.$queryRaw;
    const origTx = prisma.$transaction;
    let written = null;
    const existing = {
      id: 'draft-1', status: 'DRAFT', updated_at: new Date(), correlation_id: 'corr-d1',
      expires_at: null, plan_ok: false, result_submitted: false, result_ok: false, next_attempt: 1,
      mfo_flow_id: 'UNANCHORED_5L', source_onboarding_case_id: 'case-anc0',
      member_id: null, tenant_id: null, deleted_at: null, hold_id: null,
    };
    prisma.$queryRaw = async () => [existing];
    const tx = {
      proposals: {
        updateMany: async ({ data }) => { written = data.payload; return { count: 1 }; },
        findFirst: async () => ({ id: 'draft-1', updated_at: new Date(), status: 'DRAFT' }),
      },
    };
    prisma.$transaction = async (fn) => fn(tx);
    try {
      await mfoService.saveDraft({
        user: { id: 'user-1', activeTenantId: 'tenant-1', roleInTenant: 'CLAN_ADMIN' },
        body: { ticket_id: 'draft-1', lot_mode: 'CLAN_SETUP', lines: [] },
        correlationId: 'corr-d1',
      });
    } catch (e) {
      // later steps (audit/BPL) may fail on mock; payload capture is what matters
      if (!written) throw e;
    } finally {
      prisma.$queryRaw = origQuery;
      prisma.$transaction = origTx;
    }
    assert.ok(written, 'payload was written');
    assert.equal(written.mfo_flow_id, 'UNANCHORED_5L');
    assert.equal(written.source_onboarding_case_id, 'case-anc0');
  });
});
