/**
 * ============================================================================
 * PATH       : src/modules/onboarding/deduplication.service.js
 * DATETIME   : 2026-12-01T22:50:00+07:00
 * VERSION    : 1.0.0-UNIFIED-E2E-V2.1
 * DESCRIPTION:
 * - [PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.1 Mục 3] Động cơ phát hiện trùng đa tín hiệu:
 *   + Trùng normalized_name: +40 điểm
 *   + Trùng birth_year (+/- 1 năm): +25 điểm
 *   + Trùng father_name hoặc mother_name chuẩn hóa: +25 điểm
 *   + Trùng birth_place (Tỉnh/Xã): +10 điểm
 * - Khi score >= 75 mà Admin chưa truyền confirmDistinctPerson = true:
 *   Chặn cứng bằng HTTP 422 (DEDUP_CONFIRMATION_REQUIRED) kèm danh sách ứng viên trùng.
 * CHANGELOGS :
 * - 2026-12-01: Khởi tạo phục vụ Lát 1 (RP/OP Approval & Seed Capture).
 * ============================================================================
 */

'use strict';

/**
 * Chuẩn hóa chuỗi tiếng Việt (bỏ dấu, chữ thường, gom khoảng trắng) để so khớp tên/quê quán.
 */
function normalizeVietnameseText(str) {
  if (!str) return '';
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Khởi tạo lỗi chuẩn HTTP 422 khi điểm trùng lặp >= 75 mà chưa có xác nhận người khác nhau.
 */
function buildDedupError(score, candidates) {
  const err = new Error(
    `Phát hiện nhân vật nghi trùng cao trên Sổ Họ (${score} điểm). Vui lòng xác nhận đây là hai người khác nhau trùng tên trước khi phê duyệt.`
  );
  err.status = 422;
  err.statusCode = 422;
  err.code = 'DEDUP_CONFIRMATION_REQUIRED';
  err.isOperational = true;
  err.details = {
    dedup_score: score,
    threshold: 75,
    candidates,
  };
  return err;
}

/**
 * Tính điểm tương đồng đa tín hiệu giữa hồ sơ RAP và các thành viên CHINH_THUC trong tenant.
 */
async function evaluateMemberDuplication(db, {
  tenantId,
  profile = {},
  excludeMemberId = null,
}) {
  if (!tenantId) {
    return { maxScore: 0, requiresConfirmation: false, candidates: [] };
  }

  const spCore = profile.sp_core && typeof profile.sp_core === 'object' ? profile.sp_core : {};
  const spExt = profile.sp_extended && typeof profile.sp_extended === 'object' ? profile.sp_extended : {};

  const targetFullName = spCore.full_name || profile.full_name || '';
  const normTargetName = normalizeVietnameseText(targetFullName);
  if (!normTargetName) {
    return { maxScore: 0, requiresConfirmation: false, candidates: [] };
  }

  const targetBirthYear =
    spCore.birth_year != null && spCore.birth_year !== ''
      ? Number(spCore.birth_year)
      : profile.birth_year != null && profile.birth_year !== ''
        ? Number(profile.birth_year)
        : null;

  const targetParents = [
    spCore.primary_parent_name,
    spExt.father_name,
    spExt.mother_name,
    profile.father_name,
    profile.mother_name,
  ]
    .map(normalizeVietnameseText)
    .filter(Boolean);

  const targetBirthPlace = normalizeVietnameseText(
    spExt.birth_place || profile.birth_place || ''
  );

  // Truy vấn các thành viên CHINH_THUC trong cùng dòng họ để chấm điểm
  const existingMembers = await db.members.findMany({
    where: {
      tenant_id: tenantId,
      status: 'CHINH_THUC',
      deleted_at: null,
      ...(excludeMemberId ? { id: { not: excludeMemberId } } : {}),
    },
    select: {
      id: true,
      full_name: true,
      alias: true,
      gender: true,
      birth_year: true,
      is_alive: true,
      generation: true,
      birth_note: true,
      note: true,
      father: { select: { full_name: true } },
      mother: { select: { full_name: true } },
      branch: { select: { name: true } },
    },
    take: 500,
  });

  const candidates = [];

  for (const m of existingMembers) {
    let score = 0;
    const matchedSignals = [];

    const normMemberName = normalizeVietnameseText(m.full_name);
    if (normMemberName && normMemberName === normTargetName) {
      score += 40;
      matchedSignals.push('NAME_EXACT');
    } else {
      continue;
    }

    if (
      targetBirthYear != null &&
      m.birth_year != null &&
      Math.abs(Number(m.birth_year) - targetBirthYear) <= 1
    ) {
      score += 25;
      matchedSignals.push('BIRTH_YEAR');
    }

    const memberParents = [m.father?.full_name, m.mother?.full_name]
      .map(normalizeVietnameseText)
      .filter(Boolean);

    const normMemberNote = normalizeVietnameseText(m.note || '');
    const parentMatched =
      targetParents.length > 0 &&
      targetParents.some(
        (tp) =>
          memberParents.some((mp) => mp === tp) ||
          (normMemberNote && normMemberNote.includes(tp))
      );

    if (parentMatched) {
      score += 25;
      matchedSignals.push('PARENT_NAME');
    }

    const normMemberPlace = normalizeVietnameseText(m.birth_note || '');
    if (
      targetBirthPlace &&
      normMemberPlace &&
      (normMemberPlace.includes(targetBirthPlace) || targetBirthPlace.includes(normMemberPlace))
    ) {
      score += 10;
      matchedSignals.push('BIRTH_PLACE');
    }

    if (score >= 40) {
      candidates.push({
        memberId: m.id,
        fullName: m.full_name,
        alias: m.alias || null,
        gender: m.gender,
        birthYear: m.birth_year || null,
        isAlive: m.is_alive,
        generation: m.generation || null,
        fatherName: m.father?.full_name || null,
        motherName: m.mother?.full_name || null,
        branchName: m.branch?.name || null,
        birthPlace: m.birth_note || null,
        score,
        matchedSignals,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const maxScore = candidates.length > 0 ? candidates[0].score : 0;

  return {
    maxScore,
    requiresConfirmation: maxScore >= 75,
    candidates: candidates.slice(0, 5),
  };
}

/**
 * Chốt chặn Backend khi duyệt RP/OP:
 * Nếu điểm trùng >= 75 mà thiếu confirmDistinctPerson = true -> ném HTTP 422.
 */
async function assertNoUnconfirmedDuplicate(db, {
  tenantId,
  profile,
  claimedMemberId = null,
  isClanSetup = false,
  confirmDistinctPerson = false,
}) {
  if (claimedMemberId || isClanSetup || !tenantId) {
    return { maxScore: 0, requiresConfirmation: false, candidates: [] };
  }

  const result = await evaluateMemberDuplication(db, {
    tenantId,
    profile,
  });

  if (result.requiresConfirmation && !confirmDistinctPerson) {
    throw buildDedupError(result.maxScore, result.candidates);
  }

  return result;
}


function assertDeduplicationResolved(candidates = [], decisionPayload = {}) {
  const highRisk = (Array.isArray(candidates) ? candidates : []).filter(
    (c) => Number(c?.score || 0) >= 75
  );
  if (highRisk.length === 0) return { blocked: false };

  const confirmedDistinct = Boolean(
    decisionPayload?.confirm_distinct_person ||
    decisionPayload?.confirmDistinctPerson
  );
  const linkedExistingMemberId =
    decisionPayload?.target_existing_member_id ||
    decisionPayload?.existing_member_id ||
    decisionPayload?.member_id ||
    null;

  if (!confirmedDistinct && !linkedExistingMemberId) {
    const err = new Error(
      "Phát hiện thành viên trùng lặp với độ tương đồng >= 75%. Vui lòng chọn ghép vào hồ sơ có sẵn hoặc tick xác nhận đây là người khác biệt (confirm_distinct_person)."
    );
    err.status = 422;
    err.statusCode = 422;
    err.code = "DEDUPLICATION_CONFIRMATION_REQUIRED";
    err.details = {
      threshold: 75,
      matched_candidates: highRisk.map((c) => ({
        member_id: c.member_id || c.id,
        full_name: c.full_name,
        score: c.score,
      })),
    };
    throw err;
  }

  return { blocked: false, confirmedDistinct, linkedExistingMemberId };
}

module.exports = {
  assertDeduplicationResolved,
  normalizeVietnameseText,
  evaluateMemberDuplication,
  assertNoUnconfirmedDuplicate,
};
