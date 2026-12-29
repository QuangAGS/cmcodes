/**
 * ============================================================================
 * PATH       : src/modules/onboarding/spaf/legacyToSpafAdapter.js
 * DATETIME   : 2026-12-14T11:10:00+07:00
 * VERSION    : 1.0.0-NOP-V3.1-SLICE1
 * DESCRIPTION:
 * - Bộ chuyển đổi nâng cấp không phá hủy (Additive Non-Destructive) cho toàn bộ
 *   hồ sơ lịch sử (APPROVED/REJECTED) và hồ sơ In-Flight (DRAFT/SUBMITTED/
 *   UNDER_REVIEW/NEEDS_REVISION, bao gồm tài khoản test 0888888888) sang SPAF v2.0-NOP.
 * - Tuyệt đối không ghi đè hoặc xóa bỏ registration_profile, rap_seed hay các
 *   khóa metadata hiện hữu.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-29 (Phase 3 patch, CODE-GAP-22): Chuẩn hóa enum child_type sang tập canonical ('BIOLOGICAL', 'ADOPTIVE', ...) với bộ chuyển đổi tương thích ngược từ 'CON_DE'/'CON_NUOI' (Tuân thủ QX Q1-Q4).
 * - 2026-12-29 (Phase 1 patch, CODE-GAP-04): Gỡ 2 fallback âm thầm sang 'ANC-0' tại inferLegacyContextAndAnchor; chỉ trả về anchor_type khi dữ liệu gốc khai báo tường minh, còn lại trả null theo Fail-Closed (Tuân thủ QX Q1-Q4).
 * - 2026-12-14T11:10:00+07:00: Khởi tạo legacyToSpafAdapter.js bảo toàn 100% dữ liệu gốc & In-Flight (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

const { validateSpafPayload } = require('./spaf.schema');
const { toCanonicalSpaf, normalizePhoneE164 } = require('./spafMapper.service');

/**
 * - Mục đích: Suy luận mã ngữ cảnh NOP (CTX-01..06) và điểm neo (ANC-0..4) từ bản ghi onboarding_cases cũ.
 * - Lý do: Các bản ghi tạo trước NOP v3.1 dùng case_type (MEMBER_JOIN / CLAN_SETUP) và claim_mode.
 * - Cách giải quyết: Ánh xạ chính xác CLAN_SETUP -> CTX-05 (ANC-1), Claim -> CTX-02 (ANC-1),
 *                   Khai hộ (is_proxy) -> CTX-03, Gia nhập có điểm neo -> CTX-01 (ANC-1), chưa có -> CTX-04 (ANC-0).
 */
function normalizeLegacyChildType(raw) {
  const key = String(raw || '').trim().toUpperCase();
  const map = {
    CON_DE: 'BIOLOGICAL',
    BIOLOGICAL: 'BIOLOGICAL',
    CON_NUOI: 'ADOPTIVE',
    ADOPTIVE: 'ADOPTIVE',
    ADOPTED: 'ADOPTIVE',
    CON_DO_DAU: 'FOSTER',
    FOSTER: 'FOSTER',
    CON_RIENG: 'STEPCHILD',
    STEPCHILD: 'STEPCHILD',
    CON_DAU: 'DAUGHTER_IN_LAW',
    DAUGHTER_IN_LAW: 'DAUGHTER_IN_LAW',
    CON_RE: 'SON_IN_LAW',
    SON_IN_LAW: 'SON_IN_LAW',
    KHAC: 'OTHER',
    OTHER: 'OTHER',
  };
  return map[key] || 'BIOLOGICAL';
}

function inferLegacyContextAndAnchor(caseRecord, meta = {}) {
  if (meta.spaf?.context_code) {
    return {
      context_code: meta.spaf.context_code,
      anchor_type: meta.spaf.anchor_type || null,
    };
  }

  const caseType = String(caseRecord.case_type || '').toUpperCase();
  const claimMode = String(caseRecord.claim_mode || '').toUpperCase();
  const rp = meta.registration_profile && typeof meta.registration_profile === 'object'
    ? meta.registration_profile
    : {};

  if (caseType === 'CLAN_SETUP' || rp.claim_mode === 'CLAN_SETUP') {
    return { context_code: 'CTX-05', anchor_type: 'ANC-1' };
  }
  if (caseRecord.is_proxy === true) {
    return {
      context_code: 'CTX-03',
      anchor_type: caseRecord.primary_member_id ? 'ANC-1' : (rp.anchor_level || meta.anchor_level || null),
    };
  }
  if (
    claimMode === 'CLAIM_EXISTING' ||
    rp.claim_mode === 'CLAIM_EXISTING' ||
    rp.claimed_member_id ||
    meta.claimed_member_id
  ) {
    return { context_code: 'CTX-02', anchor_type: 'ANC-1' };
  }
  if (caseRecord.primary_member_id || rp.anchor_member_id || rp.father_id || rp.mother_id) {
    return { context_code: 'CTX-01', anchor_type: 'ANC-1' };
  }
  return { context_code: 'CTX-04', anchor_type: rp.anchor_level || meta.anchor_level || null };
}

/**
 * - Mục đích: Chuyển đổi danh sách thân nhân từ cấu trúc EM 3 lớp cũ (father, mother, paternal_grandfather...)
 *             sang mảng 5 vai trò trung tính của SPAF v2.0-NOP.
 * - Lý do: Đảm bảo không thất thoát thông tin Cha, Mẹ, Ông, Bà, Vợ/Chồng đã nhập ở hồ sơ cũ.
 * - Cách giải quyết: Trích xuất các khóa thân nhân cũ nếu có và gán role chuẩn {CHA, ME, ONG, BA, VO_CHONG}.
 */
function extractLegacyRelatives(rp = {}, meta = {}) {
  if (Array.isArray(rp.relatives) && rp.relatives.length > 0) return rp.relatives;
  if (Array.isArray(meta.relatives) && meta.relatives.length > 0) return meta.relatives;

  const extracted = [];
  const candidateMap = [
    { keys: ['father', 'father_profile'], role: 'CHA', nameKey: 'father_name' },
    { keys: ['mother', 'mother_profile'], role: 'ME', nameKey: 'mother_name' },
    { keys: ['paternal_grandfather', 'grandfather'], role: 'ONG', nameKey: 'grandfather_name' },
    { keys: ['paternal_grandmother', 'grandmother'], role: 'BA', nameKey: 'grandmother_name' },
    { keys: ['spouse', 'spouse_profile'], role: 'VO_CHONG', nameKey: 'spouse_name' },
  ];

  for (const item of candidateMap) {
    let foundObj = null;
    for (const k of item.keys) {
      if (rp[k] && typeof rp[k] === 'object') {
        foundObj = rp[k];
        break;
      }
    }
    if (foundObj) {
      extracted.push({
        role: item.role,
        ...foundObj,
      });
    } else if (rp[item.nameKey] && String(rp[item.nameKey]).trim()) {
      extracted.push({
        role: item.role,
        full_name: String(rp[item.nameKey]).trim(),
      });
    }
  }

  return extracted;
}

/**
 * - Mục đích: Bọc dữ liệu SPAF v2.0-NOP vào onboarding_cases.metadata một cách không phá hủy.
 * - Lý do: Tuân thủ QX Q3: giữ nguyên toàn bộ metadata gốc (registration_profile, rap_seed,
 *          offline_verifications, referral_history...) để không ảnh hưởng luồng cũ.
 * - Cách giải quyết: Kiểm tra idempotent; nếu chưa có metadata.spaf hợp lệ thì tạo mới và gắn kèm
 *                   legacy_snapshot để đối chiếu 100%.
 *
 * @param {object} caseRecord
 * @returns {{ upgraded: boolean, spaf: object, nextMetadata: object }}
 */
function adaptLegacyCaseToSpaf(caseRecord) {
  if (!caseRecord || typeof caseRecord !== 'object') {
    throw new Error('Bản ghi onboarding_cases không hợp lệ.');
  }

  const prevMeta =
    caseRecord.metadata && typeof caseRecord.metadata === 'object' && !Array.isArray(caseRecord.metadata)
      ? caseRecord.metadata
      : {};

  if (prevMeta.spaf && validateSpafPayload(prevMeta.spaf, { strict: false }).valid) {
    return {
      upgraded: false,
      spaf: prevMeta.spaf,
      nextMetadata: prevMeta,
    };
  }

  const rp =
    prevMeta.registration_profile && typeof prevMeta.registration_profile === 'object'
      ? prevMeta.registration_profile
      : {};
  const userObj = caseRecord.users && typeof caseRecord.users === 'object' ? caseRecord.users : {};
  const { context_code, anchor_type } = inferLegacyContextAndAnchor(caseRecord, prevMeta);

  const sourcePayload = {
    ...rp,
    full_name:
      rp.full_name ||
      prevMeta.full_name ||
      userObj.temp_full_name ||
      userObj.name ||
      '',
    gender: rp.gender || 'NAM',
    is_alive: rp.is_alive !== undefined ? rp.is_alive : true,
    birth_day: rp.birth_day ?? '',
    birth_month: rp.birth_month ?? '',
    birth_year: rp.birth_year ?? userObj.temp_birth_year ?? '',
    is_birth_lunar: Boolean(rp.is_birth_lunar),
    birth_note: rp.birth_note || '',
    death_day: rp.death_day ?? '',
    death_month: rp.death_month ?? '',
    death_year: rp.death_year ?? '',
    is_death_lunar: rp.is_death_lunar !== false,
    death_note: rp.death_note || '',
    is_clan: typeof rp.is_clan === 'boolean' ? rp.is_clan : null,
    child_type: normalizeLegacyChildType(rp.child_type || userObj.temp_relationship),
    alias: rp.alias || rp.alias_name || '',
    origin_address_obj: rp.origin_address_obj || rp.birth_place_obj || null,
    birth_place: rp.birth_place || '',
    residence_address_obj: rp.residence_address_obj || rp.current_residence_obj || null,
    current_residence: rp.current_residence || userObj.temp_address || '',
    phone: normalizePhoneE164(rp.phone || userObj.phone),
    email: rp.email || userObj.email || null,
    social_links: Array.isArray(rp.social_links) ? rp.social_links : undefined,
    note: rp.note || userObj.temp_note || '',
    context_code,
    anchor_type,
    target_tenant_id: caseRecord.tenant_id || rp.tenantId || rp.tenant_id || null,
    target_branch_id: caseRecord.primary_branch_id || rp.branch_id || null,
    target_anchor_member_id:
      caseRecord.primary_member_id ||
      rp.claimed_member_id ||
      prevMeta.claimed_member_id ||
      null,
    generation: rp.generation ?? null,
    clan_setup_info:
      context_code === 'CTX-05'
        ? {
            clanName: prevMeta.clanName || rp.clanName || '',
            tenantSlug: prevMeta.tenantSlug || rp.tenantSlug || '',
            description: prevMeta.description || rp.description || '',
          }
        : null,
    relatives: extractLegacyRelatives(rp, prevMeta),
  };

  const spaf = toCanonicalSpaf(sourcePayload);

  const nextMetadata = {
    ...prevMeta,
    spaf,
    legacy_snapshot: prevMeta.legacy_snapshot || {
      captured_at: new Date().toISOString(),
      source_status: caseRecord.status || null,
      source_case_type: caseRecord.case_type || null,
      raw_metadata: prevMeta,
    },
  };

  return {
    upgraded: true,
    spaf,
    nextMetadata,
  };
}

/**
 * - Mục đích: Thực thi nâng cấp hàng loạt hồ sơ In-Flight sang SPAF v2.0-NOP trong một transaction nguyên tử.
 * - Lý do: Tuân thủ QX Q3: truy vấn phạm vi khóa chặt deleted_at: null và ghi toàn bộ qua basePrisma.$transaction.
 * - Cách giải quyết: Hỗ trợ chế độ dryRun (mặc định true) và chỉ cập nhật cột metadata của các bản ghi chưa có spaf.
 *
 * @param {import('@prisma/client').PrismaClient} basePrisma
 * @param {{ dryRun?: boolean, statuses?: string[] }} [options={}]
 */
async function migrateInFlightCasesBatch(basePrisma, options = {}) {
  const {
    dryRun = true,
    statuses = ['DRAFT', 'PENDING_VERIFICATION', 'PROFILE_COMPLETED', 'FAMILY_TREE_DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'NEEDS_REVISION'],
  } = options;

  const cases = await basePrisma.onboarding_cases.findMany({
    where: {
      deleted_at: null,
      status: { in: statuses },
    },
    include: {
      users: {
        select: {
          id: true,
          phone: true,
          email: true,
          name: true,
          temp_full_name: true,
          temp_birth_year: true,
          temp_address: true,
          temp_relationship: true,
          temp_note: true,
        },
      },
    },
    orderBy: { created_at: 'asc' },
  });

  const summary = {
    dry_run: dryRun,
    scanned: cases.length,
    upgraded: 0,
    already_compliant: 0,
    items: [],
  };

  const txOperations = [];

  for (const row of cases) {
    const adapted = adaptLegacyCaseToSpaf(row);
    if (!adapted.upgraded) {
      summary.already_compliant += 1;
      summary.items.push({
        id: row.id,
        status: row.status,
        phone: row.users?.phone || null,
        action: 'ALREADY_COMPLIANT',
      });
      continue;
    }

    summary.upgraded += 1;
    summary.items.push({
      id: row.id,
      status: row.status,
      phone: row.users?.phone || null,
      context_code: adapted.spaf.context_code,
      anchor_type: adapted.spaf.anchor_type,
      action: dryRun ? 'DRY_RUN_WOULD_UPGRADE' : 'UPGRADED_TO_SPAF_V2',
    });

    if (!dryRun) {
      txOperations.push(
        basePrisma.onboarding_cases.update({
          where: { id: row.id },
          data: { metadata: adapted.nextMetadata },
        })
      );
    }
  }

  if (!dryRun && txOperations.length > 0) {
    await basePrisma.$transaction(txOperations);
  }

  return summary;
}

module.exports = {
  normalizeLegacyChildType,
  inferLegacyContextAndAnchor,
  extractLegacyRelatives,
  adaptLegacyCaseToSpaf,
  migrateInFlightCasesBatch,
};
