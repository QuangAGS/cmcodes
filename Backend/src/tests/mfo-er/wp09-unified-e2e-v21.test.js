/**
 * ============================================================================
 * PATH       : src/tests/mfo-er/wp09-unified-e2e-v21.test.js
 * DATETIME   : 2026-12-02T07:58:00+07:00
 * VERSION    : 1.1.1-UNIFIED-E2E-V2.1-FIX
 * DESCRIPTION:
 * - Bộ kiểm thử nghiệm thu & biên (Edge Cases) Backend cho Hợp nhất E2E V2.1:
 *   + QA-E2E-05: Luồng Join Clan UNKNOWN_EP -> rap_seed & seed-context trả về mode UN_EP;
 *     kiểm tra các nhánh anchor_discovery_status & fallback an toàn khi thiếu trường.
 *   + QA-E2E-06: Luồng lập mới dòng họ (CLAN_SETUP) -> Auto-Pass Gate 1 (plan_ok = true, UNDER_REVIEW) kèm Early Cycle Check.
 *   + QA-E2E-07: Feature Flag ENABLE_MFO_RAP_SEED=false & case cũ không có rap_seed -> fallback an toàn về MANUAL.
 *   + QA-E2E-09: Chặn trùng lặp >= 75 điểm khi duyệt RP/OP (HTTP 422 DEDUP_CONFIRMATION_REQUIRED) và mở khóa khi confirmDistinctPerson = true.
 *   + QA-E2E-11: Trả ngược lô từ Cửa 2 về Cửa 1 (returnToGate1) reset plan_ok = false, bảo toàn Dotted Box,
 *     và kiểm tra Guard chặn sai trạng thái (409), thiếu lý do < 10 ký tự (400), sai quyền (403).
 *   + QA-E2E-12: Chống tiêu thụ Seed 2 lần (One-Time Atomic SQL Consumption: rowCount = 1 vs rowCount = 0).
 * ============================================================================
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { prisma } = require('../../lib/prisma.js');
const { buildRapSeedPayload } = require('../../modules/onboarding/rapSeed.helper.js');
const { assertNoUnconfirmedDuplicate } = require('../../modules/onboarding/deduplication.service.js');
const { getSeedContext, consumeRapSeedOnce } = require('../../modules/mfo/mfo.seed.js');
const mfoPlanProcessDefinition = require('../../modules/mfo/definitions/mfoPlanProcess.definition.js');
const mfoService = require('../../modules/mfo/mfo.service.js');

function stubMethod(target, key, fn) {
  const original = target[key];
  target[key] = fn;
  return () => {
    target[key] = original;
  };
}

test('QA-E2E-05: rapSeed.helper & getSeedContext trả về mode UN_EP, xử lý đủ nhánh anchor_discovery_status & fallback thiếu field', async () => {
  // Nhánh 1: UNKNOWN_EP -> needs_unanchored_grant = true
  const rapSeedUnknown = buildRapSeedPayload({
    isClanSetup: false,
    rawPayload: {
      anchor_discovery_status: 'UNKNOWN_EP',
      suggested_lot_title: 'Nhánh Cụ Nguyễn Văn Tổ - Chi 2',
      source_citation: 'Gia phả chép tay năm 1998',
    },
    validatedProfile: {
      full_name: 'Nguyễn Văn An',
      gender: 'NAM',
      birth_year: 1975,
      is_alive: true,
      father_name: 'Nguyễn Văn Bình',
    },
  });

  assert.equal(rapSeedUnknown.rap_version, '2.1');
  assert.equal(rapSeedUnknown.intent, 'CLAN_JOIN');
  assert.equal(rapSeedUnknown.needs_unanchored_grant, true);
  assert.equal(rapSeedUnknown.anchor_discovery_status, 'UNKNOWN_EP');
  assert.equal(rapSeedUnknown.sp_core.primary_parent_name, 'Nguyễn Văn Bình');

  // Nhánh 2: Có claimed_member_id -> buộc về KNOWN_EP và needs_unanchored_grant = false
  const rapSeedClaimed = buildRapSeedPayload({
    isClanSetup: false,
    rawPayload: { anchor_discovery_status: 'UNKNOWN_EP' },
    validatedProfile: {
      full_name: 'Nguyễn Văn Cường',
      claimed_member_id: '11111111-1111-4111-8111-111111111111',
    },
  });
  assert.equal(rapSeedClaimed.anchor_discovery_status, 'KNOWN_EP');
  assert.equal(rapSeedClaimed.needs_unanchored_grant, false);

  // Nhánh 3: Fallback an toàn khi payload rỗng / thiếu trường
  const rapSeedEmptyFallback = buildRapSeedPayload({});
  assert.equal(rapSeedEmptyFallback.rap_version, '2.1');
  assert.equal(rapSeedEmptyFallback.sp_core.full_name, '');
  assert.equal(rapSeedEmptyFallback.sp_core.gender, 'NAM');
  assert.equal(rapSeedEmptyFallback.needs_unanchored_grant, false);

  const futureExpiry = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  const mockDb = {
    user_member_links: {
      findFirst: async () => ({
        id: 'link-1',
        member_id: 'member-1',
        role_in_tenant: 'USER',
        metadata: {
          source_onboarding_case_id: 'case-un-ep-05',
          unanchored_grant: {
            enabled: true,
            max_open_lots: 2,
            expires_at: futureExpiry,
          },
        },
      }),
    },
    onboarding_cases: {
      findFirst: async () => ({
        id: 'case-un-ep-05',
        case_type: 'MEMBER_JOIN',
        metadata: { rap_seed: rapSeedUnknown },
      }),
    },
    proposals: {
      findMany: async () => [],
    },
  };

  const ctx = await getSeedContext({
    tenantId: 'tenant-1',
    userId: 'user-1',
    db: mockDb,
  });

  assert.equal(ctx.ok, true);
  assert.equal(ctx.mode, 'UN_EP');
  assert.equal(ctx.auto_pass_gate1, false);
  assert.equal(ctx.drawing_direction, 'TOP_DOWN_ONLY');
  assert.equal(ctx.line0_prefill.full_name, 'Nguyễn Văn An');
  assert.equal(ctx.line0_prefill.lot_title, 'Nhánh Cụ Nguyễn Văn Tổ - Chi 2');
  assert.equal(ctx.seed_available, true);
  assert.equal(ctx.seed_consumed, false);
});

test('QA-E2E-07: Feature Flag ENABLE_MFO_RAP_SEED=false & case cũ không có rap_seed fallback an toàn về MANUAL', async () => {
  const prevFlag = process.env.ENABLE_MFO_RAP_SEED;
  try {
    process.env.ENABLE_MFO_RAP_SEED = 'false';
    const disabledRes = await getSeedContext({
      tenantId: 'tenant-1',
      userId: 'user-1',
      db: {},
    });
    assert.equal(disabledRes.mode, 'MANUAL');
    assert.equal(disabledRes.seed_available, false);
    assert.equal(disabledRes.reason, 'FEATURE_FLAG_DISABLED');

    process.env.ENABLE_MFO_RAP_SEED = 'true';
    const legacyCaseDb = {
      user_member_links: {
        findFirst: async () => ({
          id: 'link-legacy',
          member_id: 'member-legacy',
          role_in_tenant: 'USER',
          metadata: { source_onboarding_case_id: 'case-legacy' },
        }),
      },
      onboarding_cases: {
        findFirst: async () => ({
          id: 'case-legacy',
          case_type: 'MEMBER_JOIN',
          metadata: {}, // Case cũ trước V2.1 không có rap_seed
        }),
      },
    };
    const legacyRes = await getSeedContext({
      tenantId: 'tenant-1',
      userId: 'user-1',
      db: legacyCaseDb,
    });
    assert.equal(legacyRes.mode, 'MANUAL');
    assert.equal(legacyRes.seed_available, false);
    assert.equal(legacyRes.reason, 'NO_RAP_SEED');
  } finally {
    if (prevFlag === undefined) delete process.env.ENABLE_MFO_RAP_SEED;
    else process.env.ENABLE_MFO_RAP_SEED = prevFlag;
  }
});

test('QA-E2E-06: Auto-Pass Gate 1 cho CLAN_SETUP chạy Early Cycle Check & chuyển thẳng sang UNDER_REVIEW (Cửa 2)', async () => {
  let updatedData = null;
  const mockTx = {
    members: {
      findFirst: async () => ({ id: 'founder-1', father_id: null, mother_id: null, deleted_at: null }),
      findMany: async () => [
        { id: 'founder-1', father_id: null, mother_id: null },
      ],
    },
    proposals: {
      update: async ({ data }) => {
        updatedData = data;
        return { id: 'prop-clan-setup-06', ...data };
      },
    },
  };

  const instance = {
    id: 'prop-clan-setup-06',
    tenant_id: 'tenant-new-06',
    status: 'DRAFT',
    target_id: 'founder-1',
    correlation_id: 'corr-06',
    payload: {
      lot_mode: 'CLAN_SETUP',
      origin_member_id: 'founder-1',
      lines: [{ line: 0, member_id: 'founder-1' }],
      canvas_delta: { draft_children: [], draft_spouses: [] },
    },
  };

  await mfoPlanProcessDefinition.sideEffects.PENDING(instance, mockTx, {
    id: 'user-founder-06',
    role: 'CLAN_ADMIN',
    _payload: { lot_mode: 'CLAN_SETUP' },
  });

  assert.ok(updatedData, 'Proposals phải được cập nhật');
  assert.equal(updatedData.status, 'UNDER_REVIEW');
  assert.equal(updatedData.payload.plan_ok, true);
  assert.equal(updatedData.payload.auto_pass_gate1, true);
  assert.equal(updatedData.payload.gate1_mode, 'AUTO_PASS_CLAN_SETUP');
  assert.equal(updatedData.payload.result_submitted, true);
});

test('QA-E2E-09: Deduplication >= 75 điểm chặn HTTP 422 và cho phép duyệt khi confirmDistinctPerson = true', async () => {
  const mockDb = {
    members: {
      findMany: async () => [
        {
          id: 'existing-member-99',
          full_name: 'Nguyễn Văn Hùng',
          alias: null,
          gender: 'NAM',
          birth_year: 1980,
          is_alive: true,
          generation: 7,
          birth_note: 'Xã Phương Cáp, Thái Bình',
          note: '',
          father: { full_name: 'Nguyễn Văn Cường' },
          mother: { full_name: 'Trần Thị Mai' },
          branch: { name: 'Chi 1' },
        },
      ],
    },
  };

  const candidateProfile = {
    full_name: 'Nguyễn Văn Hùng',
    birth_year: 1980,
    father_name: 'Nguyễn Văn Cường',
    birth_place: 'Thái Bình',
  };

  await assert.rejects(
    () =>
      assertNoUnconfirmedDuplicate(mockDb, {
        tenantId: 'tenant-1',
        profile: candidateProfile,
        confirmDistinctPerson: false,
      }),
    (err) => {
      assert.equal(err.statusCode, 422);
      assert.equal(err.code, 'DEDUP_CONFIRMATION_REQUIRED');
      assert.equal(err.details.dedup_score, 100);
      return true;
    }
  );

  const allowed = await assertNoUnconfirmedDuplicate(mockDb, {
    tenantId: 'tenant-1',
    profile: candidateProfile,
    confirmDistinctPerson: true,
  });
  assert.equal(allowed.maxScore, 100);
  assert.equal(allowed.requiresConfirmation, true);
});

test('QA-E2E-11: returnToGate1 đặt lại plan_ok = false, bảo toàn Dotted Box và chặn nghiêm ngặt sai trạng thái / thiếu lý do / sai quyền', async () => {
  // 1. Chặn sai quyền (USER thường không được gọi)
  await assert.rejects(
    () =>
      mfoService.returnToGate1({
        user: { id: 'user-normal', role: 'USER', activeTenantId: 'tenant-1' },
        ticketId: 'prop-gate2-11',
        body: { reason: 'Lý do hợp lệ trên 10 ký tự' },
      }),
    (err) => {
      assert.equal(err.statusCode, 403);
      assert.equal(err.code, 'FORBIDDEN');
      return true;
    }
  );

  // 2. Chặn sai trạng thái (hồ sơ đang PENDING chứ không phải UNDER_REVIEW)
  const restorePendingStub = stubMethod(prisma.proposals, 'findFirst', async () => ({
    id: 'prop-pending-11',
    tenant_id: 'tenant-1',
    status: 'PENDING',
    payload: { plan_ok: false },
  }));
  try {
    await assert.rejects(
      () =>
        mfoService.returnToGate1({
          user: { id: 'admin-1', role: 'CLAN_ADMIN', activeTenantId: 'tenant-1' },
          ticketId: 'prop-pending-11',
          body: { reason: 'Lý do hợp lệ trên 10 ký tự' },
        }),
      (err) => {
        assert.equal(err.statusCode, 409);
        assert.equal(err.code, 'MFO_INVALID_STATE_FOR_GATE1_RETURN');
        return true;
      }
    );
  } finally {
    restorePendingStub();
  }

  // 3. Chặn lý do < 10 ký tự
  const restoreUnderReviewStub = stubMethod(prisma.proposals, 'findFirst', async () => ({
    id: 'prop-gate2-11',
    tenant_id: 'tenant-1',
    status: 'UNDER_REVIEW',
    correlation_id: 'corr-11',
    payload: {
      lot_mode: 'UNANCHORED',
      plan_ok: true,
      result_submitted: true,
      result_ok: false,
      proposed_anchor_member_id: 'dotted-anchor-uuid-11',
    },
  }));
  try {
    await assert.rejects(
      () =>
        mfoService.returnToGate1({
          user: { id: 'admin-1', role: 'CLAN_ADMIN', activeTenantId: 'tenant-1' },
          ticketId: 'prop-gate2-11',
          body: { reason: 'Ngắn quá' },
        }),
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.equal(err.code, 'MFO_RETURN_REASON_TOO_SHORT');
        return true;
      }
    );
  } finally {
    restoreUnderReviewStub();
  }

  // 4. Happy path: UNDER_REVIEW -> PENDING, plan_ok = false, giữ nguyên proposed_anchor_member_id
  let savedUpdate = null;
  const restores = [
    stubMethod(prisma.proposals, 'findFirst', async () => ({
      id: 'prop-gate2-11',
      tenant_id: 'tenant-1',
      status: 'UNDER_REVIEW',
      correlation_id: 'corr-11',
      payload: {
        lot_mode: 'UNANCHORED',
        plan_ok: true,
        result_submitted: true,
        result_ok: false,
        proposed_anchor_member_id: 'dotted-anchor-uuid-11',
      },
    })),
    stubMethod(prisma, '$transaction', async (fn) => {
      const tx = {
        proposals: {
          updateMany: async ({ data }) => {
            savedUpdate = data;
            return { count: 1 };
          },
          findFirst: async () => ({
            id: 'prop-gate2-11',
            tenant_id: 'tenant-1',
            status: savedUpdate.status,
            payload: savedUpdate.payload,
          }),
        },
        business_process_logs: {
          findFirst: async () => null,
          create: async () => ({ id: 'bpl-11' }),
        },
      };
      return fn(tx);
    }),
  ];

  try {
    const res = await mfoService.returnToGate1({
      user: { id: 'admin-1', role: 'CLAN_ADMIN', activeTenantId: 'tenant-1' },
      ticketId: 'prop-gate2-11',
      body: { reason: 'Điểm neo Dotted Box cần Trưởng chi đối chiếu lại với chi Giáp' },
      correlationId: 'corr-11',
    });

    assert.equal(res.status, 'PENDING');
    assert.equal(res.plan_ok, false);
    assert.equal(res.proposed_anchor_member_id, 'dotted-anchor-uuid-11');
    assert.equal(savedUpdate.payload.plan_ok, false);
    assert.equal(savedUpdate.payload.proposed_anchor_member_id, 'dotted-anchor-uuid-11');
  } finally {
    restores.forEach((fn) => fn());
  }
});

test('QA-E2E-12: One-Time Atomic Seed Consumption chỉ tiêu thụ ở request đầu tiên (rowCount = 1), request thứ 2 trả consumed = false', async () => {
  let alreadyConsumed = false;
  const mockTx = {
    $executeRaw: async () => {
      if (!alreadyConsumed) {
        alreadyConsumed = true;
        return 1;
      }
      return 0;
    },
  };

  const firstAttempt = await consumeRapSeedOnce(mockTx, {
    caseId: 'case-12',
    proposalId: 'prop-first-12',
  });
  const secondAttempt = await consumeRapSeedOnce(mockTx, {
    caseId: 'case-12',
    proposalId: 'prop-second-12',
  });

  assert.equal(firstAttempt.consumed, true);
  assert.equal(secondAttempt.consumed, false);
  assert.equal(secondAttempt.reason, 'ALREADY_CONSUMED');
});
