'use strict';
/**
 * ============================================================================
 * PATH       : src/tests/phase0-blockers-runtime.test.js
 * DATETIME   : 2026-12-29T15:30:00+07:00
 * VERSION    : 1.0.0
 * DESCRIPTION: Kiểm thử runtime cho gói vá Phase 0 blockers:
 *   - CODE-GAP-02 (G-02): controller -> service chuyển tiếp anchorResolutionStatus /
 *     approvedAnchorMemberId; approveMultiHomeCase chạy với DOWNGRADED_TO_ANC0 không
 *     ReferenceError, ghi đè anchor_level + anchor_type = ANC-0 (kể cả rap_seed cũ),
 *     lưu mfo_flow_id = UNANCHORED_5L; lỗi handoff rollback (ném lại).
 *   - CODE-GAP-05 (S0.1): provisional-tree.routes.js gắn req.tenantId/req.userId và ALS;
 *     authority-scope.service.js giữ ALS cho truy vấn STRICT_TENANT_MODELS.
 *   - CODE-GAP-06: mfo.controller.js và các điểm còn lại ưu tiên JWT activeTenantId.
 * CHANGELOGS :
 *   - 2026-12-29: Khởi tạo kiểm thử runtime Phase 0 blocker patch (QX Q1-Q4).
 * ============================================================================
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'phase0-blockers-test-secret';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://u:p@127.0.0.1:1/none';

const SRC = path.resolve(__dirname, '..');
const req = (rel) => require(path.join(SRC, rel));

const TENANT_A = '11111111-1111-1111-1111-111111111111';
const TENANT_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const USER = '22222222-2222-2222-2222-222222222222';
const ADMIN = '33333333-3333-3333-3333-333333333333';
const CASE = '44444444-4444-4444-4444-444444444444';

// ---------------------------------------------------------------- CODE-GAP-02
const updates = [];
let handoffUpdateFails = false;

function staleMeta() {
  return {
    rap_seed: { rap_version: '2.1', anchor_level: 'ANC-2', anchor_type: 'SPOUSE_ANCHOR' },
    spaf: { anchor_level: 'ANC-2', anchor_type: 'ANC-2', anchor_spec: { anchor_level: 'ANC-2', anchor_type: 'ANC-2' } },
    registration_profile: { full_name: 'Nguyen Van A', anchor_type: 'ANC-2' },
  };
}

const fakeCase = () => ({
  id: CASE,
  user_id: USER,
  tenant_id: TENANT_A,
  case_type: 'MEMBER_JOIN',
  status: 'SUBMITTED',
  primary_member_id: null,
  correlation_id: 'corr-phase0',
  metadata: staleMeta(),
  users: { id: USER, name: 'Nguyen Van A', phone: null, email: null, role: 'USER', status: 'DA_DUYET', tenant_id: TENANT_B },
  tenants: { id: TENANT_A, name: 'Ho A', status: 'HOAT_DONG', social_configs: {} },
});

const tx = {
  onboarding_cases: {
    findFirst: async () => fakeCase(),
    update: async (args) => {
      if (handoffUpdateFails && args?.data?.metadata?.mfo_flow_id) {
        throw new Error('SIMULATED_DB_WRITE_FAILURE');
      }
      updates.push(args);
      return { id: args.where.id, ...args.data };
    },
  },
  members: {
    create: async ({ data }) => ({ id: 'member-new', ...data }),
    update: async () => ({}),
    findFirst: async () => null,
  },
  user_member_links: { findFirst: async () => null, update: async () => ({}), create: async () => ({}) },
  member_residences: { create: async () => ({}) },
  tenants: { update: async () => ({}), findFirst: async () => null },
  notifications: { create: async () => ({}) },
  users: { update: async () => ({}), findFirst: async () => null },
  audit_logs: { create: async () => ({}) },
};

const prismaLib = req('lib/prisma.js');
prismaLib.basePrisma.onboarding_cases.findFirst = async () => fakeCase();

const lockMod = req('modules/onboarding/onboardingLock.service.js');
lockMod.onboardingLockService.executeWithStrictLock = async (_params, work) => work(tx, { shouldBeDefault: false });
lockMod.onboardingLockService.writeProcessLogAfterLock = async () => {};

const guardMod = req('modules/onboarding/onboardingApprovalGuard.service.js');
guardMod.onboardingApprovalGuardService.verifyReferrerOrRequestRevision = async () => ({ success: true });
guardMod.onboardingApprovalGuardService.throwIfReferrerDeceased = () => {};

const dedupMod = req('modules/onboarding/deduplication.service.js');
dedupMod.assertNoUnconfirmedDuplicate = async () => ({ ok: true });

const linkMod = req('modules/membership/membershipLink.service.js');
linkMod.membershipLinkService.upsertLink = async () => ({ id: 'link-1' });
linkMod.membershipLinkService.revokeGuardianOnEuClaim = async () => {};

const auditMod = req('services/audit.service.js');
for (const k of Object.keys(auditMod)) if (typeof auditMod[k] === 'function') auditMod[k] = async () => {};
if (auditMod.auditService) for (const k of Object.keys(auditMod.auditService)) auditMod.auditService[k] = async () => {};

const membershipService = req('modules/membership/membership.service.js');
const membershipController = req('modules/membership/membership.controller.js');
const authController = req('modules/auth/auth.controller.js');
const authService = req('modules/auth/auth.service.js');

function mockRes() {
  const res = { statusCode: 200, body: null };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  res.set = () => res;
  return res;
}

function lastHandoffMeta() {
  const hit = [...updates].reverse().find((u) => u?.data?.metadata?.mfo_flow_id);
  return hit ? hit.data.metadata : null;
}

test('CODE-GAP-02: membership.controller.approveCase forwards anchorResolutionStatus/approvedAnchorMemberId (camel + snake)', async () => {
  const orig = membershipService.approveMultiHomeCase;
  const seen = [];
  membershipService.approveMultiHomeCase = async (args) => { seen.push(args); return { ok: true }; };
  try {
    await membershipController.approveCase(
      { params: { caseId: CASE }, body: { adminNote: 'ok', anchorResolutionStatus: 'DOWNGRADED_TO_ANC0', approvedAnchorMemberId: 'm-1' }, user: { userId: ADMIN, role: 'CLAN_ADMIN', activeTenantId: TENANT_A, status: 'DA_DUYET' } },
      mockRes()
    );
    await membershipController.approveCase(
      { params: { caseId: CASE }, body: { adminNote: 'ok', anchor_resolution_status: 'DOWNGRADED_TO_ANC0', approved_anchor_member_id: 'm-2' }, user: { userId: ADMIN, role: 'CLAN_ADMIN', activeTenantId: TENANT_A, status: 'DA_DUYET' } },
      mockRes()
    );
  } finally {
    membershipService.approveMultiHomeCase = orig;
  }
  assert.equal(seen.length, 2);
  assert.equal(seen[0].anchorResolutionStatus, 'DOWNGRADED_TO_ANC0');
  assert.equal(seen[0].approvedAnchorMemberId, 'm-1');
  assert.equal(seen[1].anchorResolutionStatus, 'DOWNGRADED_TO_ANC0');
  assert.equal(seen[1].approvedAnchorMemberId, 'm-2');
});

test('CODE-GAP-02: auth.controller.processApproval forwards anchorResolutionStatus/approvedAnchorMemberId (camel + snake)', async () => {
  const orig = authService.processUserApproval;
  const seen = [];
  authService.processUserApproval = async (args) => { seen.push(args); return { ok: true }; };
  try {
    await authController.processApproval(
      { body: { userId: USER, newStatus: 'DA_DUYET', adminNote: 'ok', anchorResolutionStatus: 'DOWNGRADED_TO_ANC0', approvedAnchorMemberId: 'm-1' }, user: { userId: ADMIN, role: 'CLAN_ADMIN', activeTenantId: TENANT_A, status: 'DA_DUYET' } },
      mockRes()
    );
    await authController.processApproval(
      { body: { userId: USER, newStatus: 'DA_DUYET', adminNote: 'ok', anchor_resolution_status: 'CONFIRMED_ANCHOR', approved_anchor_member_id: 'm-2' }, user: { userId: ADMIN, role: 'CLAN_ADMIN', activeTenantId: TENANT_A, status: 'DA_DUYET' } },
      mockRes()
    );
  } finally {
    authService.processUserApproval = orig;
  }
  assert.equal(seen.length, 2);
  assert.equal(seen[0].anchorResolutionStatus, 'DOWNGRADED_TO_ANC0');
  assert.equal(seen[0].approvedAnchorMemberId, 'm-1');
  assert.equal(seen[1].anchorResolutionStatus, 'CONFIRMED_ANCHOR');
  assert.equal(seen[1].approvedAnchorMemberId, 'm-2');
});

test('CODE-GAP-02: approveMultiHomeCase DOWNGRADED_TO_ANC0 runs without ReferenceError, overwrites anchors, persists mfo_flow_id', async () => {
  updates.length = 0;
  const result = await membershipService.approveMultiHomeCase({
    caseId: CASE,
    newStatus: 'DA_DUYET',
    adminNote: 'Hạ cấp về ANC-0',
    actorId: ADMIN,
    actorRole: 'CLAN_ADMIN',
    actorTenantId: TENANT_A,
    actorStatus: 'DA_DUYET',
    grantUnanchored: false,
    anchorResolutionStatus: 'DOWNGRADED_TO_ANC0',
    approvedAnchorMemberId: 'anchor-should-be-cleared',
  });
  assert.ok(result);
  const meta = lastHandoffMeta();
  assert.ok(meta, 'handoff metadata was not persisted');
  assert.equal(meta.mfo_flow_id, 'UNANCHORED_5L');
  assert.equal(meta.nop_handoff.mfo_flow_id, 'UNANCHORED_5L');
  assert.equal(meta.nop_handoff.anchor_resolution_status, 'DOWNGRADED_TO_ANC0');
  assert.equal(meta.nop_handoff.approved_anchor_member_id, null);
  assert.equal(meta.spaf.anchor_level, 'ANC-0');
  assert.equal(meta.spaf.anchor_type, 'ANC-0');
  assert.equal(meta.spaf.anchor_spec.anchor_level, 'ANC-0');
  assert.equal(meta.spaf.anchor_spec.anchor_type, 'ANC-0');
  assert.equal(meta.rap_seed.anchor_level, 'ANC-0');
  assert.equal(meta.rap_seed.anchor_type, 'ANC-0');
  assert.equal(meta.rap_seed.mfo_flow_id, 'UNANCHORED_5L');
  assert.equal(meta.registration_profile.anchor_type, 'ANC-0');
  assert.equal(meta.registration_profile.anchor_level, 'ANC-0');
});

test('CODE-GAP-02: approveMultiHomeCase without downgrade keeps declared ANC-2 -> SPOUSE_ANCHOR and stores approved anchor', async () => {
  updates.length = 0;
  await membershipService.approveMultiHomeCase({
    caseId: CASE,
    newStatus: 'DA_DUYET',
    adminNote: 'Xác nhận điểm neo',
    actorId: ADMIN,
    actorRole: 'CLAN_ADMIN',
    actorTenantId: TENANT_A,
    actorStatus: 'DA_DUYET',
    grantUnanchored: false,
    anchorResolutionStatus: 'CONFIRMED_ANCHOR',
    approvedAnchorMemberId: 'anchor-9',
  });
  const meta = lastHandoffMeta();
  assert.ok(meta);
  assert.equal(meta.mfo_flow_id, 'SPOUSE_ANCHOR');
  assert.equal(meta.rap_seed.anchor_level, 'ANC-2');
  assert.equal(meta.nop_handoff.approved_anchor_member_id, 'anchor-9');
});

test('CODE-GAP-02: handoff DB write failure is rethrown (transaction rollback), not swallowed', async () => {
  updates.length = 0;
  handoffUpdateFails = true;
  try {
    await assert.rejects(
      membershipService.approveMultiHomeCase({
        caseId: CASE,
        newStatus: 'DA_DUYET',
        adminNote: 'Hạ cấp về ANC-0',
        actorId: ADMIN,
        actorRole: 'CLAN_ADMIN',
        actorTenantId: TENANT_A,
        actorStatus: 'DA_DUYET',
        grantUnanchored: false,
        anchorResolutionStatus: 'DOWNGRADED_TO_ANC0',
      }),
      /SIMULATED_DB_WRITE_FAILURE/
    );
  } finally {
    handoffUpdateFails = false;
  }
});

// ---------------------------------------------------------------- CODE-GAP-05
test('CODE-GAP-05: provisional-tree routes bind req.tenantId/req.userId from JWT and establish ALS tenant context', async () => {
  const express = require('express');
  const jwt = require('jsonwebtoken');
  const { tenantContext } = req('lib/prisma.js');
  const provisionalService = req('modules/mfo/provisional-tree.service.js');
  const routes = req('modules/mfo/provisional-tree.routes.js');
  const calls = [];
  provisionalService.listProvisionalTrees = async (tenantId, userId) => {
    const store = tenantContext.getStore() || null;
    calls.push({ tenantId, userId, als: store ? store.activeTenantId || store.tenantId : null, allowUnscoped: store?.allowUnscoped === true });
    return [];
  };
  const app = express();
  app.use(express.json());
  app.use('/api/provisional-trees', routes);
  app.use((err, _req, res, _next) => res.status(err.statusCode || 500).json({ code: err.code, message: err.message }));
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    const token = jwt.sign({ userId: USER, activeTenantId: TENANT_A, tenantId: TENANT_B, role: 'USER', status: 'DA_DUYET' }, process.env.JWT_SECRET);
    const ok = await fetch(base + '/api/provisional-trees?tenant_id=' + TENANT_B, { headers: { authorization: 'Bearer ' + token } });
    assert.equal(ok.status, 200, await ok.text());
    assert.equal(calls.length, 1);
    assert.equal(calls[0].tenantId, TENANT_A);
    assert.equal(calls[0].userId, USER);
    assert.equal(calls[0].als, TENANT_A);
    assert.equal(calls[0].allowUnscoped, false);

    const noToken = await fetch(base + '/api/provisional-trees');
    assert.equal(noToken.status, 401);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('CODE-GAP-05: resolveAuthorityContext keeps ALS tenant context on STRICT_TENANT_MODELS queries', async () => {
  const { tenantContext } = req('lib/prisma.js');
  const authority = req('modules/governance/authority-scope.service.js');
  const seen = [];
  const probe = (model) => async () => {
    const store = tenantContext.getStore() || null;
    seen.push({ model, als: store ? store.activeTenantId || store.tenantId : null });
    return [];
  };
  const fakeTx = {
    users: { findUnique: async () => ({ id: USER, role: 'USER' }), findFirst: async () => ({ id: USER, role: 'USER' }) },
    user_member_links: { findFirst: async () => ({ member_id: 'member-1', status: 'DA_DUYET' }), findMany: async () => [] },
    members: { findFirst: async () => ({ id: 'member-1', is_alive: true }), findUnique: async () => ({ id: 'member-1', is_alive: true }) },
    member_offices: { findMany: async () => { await probe('member_offices')(); return [{ office: 'TRUONG_CHI', branch_id: 'br-1' }]; } },
    branches: { findMany: probe('branches') },
    profile_edit_grants: { findMany: probe('profile_edit_grants') },
  };
  // Không có ALS trước khi gọi (mô phỏng ALS bị rơi) -> helper phải tự thiết lập từ tenantId tham số.
  await authority.resolveAuthorityContext(TENANT_A, USER, fakeTx);
  assert.ok(seen.length >= 2, 'expected STRICT_TENANT_MODELS probes, got ' + JSON.stringify(seen));
  for (const s of seen) assert.equal(s.als, TENANT_A, s.model + ' ran without ALS tenant context');
  assert.ok(seen.some((s) => s.model === 'branches'));
  assert.ok(seen.some((s) => s.model === 'profile_edit_grants'));
});

// ---------------------------------------------------------------- CODE-GAP-06
const mfoController = req('modules/mfo/mfo.controller.js');
const mfoSeedService = req('modules/mfo/mfo.seed.js');
const mfoGrantService = req('modules/mfo/mfo.grant.js');

test('CODE-GAP-06: mfo.controller prioritizes JWT activeTenantId over client query/body tenant_id', async () => {
  const seen = {};
  const origSeed = mfoSeedService.getSeedContext;
  const origSet = mfoGrantService.setUnanchoredGrant;
  const origStatus = mfoGrantService.getUnanchoredGrantStatus;
  mfoSeedService.getSeedContext = async (a) => { seen.seed = a.tenantId; return {}; };
  mfoGrantService.setUnanchoredGrant = async (a) => { seen.set = a.tenantId; return {}; };
  mfoGrantService.getUnanchoredGrantStatus = async (a) => { seen.status = a.tenantId; return {}; };
  const user = { userId: USER, id: USER, activeTenantId: TENANT_A, tenantId: TENANT_A, tenant_id: TENANT_A };
  try {
    await mfoController.getSeedContext({ query: { tenant_id: TENANT_B }, user }, mockRes());
    await mfoController.setUnanchoredGrant({ body: { tenant_id: TENANT_B, target_user_id: USER }, user }, mockRes());
    await mfoController.getMyUnanchoredGrantStatus({ query: { tenant_id: TENANT_B }, user }, mockRes());
  } finally {
    mfoSeedService.getSeedContext = origSeed;
    mfoGrantService.setUnanchoredGrant = origSet;
    mfoGrantService.getUnanchoredGrantStatus = origStatus;
  }
  assert.deepEqual(seen, { seed: TENANT_A, set: TENANT_A, status: TENANT_A });
});

test('CODE-GAP-06: member.controller.unlinkUser and tenant actor prefer activeTenantId over legacy tenant_id', async () => {
  const memberController = req('modules/members/member.controller.js');
  const memberService = req('modules/members/member.service.js');
  const orig = memberService.unlinkUserFromMember;
  let seen = null;
  memberService.unlinkUserFromMember = async (a) => { seen = a.tenantId; return {}; };
  try {
    await memberController.unlinkUser(
      { params: { memberId: 'm-1' }, body: {}, headers: {}, user: { id: ADMIN, activeTenantId: TENANT_A, tenant_id: TENANT_B } },
      mockRes(),
      (e) => { seen = 'ERR:' + (e && e.message); }
    );
  } finally {
    memberService.unlinkUserFromMember = orig;
  }
  assert.equal(seen, TENANT_A);
});

test('CODE-GAP-06: entity-resolution wizard-summary & unmerge prefer JWT activeTenantId', async () => {
  const fs = require('node:fs');
  const src = fs.readFileSync(path.join(SRC, 'modules/genealogy/entity-resolution.controller.js'), 'utf8');
  const wiz = src.slice(src.indexOf('async function wizardSummaryHandler'));
  const wizBlock = wiz.slice(0, wiz.indexOf('const sourceMemberId'));
  assert.ok(wizBlock.indexOf('req.user?.activeTenantId') < wizBlock.indexOf('req.query?.tenant_id'));
  const unmerge = src.slice(src.indexOf('async function unmergeHandler'));
  assert.match(unmerge.slice(0, 400), /tenantId: req\.user\?\.activeTenantId/);
});
