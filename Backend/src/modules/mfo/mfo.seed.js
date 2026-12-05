const { resolveMfoSeedContext: resolveUnified5LSeedContext } = require('../governance');
/**
 * ============================================================================
 * PATH       : backend/src/modules/mfo/mfo.seed.js
 * DATETIME   : 2026-12-01T23:05:00+07:00
 * VERSION    : 1.0.0-UNIFIED-E2E-V2.1
 * DESCRIPTION:
 * - [PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.1 Lát 2]
 *   Quản lý ngữ cảnh hạt giống (RAP Seed) cho Xưởng biên tập cây 5 đời (MFO):
 *   + getSeedContext: Kiểm tra cờ môi trường `ENABLE_MFO_RAP_SEED` (mặc định true),
 *     truy xuất `user_member_links.metadata.source_onboarding_case_id` ->
 *     `onboarding_cases.metadata.rap_seed`, xác định chế độ khởi tạo:
 *     `UN_EP` | `EP_LOCKED` | `CLAN_SETUP` | `MANUAL`, kèm `auto_pass_gate1`,
 *     `drawing_direction` và `line0_prefill`.
 *   + consumeRapSeedOnce: Thực thi SQL nguyên tử (`UPDATE ... WHERE consumed_by_proposal_id IS NULL`)
 *     để tiêu thụ seed duy nhất 1 lần khi tạo lô MFO đầu tiên. Nếu `rowCount === 0`
 *     (đã tiêu thụ ở tab/request khác), ghi log cảnh báo và vẫn cho phép tạo lô bình thường.
 * CHANGELOGS :
 * - 2026-12-01: Khởi tạo phục vụ Lát 2 (MFO Seed Consumption & Auto-Pass Gate 1).
 * ============================================================================
 */

'use strict';

const { prisma } = require('../../lib/prisma.js');
const { getUnanchoredGrantStatus } = require('./mfo.grant.js');

function isRapSeedFeatureEnabled() {
  const raw = process.env.ENABLE_MFO_RAP_SEED;
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return true;
  }
  return String(raw).trim().toLowerCase() !== 'false';
}

function buildManualFallbackResponse(reason = 'MANUAL_MODE') {
  return {
    ok: true,
    mode: 'MANUAL',
    auto_pass_gate1: false,
    drawing_direction: 'BIDIRECTIONAL_5L',
    line0_prefill: {
      full_name: null,
      gender: null,
      birth_year: null,
      is_alive: true,
      lot_title: null,
      source_citation: null,
      origin_member_id: null,
    },
    source_onboarding_case_id: null,
    seed_available: false,
    seed_consumed: false,
    reason,
  };
}

/**
 * Truy vấn ngữ cảnh hạt giống từ hồ sơ RAP đã duyệt của user trong tenant hiện tại.
 * Trả về chuẩn snake_case theo Data Contract 2 (`GET /api/mfo/plans/seed-context`).
 */
async function getSeedContext({ tenantId, userId, db = prisma }) {
  if (!isRapSeedFeatureEnabled()) {
    return buildManualFallbackResponse('FEATURE_FLAG_DISABLED');
  }

  if (!tenantId || !userId) {
    return buildManualFallbackResponse('MISSING_CONTEXT');
  }

  const link = await db.user_member_links.findFirst({
    where: {
      tenant_id: tenantId,
      user_id: userId,
      status: 'DA_DUYET',
      deleted_at: null,
    },
    orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
    select: {
      id: true,
      member_id: true,
      role_in_tenant: true,
      metadata: true,
    },
  });

  if (!link) {
    return buildManualFallbackResponse('NO_ACTIVE_LINK');
  }

  const linkMeta = link.metadata && typeof link.metadata === 'object' ? link.metadata : {};
  const sourceCaseId = linkMeta.source_onboarding_case_id || null;

  let onboardingCase = null;
  if (sourceCaseId && typeof db.onboarding_cases?.findFirst === 'function') {
    onboardingCase = await db.onboarding_cases.findFirst({
      where: {
        id: sourceCaseId,
        deleted_at: null,
      },
      select: {
        id: true,
        case_type: true,
        metadata: true,
      },
    });
  } else if (typeof db.onboarding_cases?.findFirst === 'function') {
    // Fallback an toàn cho trường hợp case đã duyệt trong cùng tenant
    onboardingCase = await db.onboarding_cases.findFirst({
      where: {
        user_id: userId,
        tenant_id: tenantId,
        process_kind: 'REGISTER',
        status: { in: ['APPROVED', 'MERGED'] },
        deleted_at: null,
      },
      orderBy: { updated_at: 'desc' },
      select: {
        id: true,
        case_type: true,
        metadata: true,
      },
    });
  }

  const caseMeta =
    onboardingCase?.metadata && typeof onboardingCase.metadata === 'object'
      ? onboardingCase.metadata
      : {};
  const rapSeed =
    caseMeta.rap_seed && typeof caseMeta.rap_seed === 'object'
      ? caseMeta.rap_seed
      : null;

  // Backward compatibility: case cũ trước V2.1 chưa có rap_seed -> fallback MANUAL
  if (!rapSeed) {
    return buildManualFallbackResponse('NO_RAP_SEED');
  }

  // Nếu seed đã bị tiêu thụ ở lô đầu tiên -> trả seed_available: false, mode: MANUAL
  if (rapSeed.consumed_by_proposal_id) {
    return {
      ...buildManualFallbackResponse('SEED_ALREADY_CONSUMED'),
      source_onboarding_case_id: onboardingCase.id,
      seed_available: false,
      seed_consumed: true,
    };
  }

  const spCore = rapSeed.sp_core && typeof rapSeed.sp_core === 'object' ? rapSeed.sp_core : {};
  const spExt = rapSeed.sp_extended && typeof rapSeed.sp_extended === 'object' ? rapSeed.sp_extended : {};
  const intent = String(rapSeed.intent || '').toUpperCase();

  // 1. Nhánh CLAN_SETUP: Lập dòng họ mới -> Tự do 2 chiều (<= 5 đời) + Auto-Pass Gate 1
  if (intent === 'CLAN_SETUP' || onboardingCase.case_type === 'CLAN_SETUP') {
    const ancestorOrFounderName =
      spExt.earliest_ancestor_name || spCore.full_name || null;
    return {
      ok: true,
      mode: 'CLAN_SETUP',
      auto_pass_gate1: true,
      drawing_direction: 'BIDIRECTIONAL_5L',
      line0_prefill: {
        full_name: ancestorOrFounderName,
        gender: spCore.gender || 'NAM',
        birth_year: spCore.birth_year ?? null,
        is_alive: spCore.is_alive !== undefined ? Boolean(spCore.is_alive) : true,
        lot_title: rapSeed.suggested_lot_title || null,
        source_citation: rapSeed.source_citation || null,
        origin_member_id: link.member_id || null,
      },
      source_onboarding_case_id: onboardingCase.id,
      seed_available: true,
      seed_consumed: false,
    };
  }

  // 2. Nhánh UN_EP: Chưa xác định điểm nối trên Cây Chính & còn quyền UNANCHORED_GRANT
  const anchorStatus = String(rapSeed.anchor_discovery_status || '').toUpperCase();
  if (anchorStatus === 'UNKNOWN_EP' || rapSeed.needs_unanchored_grant === true) {
    const grantStatus = await getUnanchoredGrantStatus({
      tenantId,
      userId,
      db,
    });

    if (grantStatus.canCreateUnanchored) {
      return {
        ok: true,
        mode: 'UN_EP',
        auto_pass_gate1: false,
        drawing_direction: 'TOP_DOWN_ONLY',
        line0_prefill: {
          full_name: spCore.full_name || null,
          gender: spCore.gender || 'NAM',
          birth_year: spCore.birth_year ?? null,
          is_alive: spCore.is_alive !== undefined ? Boolean(spCore.is_alive) : true,
          lot_title: rapSeed.suggested_lot_title || null,
          source_citation: rapSeed.source_citation || null,
          origin_member_id: null,
        },
        source_onboarding_case_id: onboardingCase.id,
        seed_available: true,
        seed_consumed: false,
      };
    }
  }

  // 3. Nhánh EP_LOCKED: Đã xác định rõ điểm neo (EP) trên Cây Chính -> Khóa Line 0 vào EP, vẽ Top-down
  if (link.member_id) {
    let epMember = null;
    if (typeof db.members?.findFirst === 'function') {
      epMember = await db.members.findFirst({
        where: {
          id: link.member_id,
          tenant_id: tenantId,
          deleted_at: null,
        },
        select: {
          id: true,
          full_name: true,
          gender: true,
          birth_year: true,
          is_alive: true,
        },
      });
    }

    return {
      ok: true,
      mode: 'EP_LOCKED',
      auto_pass_gate1: false,
      drawing_direction: 'TOP_DOWN_ONLY',
      line0_prefill: {
        full_name: epMember?.full_name || spCore.full_name || null,
        gender: epMember?.gender || spCore.gender || 'NAM',
        birth_year: epMember?.birth_year ?? spCore.birth_year ?? null,
        is_alive:
          epMember?.is_alive !== undefined
            ? Boolean(epMember.is_alive)
            : spCore.is_alive !== undefined
              ? Boolean(spCore.is_alive)
              : true,
        lot_title: rapSeed.suggested_lot_title || null,
        source_citation: rapSeed.source_citation || null,
        origin_member_id: link.member_id,
      },
      source_onboarding_case_id: onboardingCase.id,
      seed_available: true,
      seed_consumed: false,
    };
  }

  return buildManualFallbackResponse('NO_ANCHOR_OR_GRANT');
}

/**
 * Atomic SQL One-Time Seed Consumption (Chống Race Condition):
 * - Cập nhật đồng thời `consumed_by_proposal_id` và `consumed_at` với điều kiện
 *   `WHERE (metadata->'rap_seed'->>'consumed_by_proposal_id') IS NULL`.
 * - Nếu `rowCount === 1`: Tiêu thụ thành công -> trả về `{ consumed: true }`.
 * - Nếu `rowCount === 0`: Seed đã bị tiêu thụ ở request/tab khác -> ghi log cảnh báo
 *   và trả về `{ consumed: false }` để caller tiếp tục tạo lô bình thường (không gắn seed).
 */
async function consumeRapSeedOnce(tx, { caseId, proposalId, consumedAt = new Date().toISOString() }) {
  if (!isRapSeedFeatureEnabled() || !caseId || !proposalId) {
    return { consumed: false, reason: 'SKIPPED' };
  }

  if (typeof tx?.$executeRaw !== 'function') {
    return { consumed: false, reason: 'NO_RAW_EXECUTOR' };
  }

  const affectedRows = await tx.$executeRaw`
    UPDATE onboarding_cases
    SET metadata = jsonb_set(
      jsonb_set(
        metadata,
        '{rap_seed,consumed_by_proposal_id}',
        to_jsonb(${String(proposalId)}::text)
      ),
      '{rap_seed,consumed_at}',
      to_jsonb(${String(consumedAt)}::text)
    ),
    updated_at = NOW()
    WHERE id = ${String(caseId)}
      AND deleted_at IS NULL
      AND metadata ? 'rap_seed'
      AND (metadata->'rap_seed'->>'consumed_by_proposal_id') IS NULL
  `;

  const rowCount = Number(affectedRows || 0);
  if (rowCount === 1) {
    return { consumed: true, caseId, proposalId };
  }

  console.warn(`WARN: Seed already consumed for caseId=${caseId} (proposalId=${proposalId}, rowCount=${rowCount})`);
  return { consumed: false, reason: 'ALREADY_CONSUMED', rowCount };
}


async function resolveMfoSeedContext(tenantId, userId, tx) {
  return resolveUnified5LSeedContext(tenantId, userId, tx);
}

module.exports = {
  resolveMfoSeedContext,
  isRapSeedFeatureEnabled,
  getSeedContext,
  consumeRapSeedOnce,
};
