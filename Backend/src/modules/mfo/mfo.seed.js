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
 * - 2026-12-26T23:45:00+07:00: [AMEND-MFO-2026-02-NOP-HANDOFF-GATE-Frozen V1.2] Thêm extractPersistedNopFlow / readPersistedNopFlowFromCase đọc mfo_flow_id đã lưu bền vững lúc handoff; getSeedContext trả kèm các trường flow và đọc được liên kết UML DRAFT (Sandbox) của ANC-0/2/3/4 khi chưa có DA_DUYET (Tuân thủ QX Q1-Q4).
 * ============================================================================
 */

'use strict';

const { prisma } = require('../../lib/prisma.js');
const { getUnanchoredGrantStatus } = require('./mfo.grant.js');
const { resolveMfoFlowFromNop } = require('./mfo.payload.js');
const ONBOARDING_CODES = require('../../shared/errors/codes/onboarding.codes');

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
 * [AMEND-MFO-2026-02 V1.2] Đọc luồng MFO đã lưu bền vững lúc NOP handoff.
 * - Ưu tiên mfo_flow_id đã lưu trong rap_seed / mfo_bootstrap_seed (không suy diễn lại).
 * - Chỉ với seed cũ (trước V1.2) chưa có mfo_flow_id: giải quyết từ anchor đã lưu bằng
 *   resolveMfoFlowFromNop (Fail-Closed). Nếu không hợp lệ -> trả null (không fallback âm thầm).
 */
function extractPersistedNopFlow(caseMeta) {
  const meta = caseMeta && typeof caseMeta === 'object' ? caseMeta : {};
  const rapSeed = meta.rap_seed && typeof meta.rap_seed === 'object' ? meta.rap_seed : null;
  if (!rapSeed) return null;
  const boot =
    rapSeed.mfo_bootstrap_seed && typeof rapSeed.mfo_bootstrap_seed === 'object'
      ? rapSeed.mfo_bootstrap_seed
      : null;
  const stored = rapSeed.mfo_flow_id || boot?.mfo_flow_id || null;
  if (stored) {
    return {
      mfo_flow_id: String(stored).toUpperCase(),
      anchor_level: rapSeed.anchor_level || boot?.anchor_level || null,
      lot_mode: rapSeed.lot_mode || boot?.lot_mode || null,
      anchor_relation_type:
        rapSeed.anchor_relation_type !== undefined
          ? rapSeed.anchor_relation_type
          : boot?.anchor_relation_type ?? null,
      require_anchor_at_gate2:
        rapSeed.require_anchor_at_gate2 !== undefined
          ? rapSeed.require_anchor_at_gate2
          : boot?.require_anchor_at_gate2 ?? null,
      persisted: true,
    };
  }
  try {
    const flow = resolveMfoFlowFromNop(boot || rapSeed, meta.spaf || null);
    return {
      mfo_flow_id: flow.mfo_flow_id,
      anchor_level: flow.anchor_level,
      lot_mode: flow.lotMode,
      anchor_relation_type: flow.anchorRelationType,
      require_anchor_at_gate2: flow.requireAnchorAtGate2,
      persisted: false,
    };
  } catch (err) {
    if (err && err.code === ONBOARDING_CODES.INVALID_NOP_ANCHOR_LEVEL) return null;
    throw err;
  }
}

async function readPersistedNopFlowFromCase(db, caseId) {
  if (!caseId || typeof db?.onboarding_cases?.findFirst !== 'function') return null;
  const row = await db.onboarding_cases.findFirst({
    where: { id: String(caseId), deleted_at: null },
    select: { id: true, metadata: true },
  });
  if (!row) return null;
  return extractPersistedNopFlow(row.metadata);
}

function nopFlowFields(flow) {
  return {
    mfo_flow_id: flow ? flow.mfo_flow_id : null,
    nop_anchor_level: flow ? flow.anchor_level : null,
    nop_lot_mode: flow ? flow.lot_mode : null,
    nop_anchor_relation_type: flow ? flow.anchor_relation_type : null,
    require_anchor_at_gate2: flow ? flow.require_anchor_at_gate2 : null,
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

  const linkSelect = {
    id: true,
    member_id: true,
    role_in_tenant: true,
    metadata: true,
  };
  let link = await db.user_member_links.findFirst({
    where: {
      tenant_id: tenantId,
      user_id: userId,
      status: 'DA_DUYET',
      deleted_at: null,
    },
    orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
    select: linkSelect,
  });
  if (!link) {
    // [AMEND-MFO-2026-02 V1.2] ANC-0/2/3/4 sau handoff có UML status DRAFT (Sandbox) -> vẫn đọc được seed.
    link = await db.user_member_links.findFirst({
      where: {
        tenant_id: tenantId,
        user_id: userId,
        status: 'DRAFT',
        deleted_at: null,
      },
      orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
      select: linkSelect,
    });
  }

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
  // [AMEND-MFO-2026-02 V1.2] Luồng MFO đã lưu lúc handoff, phản ánh đúng flow cho FE/khởi tạo lô.
  const nopFlow = extractPersistedNopFlow(caseMeta);
  const flowFields = nopFlowFields(nopFlow);

  // 1. Nhánh CLAN_SETUP: Lập dòng họ mới -> Tự do 2 chiều (<= 5 đời) + Auto-Pass Gate 1
  if (intent === 'CLAN_SETUP' || onboardingCase.case_type === 'CLAN_SETUP') {
    const ancestorOrFounderName =
      spExt.earliest_ancestor_name || spCore.full_name || null;
    return {
      ok: true,
      mode: 'CLAN_SETUP',
      ...flowFields,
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
        ...flowFields,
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
      ...flowFields,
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
  extractPersistedNopFlow,
  readPersistedNopFlowFromCase,
  resolveMfoSeedContext,
  isRapSeedFeatureEnabled,
  getSeedContext,
  consumeRapSeedOnce,
};
