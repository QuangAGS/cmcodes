/**
 * PATH       : src/modules/auth/auth.service.js
 * DATETIME   : 2026-12-12T11:20:00+07:00
 * VERSION    : 20.15.1-QX-MULTIHOME-AUDIT
 * DESCRIPTION:
 * - [PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.1 Lát 1]:
 *   + registerUser & submitRegistrationRevision: Đóng gói và lưu trữ SSOT `rap_seed`
 *     (`rap_version: "2.1"`, `sp_core`, `sp_extended`, `needs_unanchored_grant`) vào `onboarding_cases.metadata.rap_seed`.
 *   + queryReviewableUsers: Đánh giá điểm trùng đa tín hiệu (`dedupCheck`) và trả kèm `rapSeed` cho UI duyệt.
 *   + processUserApproval: Chặn HTTP 422 (`DEDUP_CONFIRMATION_REQUIRED`) nếu `dedupScore >= 75` mà thiếu
 *     `confirmDistinctPerson = true`; bọc toàn bộ duyệt `DA_DUYET`, cấp `UNANCHORED_GRANT` (Pre-checked Grant)
 *     và ghi `source_onboarding_case_id` vào `user_member_links.metadata` trong 1 DB Transaction ACID.
 * - [AMEND-RP-OP-2026-02 V1.5.0] Lát 0 + Lát 3 Multi-Home SSOT.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-29 (Phase 2 patch, CODE-GAP-08): Chặn Fail-Closed HTTP 422 GUEST_SECTION_REPLIES_REQUIRED khi EU nộp lại hồ sơ NEEDS_REVISION thiếu giải trình theo từng mục đã bị bút phê trong revision_section_notes (Tuân thủ QX Q1-Q4).
 * - 2026-12-29 (Phase 1 patch, CODE-GAP-10): Chuyển thông báo duyệt/từ chối trong processUserApproval từ basePrisma.notifications.create sang notificationOrchestrator.emit sau commit (Tuân thủ QX Q1-Q4).
 * - 2026-12-29 (Phase 0 blocker patch, CODE-GAP-02 / G-02): processUserApproval đồng bộ rap_seed / registration_profile về ANC-0 (anchor_level + anchor_type) khi DOWNGRADED_TO_ANC0 để seed cũ không ghi đè spaf đã hạ cấp; lỗi handoff được ném lại để rollback transaction (Tuân thủ QX Q1-Q4).
 * - 2026-12-12 (20.16.4-UAT-IMP13-SAMF-EXTENDED-HYDRATION): Đồng bộ và bảo toàn 100% trường mở rộng SAMF (alias_name, birth_place_obj, origin_address_obj, current_residence_obj, residence_address_obj, sp_extended) trong normalizeIncomingRegistrationProfile và loginUser (ACCOUNT_CHO_DUYET / NEEDS_REVISION) (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-11 (20.16.3-UAT-BUG12-SAVE-ENTER-LOG): Bổ sung log [DRAFT-AUDIT-BE][SAVE-ENTER] ngay đầu hàm saveRegistrationDraftByToken để xác nhận request PUT từ Frontend (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-11 (20.16.2-UAT-BUG12-DRAFT-AUDIT-LOGS): Bổ sung log kiểm soát cấu trúc các trường mở rộng (alias_name, birth_place, current_residence, sp_extended) khi lưu và đọc bản nháp (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-10 (20.16.1-UAT-BUG10-CHILD-TYPE-MAP): Ánh xạ tương thích BIOLOGICAL/DAUGHTER_IN_LAW/... sang CON_DE/CON_DAU/... trong normalizeIncomingRegistrationProfile (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-10 (20.16.0-UAT-IMP10-11-REGISTER-DRAFT-QX): Hỗ trợ identifier (SĐT hoặc Email) khi đăng ký, bổ sung cơ chế lưu nháp DRAFT 72h kèm draft_token (Magic Link/QR) và hợp nhất transaction khi nộp chính thức (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-11-23 (20.14.0): UAT Bug 12 shared address.
 * - 2026-12-01 (20.15.0): Triển khai Lát 1 (RAP Seed SSOT, Deduplication >= 75 gate, Pre-checked Grant).
 * - 2026-12-03 (20.15.1): Bổ sung audit_logs cho user_member_links khi phê duyệt hồ sơ Multi-Home.
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

// [CODE-GAP-02 / G-02] Hạ cấp điểm neo về ANC-0: ghi đè cả anchor_level và anchor_type (kể cả anchor_spec lồng).
function downgradeSpafAnchorsToAnc0(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const next = { ...obj, anchor_level: 'ANC-0', anchor_type: 'ANC-0' };
  if (obj.anchor_spec && typeof obj.anchor_spec === 'object') {
    next.anchor_spec = {
      ...obj.anchor_spec,
      anchor_level: 'ANC-0',
      anchor_type: 'ANC-0',
      anchor_resolution_status: 'DOWNGRADED_TO_ANC0',
    };
  }
  if (obj.lineage_and_family && typeof obj.lineage_and_family === 'object') {
    next.lineage_and_family = downgradeSpafAnchorsToAnc0(obj.lineage_and_family);
  }
  return next;
}

function downgradeRapSeedToAnc0(seed) {
  const base = seed && typeof seed === 'object' ? seed : {};
  const next = downgradeSpafAnchorsToAnc0(base);
  if (base.mfo_bootstrap_seed && typeof base.mfo_bootstrap_seed === 'object') {
    next.mfo_bootstrap_seed = {
      ...downgradeSpafAnchorsToAnc0(base.mfo_bootstrap_seed),
      mfo_flow_id: 'UNANCHORED_5L',
    };
  }
  return next;
}

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const { creatorStamp } = require('../members/profileAccess.service.js');
const { basePrisma, prisma, PRISMA_SELECTS } = require('../../lib/prisma.js');
const authLogService = require('./authLog.service');
const { cleanInput, formatNumericSlug } = require('../../shared/utils/slug.utils');
const securityConfig = require('../../config/securityConfig');

const onboardingService = require('../../services/onboarding.service');
const businessLogger = require('../../services/ledger.service');
const auditService = require('../../services/audit.service');
const emailService = require('../../services/email.service');

const {
  propagateFromRegistration,
} = require('../notifications/services/communicationPropagation.service');

const notificationOrchestrator = require(
  '../notifications/orchestrator/notificationOrchestrator'
);

const notificationBuilder = require('../notifications/services/notification-builder');
const { validateRegistrationProfile } = require('./registrationValidator');
const {
  onboardingConsentAndRulesService,
} = require('../onboarding/onboardingConsentAndRules.service');
const {
  assertCanCreateNewClan,
  buildSandboxInitialConfigs,
  evaluateTenantSandboxLifecycle,
  computeSandboxLifecycleInfo,
} = require('../tenants/sandboxLifecycle.service');
const { upsertAddress } = require('../profile/profile.service.js');
const {
  evaluateMemberDuplication,
  assertNoUnconfirmedDuplicate,
} = require('../onboarding/deduplication.service');
const { buildRapSeedPayload } = require('../onboarding/rapSeed.helper');
const { setUnanchoredGrant } = require('../mfo/mfo.grant');
const { membershipLinkService } = require('../membership/membershipLink.service');

const VALID_MEMBER_GENDERS = new Set(['NAM', 'NU', 'KHAC']);
const VALID_MEMBER_ROLES = new Set([
  'TRUONG_TOC',
  'TRUONG_NGANH',
  'TRUONG_CHI',
  'THANH_VIEN',
  'TRUONG_HO',
  'KHAC',
]);
const VALID_MEMBER_CHILD_TYPES = new Set([
  'CON_DE',
  'CON_DAU',
  'CON_RE',
  'CON_NUOI',
  'CON_DO_DAU',
  'CON_RIENG',
  'KHAC',
]);

const hashResetSecret = (value) => {
  return crypto
    .createHash('sha256')
    .update(String(value))
    .digest('hex');
};

function resolveSwitchExpiresIn(authHeader) {
  const raw = (authHeader || '').replace(/^Bearer\s+/i, '').trim();
  const decoded = raw ? jwt.decode(raw) : null;
  const now = Math.floor(Date.now() / 1000);
  const ceiling = now + 12 * 3600;

  if (decoded?.exp && decoded.exp > now) {
    return Math.max(60, Math.min(decoded.exp, ceiling) - now);
  }
  return 8 * 3600;
}

/**
 * [UAT-Bug10-QX] Ánh xạ tương thích ngược enum DB ('BIOLOGICAL'...) sang enum form ('CON_DE'...)
 * - Mục đích: Tự động chuyển đổi mã quan hệ từ cây gia phả (BIOLOGICAL, DAUGHTER_IN_LAW...)
 *   sang mã chuẩn của hồ sơ đăng ký (CON_DE, CON_DAU...) ở tầng Backend.
 * - Lý do: Hồ sơ lưu tạm hoặc nhánh CLAIM_EM có thể truyền 'BIOLOGICAL' khiến
 *   normalizeIncomingRegistrationProfile từ chối với lỗi không hợp lệ.
 * - Cách giải quyết: Chuẩn hóa trước khi kiểm tra danh sách cho phép.
 */
const LEGACY_DB_CHILD_TYPE_TO_FORM = {
  BIOLOGICAL: 'CON_DE',
  DAUGHTER_IN_LAW: 'CON_DAU',
  SON_IN_LAW: 'CON_RE',
  ADOPTED: 'CON_NUOI',
  GODCHILD: 'CON_DO_DAU',
  OTHER: 'KHAC',
};

function normalizeIncomingRegistrationProfile(payload, logIdentifier) {
  const { registration_profile, ...userData } = payload || {};
  console.warn('[REV-AUDIT-BE][NORMALIZE-IN]', {
    hasRegProfileObj: Boolean(registration_profile && typeof registration_profile === 'object'),
    regProfileKeys: registration_profile && typeof registration_profile === 'object' ? Object.keys(registration_profile) : [],
    topLevelKeys: Object.keys(userData || {}).filter((k) => k !== 'password'),
    alias: registration_profile?.alias || registration_profile?.alias_name || userData?.alias || userData?.alias_name || null,
    hasBirthPlaceObj: Boolean(registration_profile?.birth_place_obj || registration_profile?.origin_address_obj || userData?.birth_place_obj),
    hasResidenceObj: Boolean(registration_profile?.current_residence_obj || registration_profile?.residence_address_obj || userData?.current_residence_obj),
    hasSpExtended: Boolean(registration_profile?.sp_extended || userData?.sp_extended),
  });
  if (registration_profile && typeof registration_profile === 'object') {
    const resolvedAlias = String(
      registration_profile.alias ?? registration_profile.alias_name ?? ''
    ).trim();
    const resolvedOriginObj =
      registration_profile.origin_address_obj || registration_profile.birth_place_obj || undefined;
    const resolvedResidenceObj =
      registration_profile.residence_address_obj ||
      registration_profile.current_residence_obj ||
      undefined;
    const resolvedResidenceText =
      registration_profile.address || registration_profile.current_residence || undefined;

    return validateRegistrationProfile({
      ...registration_profile,
      ...(resolvedAlias ? { alias: resolvedAlias, alias_name: resolvedAlias } : {}),
      ...(resolvedOriginObj
        ? { origin_address_obj: resolvedOriginObj, birth_place_obj: resolvedOriginObj }
        : {}),
      ...(resolvedResidenceObj
        ? {
            residence_address_obj: resolvedResidenceObj,
            current_residence_obj: resolvedResidenceObj,
          }
        : {}),
      ...(resolvedResidenceText
        ? { address: resolvedResidenceText, current_residence: resolvedResidenceText }
        : {}),
      phone: registration_profile.phone || logIdentifier || undefined,
      email: registration_profile.email || userData.email || undefined,
    });
  }

  return validateRegistrationProfile({
    full_name: userData.temp_full_name || userData.full_name || userData.name || 'Thành viên mới',
    alias: userData.alias,
    gender: userData.gender || 'NAM',
    birth_year: userData.temp_birth_year
      ? parseInt(userData.temp_birth_year, 10)
      : userData.birth_year
        ? parseInt(userData.birth_year, 10)
        : undefined,
    birth_month: userData.birth_month ? parseInt(userData.birth_month, 10) : undefined,
    birth_day: userData.birth_day ? parseInt(userData.birth_day, 10) : undefined,
    birth_place: userData.birth_place,
    death_year: userData.death_year ? parseInt(userData.death_year, 10) : undefined,
    is_alive: userData.is_alive !== undefined ? userData.is_alive : true,
    generation: userData.generation ? parseInt(userData.generation, 10) : undefined,
    member_role: userData.member_role || 'THANH_VIEN',
    branch_name: userData.temp_branch_name || userData.branch_name,
    father_name: userData.temp_father_name || userData.father_name,
    mother_name: userData.mother_name,
    grandfather_name: userData.temp_grandfather_name || userData.grandfather_name,
    grandmother_name: userData.grandmother_name,
    address: userData.temp_address || userData.address,
    note: userData.temp_note || userData.note,
    claimed_member_id: userData.claimed_member_id || undefined,
    proof_documents: Array.isArray(userData.proof_documents) ? userData.proof_documents : undefined,
    phone: logIdentifier || undefined,
    email: userData.email || undefined,
    social_profiles: userData.temp_social_profiles || userData.social_profiles || {},
    social_links: Array.isArray(userData.social_links) ? userData.social_links : undefined,
    referrer_name: userData.referrer_name || undefined,
    referrer_phone: userData.referrer_phone || undefined,
    referrer_phone_country: userData.referrer_phone_country || undefined,
    referrer_info:
      userData.referrer_info && typeof userData.referrer_info === 'object'
        ? userData.referrer_info
        : undefined,
    elder_name: userData.elder_name || undefined,
    elder_phone: userData.elder_phone || undefined,
    setup_purpose: userData.setup_purpose || undefined,
    known_generations: userData.known_generations || undefined,
    earliest_ancestor_name: userData.earliest_ancestor_name || undefined,
    clan_origin_place: userData.clan_origin_place || undefined,
    child_type: userData.child_type || undefined,
    temp_relationship: userData.temp_relationship || undefined,
    claim_mode: userData.claim_mode || undefined,
    claim_verification:
      userData.claim_verification && typeof userData.claim_verification === 'object'
        ? userData.claim_verification
        : undefined,
    agreed_rules:
      userData.agreed_rules !== undefined ? Boolean(userData.agreed_rules) : undefined,
    agreed_rules_snapshot: userData.agreed_rules_snapshot || undefined,
    agreed_tos_version: userData.agreed_tos_version || undefined,
    agreed_clan_rules_version:
      userData.agreed_clan_rules_version != null
        ? Number(userData.agreed_clan_rules_version)
        : undefined,
    anchor_discovery_status: userData.anchor_discovery_status || undefined,
    needs_unanchored_grant:
      userData.needs_unanchored_grant !== undefined
        ? Boolean(userData.needs_unanchored_grant)
        : undefined,
    suggested_lot_title: userData.suggested_lot_title || undefined,
    source_citation: userData.source_citation || undefined,
    rap_scope: userData.rap_scope || undefined,
    sp_core:
      userData.sp_core && typeof userData.sp_core === 'object'
        ? userData.sp_core
        : undefined,
    sp_extended:
      userData.sp_extended && typeof userData.sp_extended === 'object'
        ? userData.sp_extended
        : undefined,
  });
}

function resolveMemberClanRelation(member) {
  if (!member) {
    return { isClan: null, childType: null };
  }
  const isClan = member.is_clan !== false;
  const hasClanWife = (member.marriages_as_husband || []).some(
    (m) =>
      m.members_marriages_wife_idTomembers &&
      m.members_marriages_wife_idTomembers.is_clan !== false
  );
  const hasClanHusband = (member.marriages_as_wife || []).some(
    (m) =>
      m.members_marriages_husband_idTomembers &&
      m.members_marriages_husband_idTomembers.is_clan !== false
  );
  const isMarriedToClanMember = hasClanWife || hasClanHusband;

  if (!isClan) {
    if (
      member.child_type === 'CON_RE' ||
      member.child_type === 'CON_DAU' ||
      member.child_type === 'KHAC'
    ) {
      return { isClan: false, childType: member.child_type };
    }
    if (isMarriedToClanMember || member.child_type === 'CON_DE' || !member.child_type) {
      const inferred =
        member.gender === 'NAM'
          ? 'CON_RE'
          : member.gender === 'NU'
            ? 'CON_DAU'
            : 'KHAC';
      return { isClan: false, childType: inferred };
    }
    return { isClan: false, childType: member.child_type };
  }

  return {
    isClan: true,
    childType: member.child_type || 'CON_DE',
  };
}

/**
 * ============================================================================
 * [UAT-IMP10/11] HELPER NHẬN DIỆN IDENTIFIER & QUẢN LÝ BẢN NHÁP ĐĂNG KÝ (72H)
 * - Mục đích: Cho phép Guest dùng chung 1 trường "Số điện thoại hoặc Email" ở
 *   Bước 1, tạo/khôi phục bản nháp onboarding_cases (status = DRAFT, TTL 72h)
 *   kèm draft_token 128-bit cho Magic Link / QR.
 * - Lý do: Ngăn chặn Bot ngay từ Bước 1 bằng hạ tầng Anti-Bot sẵn có, đồng
 *   thời giúp người cao tuổi không phải tự ghi nhớ thông tin khi chuyển thiết bị.
 * - Cách giải quyết: Tách identifier theo ký tự '@', cô lập bản nháp bằng bộ
 *   khóa (process_kind='REGISTER', case_type='MEMBER_JOIN', status='DRAFT',
 *   metadata.source='REGISTER_DRAFT') và khóa trần hết hạn 72 giờ.
 * ============================================================================
 */
const REGISTER_DRAFT_TTL_HOURS = 72;
const REGISTER_DRAFT_SOURCE = 'REGISTER_DRAFT';

function resolveRegistrationIdentifier(payload = {}) {
  const rawIdentifier = String(
    payload.identifier || payload.phone || payload.email || ''
  ).trim();
  const country = payload.phoneCountry || 'VN';

  if (!rawIdentifier) {
    const err = new Error('Vui lòng nhập Số điện thoại hoặc Email đăng nhập.');
    err.status = 400;
    err.code = 'IDENTIFIER_REQUIRED';
    throw err;
  }

  if (rawIdentifier.includes('@')) {
    const cleanEmail = cleanInput(rawIdentifier, 'email');
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const err = new Error('Địa chỉ Email chưa đúng định dạng (ví dụ: ten@gmail.com).');
      err.status = 400;
      err.code = 'INVALID_EMAIL';
      throw err;
    }
    return {
      isEmail: true,
      email: cleanEmail,
      phone: null,
      primaryIdentifier: cleanEmail,
    };
  }

  const cleanPhone = cleanInput(rawIdentifier, 'phone', country);
  if (!cleanPhone) {
    const err = new Error('Số điện thoại chưa đúng định dạng hợp lệ.');
    err.status = 400;
    err.code = 'INVALID_PHONE';
    throw err;
  }

  return {
    isEmail: false,
    email: null,
    phone: cleanPhone,
    primaryIdentifier: cleanPhone,
  };
}

function isRegisterDraftExpired(caseRecord) {
  if (!caseRecord) return true;
  const meta =
    caseRecord.metadata && typeof caseRecord.metadata === 'object'
      ? caseRecord.metadata
      : {};
  if (meta.draft_expires_at) {
    const expMs = new Date(meta.draft_expires_at).getTime();
    if (!Number.isNaN(expMs) && expMs <= Date.now()) {
      return true;
    }
  }
  const updatedMs = caseRecord.updated_at
    ? new Date(caseRecord.updated_at).getTime()
    : 0;
  if (updatedMs > 0 && Date.now() - updatedMs > REGISTER_DRAFT_TTL_HOURS * 3600 * 1000) {
    return true;
  }
  return false;
}

function buildMemberNoteFromProfile(profile = {}) {
  const parts = [];
  if (profile.father_name) parts.push(`Cha: ${profile.father_name}`);
  if (profile.mother_name) parts.push(`Mẹ: ${profile.mother_name}`);
  if (profile.grandfather_name) parts.push(`Ông nội: ${profile.grandfather_name}`);
  if (profile.grandmother_name) parts.push(`Bà nội: ${profile.grandmother_name}`);
  if (profile.branch_name) parts.push(`Chi/Nhánh khai báo: ${profile.branch_name}`);
  if (profile.address) parts.push(`Địa chỉ khai báo: ${profile.address}`);
  if (profile.note) parts.push(String(profile.note).trim());

  const combined = parts.join(' | ');
  return combined ? combined.slice(0, 1024) : null;
}

const authService = {
  checkLockStatus: async (user) => {
    if (!user) return { isLocked: false };

    if (user.status === 'BI_CAM') {
      return {
        isLocked: true,
        isPermanent: true,
        lockType: 'PERMANENT',
        reasonCode: 'ACCOUNT_BANNED',
      };
    }

    if (user.status === 'BI_KHOA') {
      let lockedUntilDate = null;
      if (user.locked_until) {
        try {
          lockedUntilDate = new Date(user.locked_until);
        } catch (e) {
          lockedUntilDate = null;
        }
      }

      const now = new Date();
      const hasValidLockTime =
        lockedUntilDate &&
        !isNaN(lockedUntilDate.getTime()) &&
        lockedUntilDate > now;

      const hasPreLockStatus =
        !!user.pre_lock_status &&
        user.pre_lock_status !== '' &&
        user.pre_lock_status !== null &&
        user.pre_lock_status !== 'null';

      if (!hasValidLockTime || !hasPreLockStatus) {
        return {
          isLocked: true,
          isPermanent: true,
          lockType: 'PERMANENT',
          reasonCode: 'INVALID_LOCK_STATE',
        };
      }

      const minutesLeft = Math.ceil((lockedUntilDate - now) / 60000);
      return {
        isLocked: true,
        isPermanent: false,
        minutesLeft: Math.max(1, minutesLeft),
        lockType: 'TEMPORARY',
        reasonCode: 'TOO_MANY_ATTEMPTS',
      };
    }

    return { isLocked: false };
  },

  loginUser: async (identifier, password, extraData) => {
    const rawId = String(identifier || '').trim();
    const normalizedLoginPhone =
      rawId && !rawId.includes('@') ? cleanInput(rawId, 'phone') : '';
    const loginOrClauses = [
      { email: rawId },
      { phone: rawId },
      ...(normalizedLoginPhone && normalizedLoginPhone !== rawId
        ? [{ phone: normalizedLoginPhone }]
        : []),
    ];

    const user = await basePrisma.users.findFirst({
      where: {
        OR: loginOrClauses,
        deleted_at: null,
      },
      include: {
        tenants: true,
        user_member_links: {
          where: { deleted_at: null },
          include: {
            tenant: {
              select: {
                id: true,
                name: true,
                slug: true,
                status: true,
                logo_url: true,
                slogan: true,
                social_configs: true,
              },
            },
            member: {
              select: {
                id: true,
                full_name: true,
                generation: true,
                status: true,
                role: true,
              },
            },
          },
          orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
        },
      },
    });

    if (!user) {
      const error = new Error('Thông tin tài khoản đăng nhập hoặc mật khẩu không chính xác.');
      error.status = 401;
      error.code = 'INVALID_CREDENTIALS';
      throw error;
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      const error = new Error('Thông tin tài khoản đăng nhập hoặc mật khẩu không chính xác.');
      error.status = 401;
      error.code = 'INVALID_CREDENTIALS';
      throw error;
    }

    const lockInfo = await authService.checkLockStatus(user);
    if (lockInfo.isLocked) {
      const error = new Error(
        lockInfo.isPermanent
          ? 'Tài khoản đã bị cấm hoặc khóa vĩnh viễn. Vui lòng liên hệ hỗ trợ.'
          : `Tài khoản tạm khóa. Vui lòng thử lại sau ${lockInfo.minutesLeft || 1} phút.`
      );
      error.status = 423;
      error.code = lockInfo.isPermanent ? 'ACCOUNT_BANNED' : 'ACCOUNT_LOCKED';
      error.isPermanent = lockInfo.isPermanent;
      error.minutesLeft = lockInfo.minutesLeft || 0;
      error.lockType = lockInfo.lockType;
      error.reasonCode = lockInfo.reasonCode;
      throw error;
    }

    const draftLink = user.user_member_links?.find((l) => l.status === 'DRAFT');
    const isSandboxAllowed = Boolean(draftLink);

    if (user.status === 'CHO_DUYET' && !isSandboxAllowed) {
      let reviewNote = null;
      let caseStatus = null;
      let caseId = null;
      let caseMetadata = null;

      try {
        const openCase = await basePrisma.onboarding_cases.findFirst({
          where: {
            user_id: user.id,
            deleted_at: null,
            process_kind: 'REGISTER',
            status: {
              in: [
                'SUBMITTED',
                'UNDER_REVIEW',
                'NEEDS_REVISION',
                'DRAFT',
                'PROFILE_COMPLETED',
                'FAMILY_TREE_DRAFT',
              ],
            },
          },
          orderBy: { created_at: 'desc' },
        });

        if (openCase) {
          reviewNote = openCase.review_note
            ? String(openCase.review_note).trim() || null
            : null;
          caseStatus = openCase.status;
          caseId = openCase.id;
          caseMetadata =
            openCase.metadata && typeof openCase.metadata === 'object'
              ? openCase.metadata
              : null;
        }
      } catch (caseErr) {
        console.error('[LOGIN][CHO_DUYET][CASE]', caseErr.message || caseErr);
      }

      const canEdit = caseStatus === 'NEEDS_REVISION' && !!reviewNote;
      const profileFromCase =
        caseMetadata?.registration_profile &&
        typeof caseMetadata.registration_profile === 'object'
          ? caseMetadata.registration_profile
          : {};
      const seedSpExtended =
        caseMetadata?.rap_seed?.sp_extended &&
        typeof caseMetadata.rap_seed.sp_extended === 'object'
          ? caseMetadata.rap_seed.sp_extended
          : {};
      const hydratedSamfFromCase = {
        ...profileFromCase,
        ...(profileFromCase.alias || profileFromCase.alias_name
          ? {
              alias: profileFromCase.alias || profileFromCase.alias_name,
              alias_name: profileFromCase.alias_name || profileFromCase.alias,
            }
          : {}),
        ...(profileFromCase.origin_address_obj || profileFromCase.birth_place_obj
          ? {
              origin_address_obj:
                profileFromCase.origin_address_obj || profileFromCase.birth_place_obj,
              birth_place_obj:
                profileFromCase.birth_place_obj || profileFromCase.origin_address_obj,
            }
          : {}),
        ...(profileFromCase.residence_address_obj || profileFromCase.current_residence_obj
          ? {
              residence_address_obj:
                profileFromCase.residence_address_obj ||
                profileFromCase.current_residence_obj,
              current_residence_obj:
                profileFromCase.current_residence_obj ||
                profileFromCase.residence_address_obj,
            }
          : {}),
        ...(profileFromCase.address || profileFromCase.current_residence
          ? {
              address: profileFromCase.address || profileFromCase.current_residence,
              current_residence:
                profileFromCase.current_residence || profileFromCase.address,
            }
          : {}),
        sp_extended: {
          ...seedSpExtended,
          ...(profileFromCase.sp_extended &&
          typeof profileFromCase.sp_extended === 'object'
            ? profileFromCase.sp_extended
            : {}),
        },
      };

      const hydratedCaseMetadata = caseMetadata
        ? {
            ...caseMetadata,
            registration_profile: hydratedSamfFromCase,
          }
        : null;

      console.warn('[REV-AUDIT-BE][LOGIN-LOAD]', {
        caseId,
        caseStatus,
        canEdit,
        rawRegProfileKeys: Object.keys(profileFromCase || {}),
        hydratedSamfKeys: Object.keys(hydratedSamfFromCase || {}),
        alias: hydratedSamfFromCase?.alias || hydratedSamfFromCase?.alias_name || null,
        birth_place: hydratedSamfFromCase?.birth_place || null,
        hasBirthPlaceObj: Boolean(hydratedSamfFromCase?.birth_place_obj || hydratedSamfFromCase?.origin_address_obj),
        current_residence: hydratedSamfFromCase?.current_residence || hydratedSamfFromCase?.address || null,
        hasResidenceObj: Boolean(hydratedSamfFromCase?.current_residence_obj || hydratedSamfFromCase?.residence_address_obj),
        socialLinksCount: Array.isArray(hydratedSamfFromCase?.social_links) ? hydratedSamfFromCase.social_links.length : 0,
        spExtendedKeys: Object.keys(hydratedSamfFromCase?.sp_extended || {}),
      });

      const revSectionNotesObj =
        caseMetadata?.revision_section_notes &&
        typeof caseMetadata.revision_section_notes === 'object'
          ? caseMetadata.revision_section_notes
          : {};
      const revSectionCodes = Object.keys(revSectionNotesObj).filter((k) =>
        String(revSectionNotesObj[k] || '').trim()
      );
      const revCodesLabel = revSectionCodes.length > 0 ? revSectionCodes.join(', ') : '';

      const error = new Error(
        canEdit
          ? revCodesLabel
            ? `Bác cần giải trình theo bút phê của Ban Quản trị tại các mục: ${revCodesLabel}.`
            : 'Ban Quản trị có góp ý. Bác vui lòng xem và bổ sung hồ sơ.'
          : 'Hồ sơ của bác đang chờ Ban Quản trị phê duyệt. Vui lòng quay lại sau.'
      );
      error.status = 423;
      error.code = 'ACCOUNT_CHO_DUYET';
      error.reviewNote = reviewNote;
      error.canEdit = canEdit;
      error.caseStatus = caseStatus;
      error.caseId = caseId;
      error.caseMetadata = hydratedCaseMetadata;
      error.tempSnapshot = {
        ...hydratedSamfFromCase,
        phone: user.phone || null,
        email: user.email || null,
        // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
        tenant_id: user.tenant_id || null,
        // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
        tenantId: user.tenant_id || null,
        clanName: user.tenants?.name || null,
        tenantSlug: user.tenants?.slug || null,
        description: user.tenants?.description || null,
        role: user.role || null,
        isNewClan: user.role === 'CLAN_ADMIN',
      };
      throw error;
    }

    if (user.status === 'TU_CHOI') {
      let isFinalRejection = false;
      try {
        const rejectedCase = await basePrisma.onboarding_cases.findFirst({
          where: {
            user_id: user.id,
            status: 'REJECTED',
            deleted_at: null,
            process_kind: 'REGISTER',
          },
          orderBy: { created_at: 'desc' },
          select: { metadata: true },
        });
        const meta =
          rejectedCase?.metadata && typeof rejectedCase.metadata === 'object'
            ? rejectedCase.metadata
            : {};
        isFinalRejection = meta.is_final_rejection === true;
      } catch (rejErr) {
        console.error('[LOGIN][TU_CHOI][CASE]', rejErr.message || rejErr);
      }

      if (isFinalRejection) {
        const error = new Error(
          'Hồ sơ đăng ký của bạn đã bị từ chối vĩnh viễn và không thể nộp lại.'
        );
        error.status = 403;
        error.code = 'ACCOUNT_PERMANENTLY_REJECTED';
        error.canEdit = false;
        throw error;
      }

      const error = new Error(
        'Tài khoản này hiện tại đã bị từ chối truy cập. Vui lòng liên hệ Ban quản trị.'
      );
      error.status = 403;
      error.code = 'ACCOUNT_DISABLED';
      throw error;
    }

    if (user.status === 'TAM_NGUNG') {
      const error = new Error(
        'Tài khoản này hiện tại đã bị tạm ngưng truy cập.'
      );
      error.status = 403;
      error.code = 'ACCOUNT_DISABLED';
      throw error;
    }

    const activeLink =
      user.user_member_links?.find((l) => l.is_default && l.status === 'DA_DUYET') ||
      user.user_member_links?.find((l) => l.status === 'DA_DUYET') ||
      draftLink ||
      user.user_member_links?.[0] ||
      null;

    const effectiveTenantObj = activeLink?.tenant || user.tenants || null;

    if (user.role !== 'SYSTEM_ADMIN' && effectiveTenantObj) {
      const tenantStatus = effectiveTenantObj.status;

      if (tenantStatus === 'CHO_DUYET') {
        const error = new Error(
          'Dòng họ của bác hiện đang chờ Hệ thống Trung tâm phê duyệt kích hoạt dịch vụ.'
        );
        error.status = 423;
        error.code = 'TENANT_PENDING_ACTIVATION';
        throw error;
      }

      if (tenantStatus === 'BI_KHOA') {
        const error = new Error(
          'Dòng họ hiện đang bị khóa. Vui lòng liên hệ Ban quản trị.'
        );
        error.status = 403;
        error.code = 'TENANT_DISABLED';
        throw error;
      }
    }

    const secret = process.env.JWT_SECRET || securityConfig.JWT_SECRET;
    if (!secret) {
      throw new Error('Cấu hình thiếu JWT_SECRET tại tệp môi trường .env.');
    }

    if (user.role === 'SYSTEM_ADMIN') {
      // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
      const rootTenantId = user.tenant_id || '00000000-0000-0000-0000-000000000000';

      const token = jwt.sign(
        {
          userId: user.id,
          email: user.email,
          role: 'SYSTEM_ADMIN',
          roleInTenant: 'SYSTEM_ADMIN',
          tenantId: rootTenantId,
          activeTenantId: rootTenantId,
          activeMemberId: null,
          activeLinkStatus: 'DA_DUYET',
          linkType: 'SYSTEM',
          status: user.status,
          tenantStatus: 'HOAT_DONG',
          isSandbox: false,
        },
        secret,
        { expiresIn: '24h' }
      );

      return {
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone || null,
          role: 'SYSTEM_ADMIN',
          roleInTenant: 'SYSTEM_ADMIN',
          tenant_id: rootTenantId,
          tenantId: rootTenantId,
          activeTenantId: rootTenantId,
          activeMemberId: null,
          activeLinkStatus: 'DA_DUYET',
          status: user.status,
          tenantStatus: 'HOAT_DONG',
          isSandbox: false,
          tenant: null,
          clanName: 'Hệ Thống Trung Tâm',
          availableClans: [],
        },
      };
    }

    // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
    const activeTenantId = activeLink ? activeLink.tenant_id : (user.tenant_id || null);
    const activeMemberId = activeLink ? activeLink.member_id : null;
    const activeLinkStatus = activeLink ? activeLink.status : null;
    const effectiveRole = activeLink?.role_in_tenant || user.role;
    const tenantStatus = effectiveTenantObj?.status || null;

    if (activeTenantId && effectiveRole === 'CLAN_ADMIN') {
      try {
        await evaluateTenantSandboxLifecycle(activeTenantId);
      } catch (sbErr) {
        console.error('[LOGIN][SANDBOX_EVAL]', sbErr.message || sbErr);
      }
    }

    const sc =
      effectiveTenantObj?.social_configs &&
      typeof effectiveTenantObj.social_configs === 'object'
        ? effectiveTenantObj.social_configs
        : {};
    const sandboxInfo = computeSandboxLifecycleInfo(effectiveTenantObj);
    const isSandbox = Boolean(sc.isSandbox);

    const token = jwt.sign(
      {
        userId: user.id,
        email: user.email,
        role: effectiveRole,
        roleInTenant: effectiveRole,
        tenantId: activeTenantId,
        activeTenantId,
        activeMemberId,
        activeLinkStatus,
        linkType: activeLink?.link_type || null,
        status: user.status,
        tenantStatus,
        isSandbox,
      },
      secret,
      { expiresIn: '24h' }
    );

    const tenantDto = effectiveTenantObj
      ? {
          id: effectiveTenantObj.id || activeTenantId || null,
          name: effectiveTenantObj.name || null,
          slug: effectiveTenantObj.slug || null,
          logo_url: effectiveTenantObj.logo_url || null,
          slogan: effectiveTenantObj.slogan || null,
          logo_icon: sc.logo_icon || null,
          status: effectiveTenantObj.status || tenantStatus,
          isSandbox,
          sandboxInfo,
        }
      : activeTenantId
        ? {
            id: activeTenantId,
            name: null,
            slug: null,
            logo_url: null,
            slogan: null,
            logo_icon: null,
            status: tenantStatus,
            isSandbox,
          }
        : null;

    const availableClans = (user.user_member_links || []).map((link) => {
      const linkSc =
        link.tenant?.social_configs && typeof link.tenant.social_configs === 'object'
          ? link.tenant.social_configs
          : {};
      return {
        tenantId: link.tenant_id,
        clanName: link.tenant?.name || 'Dòng họ',
        clanSlug: link.tenant?.slug || '',
        linkType: link.link_type,
        status: link.status,
        isDefault: link.is_default,
        roleInTenant: link.role_in_tenant,
        memberId: link.member_id,
        memberName: link.member?.full_name || null,
        isSandbox: Boolean(linkSc.isSandbox),
      };
    });

    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone || null,
        role: effectiveRole,
        roleInTenant: effectiveRole,
        tenant_id: activeTenantId,
        tenantId: activeTenantId,
        activeTenantId,
        activeMemberId,
        activeLinkStatus,
        status: user.status,
        tenantStatus,
        isSandbox,
        tenant: tenantDto,
        clanName: tenantDto?.name || null,
        availableClans,
      },
    };
  },

  getAvailableClans: async (userId) => {
    const [links, pendingCases] = await Promise.all([
      basePrisma.user_member_links.findMany({
        where: {
          user_id: userId,
          deleted_at: null,
        },
        include: {
          tenant: {
            select: {
              id: true,
              name: true,
              slug: true,
              status: true,
              social_configs: true,
            },
          },
          member: {
            select: { id: true, full_name: true },
          },
        },
        orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
      }),
      basePrisma.onboarding_cases.findMany({
        where: {
          user_id: userId,
          deleted_at: null,
          process_kind: 'REGISTER',
          tenant_id: { not: null },
          status: {
            in: [
              'DRAFT',
              'PROFILE_COMPLETED',
              'FAMILY_TREE_DRAFT',
              'SUBMITTED',
              'UNDER_REVIEW',
              'NEEDS_REVISION',
              'REJECTED',
            ],
          },
        },
        include: {
          tenants: {
            select: {
              id: true,
              name: true,
              slug: true,
              status: true,
              social_configs: true,
            },
          },
        },
        orderBy: { created_at: 'desc' },
      }),
    ]);

    const linkedTenantIds = new Set(links.map((l) => l.tenant_id));

    const result = links.map((link) => {
      const sc =
        link.tenant?.social_configs && typeof link.tenant.social_configs === 'object'
          ? link.tenant.social_configs
          : {};
      return {
        tenantId: link.tenant_id,
        clanName: link.tenant?.name || 'Dòng họ',
        clanSlug: link.tenant?.slug || '',
        linkType: link.link_type,
        status: link.status,
        isDefault: link.is_default,
        roleInTenant: link.role_in_tenant,
        memberId: link.member_id,
        memberName: link.member?.full_name || null,
        isSandbox: Boolean(sc.isSandbox),
      };
    });

    for (const c of pendingCases) {
      if (!c.tenant_id || linkedTenantIds.has(c.tenant_id)) continue;
      linkedTenantIds.add(c.tenant_id);
      const meta = c.metadata && typeof c.metadata === 'object' ? c.metadata : {};
      const sc =
        c.tenants?.social_configs && typeof c.tenants.social_configs === 'object'
          ? c.tenants.social_configs
          : {};
      const mappedStatus = c.status === 'REJECTED' ? 'TU_CHOI' : 'CHO_DUYET';
      result.push({
        tenantId: c.tenant_id,
        clanName: c.tenants?.name || meta.clanName || 'Dòng họ',
        clanSlug: c.tenants?.slug || meta.tenantSlug || '',
        linkType:
          meta.link_type ||
          (c.case_type === 'CLAN_SETUP' ? 'PRIMARY_PATERNAL' : 'SPOUSE_FAMILY'),
        status: mappedStatus,
        isDefault: false,
        roleInTenant: c.case_type === 'CLAN_SETUP' ? 'CLAN_ADMIN' : 'VIEWER',
        memberId: c.primary_member_id || null,
        memberName: meta.registration_profile?.full_name || null,
        isSandbox: Boolean(sc.isSandbox),
        caseId: c.id,
        caseType: c.case_type,
        caseStatus: c.status,
        isFinalRejection: meta.is_final_rejection === true,
      });
    }

    return result;
  },

  generateToken: (user) => {
    const secret = securityConfig.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET is not defined');
    }

    return jwt.sign(
      {
        userId: user.id,
        // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
        tenantId: user.tenant_id,
        role: user.role,
        status: user.status,
      },
      secret,
      { expiresIn: '7d' }
    );
  },

  /**
   * ==========================================================================
   * [UAT-IMP10/11] TẠO HOẶC KHÔI PHỤC BẢN NHÁP ĐĂNG KÝ TỪ BƯỚC 1 (TTL 72H)
   * - Mục đích: Ghi nhận ngay tài khoản & bản nháp DRAFT ở Bước 1, cấp
   *   draft_token 128-bit phục vụ Magic Link / QR.
   * - Lý do: Tái sử dụng lá chắn chống Bot của auth.controller, ngăn tạo trùng
   *   tài khoản và cho phép EU quay lại khai báo tiếp mà không cần tự ghi nhớ.
   * - Cách giải quyết:
   *   1. Nếu identifier đã thuộc tài khoản chính thức / đã nộp -> báo lỗi 409.
   *   2. Nếu identifier đang có bản nháp DRAFT chưa hết hạn 72h -> xác thực mật
   *      khẩu; đúng mật khẩu thì mở lại đúng bản nháp đó.
   *   3. Nếu chưa có -> tạo users (CHO_DUYET) + onboarding_cases (DRAFT, 72h)
   *      trong 1 DB Transaction.
   * ==========================================================================
   */
  createOrResumeRegistrationDraft: async (payload, extraData = {}) => {
    const { password, tenantId, claimMode, profileDraft } = payload || {};
    const { ip_address, user_agent, correlationId: incomingCorrelationId } = extraData;

    if (!password || String(password).length < 6) {
      const err = new Error('Mật khẩu đăng nhập cần tối thiểu 6 ký tự.');
      err.status = 400;
      err.code = 'WEAK_PASSWORD';
      throw err;
    }

    const resolvedId = resolveRegistrationIdentifier(payload);
    const { email, phone, primaryIdentifier } = resolvedId;

    const existingUser = await basePrisma.users.findFirst({
      where: {
        deleted_at: null,
        OR: [
          ...(phone ? [{ phone }] : []),
          ...(email ? [{ email }] : []),
        ],
      },
    });

    if (existingUser) {
      const existingDraft = await basePrisma.onboarding_cases.findFirst({
        where: {
          user_id: existingUser.id,
          deleted_at: null,
          process_kind: 'REGISTER',
          case_type: 'MEMBER_JOIN',
          status: 'DRAFT',
          metadata: {
            path: ['source'],
            equals: REGISTER_DRAFT_SOURCE,
          },
        },
        orderBy: { created_at: 'desc' },
      });

      if (existingUser.status === 'CHO_DUYET' && existingDraft && !isRegisterDraftExpired(existingDraft)) {
        const isPwdOk = await bcrypt.compare(String(password), existingUser.password);
        if (!isPwdOk) {
          const err = new Error(
            'Số điện thoại/Email này đang có một hồ sơ lưu tạm. Vui lòng nhập đúng mật khẩu đã tạo để tiếp tục khai báo.'
          );
          err.status = 401;
          err.code = 'DRAFT_PASSWORD_MISMATCH';
          throw err;
        }

        const meta =
          existingDraft.metadata && typeof existingDraft.metadata === 'object'
            ? existingDraft.metadata
            : {};
        const draftToken =
          meta.draft_token || crypto.randomBytes(16).toString('hex');
        const expiresAt =
          meta.draft_expires_at ||
          new Date(Date.now() + REGISTER_DRAFT_TTL_HOURS * 3600 * 1000).toISOString();

        if (!meta.draft_token) {
          await basePrisma.onboarding_cases.update({
            where: { id: existingDraft.id },
            data: {
              metadata: {
                ...meta,
                draft_token: draftToken,
                draft_expires_at: expiresAt,
              },
            },
          });
        }

        return {
          isResumed: true,
          caseId: existingDraft.id,
          userId: existingUser.id,
          draftToken,
          expiresAt,
          identifier: primaryIdentifier,
          tenantId: existingDraft.tenant_id || null,
          claimMode: meta.claim_mode || null,
          profileDraft: meta.registration_profile || {},
        };
      }

      const err = new Error(
        'Số điện thoại hoặc Email này đã được đăng ký trong hệ thống. Bác vui lòng chuyển sang màn hình Đăng nhập.'
      );
      err.status = 409;
      err.code = 'IDENTITY_ALREADY_EXISTS';
      throw err;
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);
    const C = incomingCorrelationId || crypto.randomUUID();
    const draftToken = crypto.randomBytes(16).toString('hex');
    const expiresAt = new Date(
      Date.now() + REGISTER_DRAFT_TTL_HOURS * 3600 * 1000
    ).toISOString();
    const shortId = crypto.randomBytes(4).toString('hex');

    const created = await basePrisma.$transaction(async (tx) => {
      const newUser = await tx.users.create({
        data: {
          name: `DRAFT_${shortId}`,
          email,
          phone,
          password: hashedPassword,
          // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
          tenant_id: tenantId || null,
          role: 'VIEWER',
          status: 'CHO_DUYET',
        },
      });

      const newCase = await tx.onboarding_cases.create({
        data: {
          correlation_id: C,
          case_type: 'MEMBER_JOIN',
          process_kind: 'REGISTER',
          status: 'DRAFT',
          user_id: newUser.id,
          tenant_id: tenantId || null,
          changed_by: newUser.id,
          metadata: {
            source: REGISTER_DRAFT_SOURCE,
            draft_token: draftToken,
            draft_expires_at: expiresAt,
            ttl_hours: REGISTER_DRAFT_TTL_HOURS,
            claim_mode: claimMode || null,
            registration_profile:
              profileDraft && typeof profileDraft === 'object' ? profileDraft : {},
          },
        },
      });

      try {
        await businessLogger.createLog(
          {
            correlation_id: C,
            attempt_no: 1,
            process_type: 'ONBOARDING_CASE_CREATE',
            actor_type: 'USER',
            actor_id: newUser.id,
            tenant_id: tenantId || null,
            process_status: 'SUCCESS',
            context: {
              target_id: newCase.id,
              target_name: 'MEMBER_JOIN_DRAFT',
            },
            payload: {
              case_type: 'MEMBER_JOIN',
              initial_step: 'CARD_1_ACCOUNT_DRAFT',
              user_id: newUser.id,
              ttl_hours: REGISTER_DRAFT_TTL_HOURS,
            },
          },
          tx
        );
      } catch (bplErr) {
        console.error('[REGISTER_DRAFT][BPL]', bplErr.message || bplErr);
      }

      return { userId: newUser.id, caseId: newCase.id };
    });

    await authLogService
      .logAttempt({
        identifier: primaryIdentifier,
        ip_address: ip_address || 'unknown',
        user_agent: user_agent || 'unknown',
        status: 'THANH_CONG',
        failure_reason: 'REGISTER_DRAFT_CREATED',
      })
      .catch(() => {});

    return {
      isResumed: false,
      caseId: created.caseId,
      userId: created.userId,
      draftToken,
      expiresAt,
      identifier: primaryIdentifier,
      tenantId: tenantId || null,
      claimMode: claimMode || null,
      profileDraft: profileDraft && typeof profileDraft === 'object' ? profileDraft : {},
    };
  },

  /**
   * [UAT-IMP10/11] Khôi phục bản nháp qua Magic Link / QR (draftToken)
   */
  getRegistrationDraftByToken: async (draftToken) => {
    const cleanToken = String(draftToken || '').trim();
    if (!cleanToken || cleanToken.length < 16) {
      const err = new Error('Liên kết khôi phục hồ sơ không hợp lệ.');
      err.status = 400;
      err.code = 'INVALID_DRAFT_TOKEN';
      throw err;
    }

    const draftCase = await basePrisma.onboarding_cases.findFirst({
      where: {
        deleted_at: null,
        process_kind: 'REGISTER',
        case_type: 'MEMBER_JOIN',
        status: 'DRAFT',
        metadata: {
          path: ['draft_token'],
          equals: cleanToken,
        },
      },
      include: {
        users: {
          select: { id: true, phone: true, email: true, status: true },
        },
        tenants: {
          select: { id: true, name: true, slug: true },
        },
      },
    });

    if (!draftCase || draftCase.users?.status !== 'CHO_DUYET') {
      const err = new Error(
        'Hồ sơ lưu tạm không tồn tại hoặc đã được gửi duyệt chính thức.'
      );
      err.status = 404;
      err.code = 'DRAFT_NOT_FOUND';
      throw err;
    }

    if (isRegisterDraftExpired(draftCase)) {
      const err = new Error(
        'Hồ sơ lưu tạm đã quá thời hạn 72 giờ (3 ngày) nên hệ thống đã tự động đóng để bảo vệ dữ liệu. Bác vui lòng khởi tạo lại hồ sơ mới.'
      );
      err.status = 410;
      err.code = 'DRAFT_EXPIRED';
      throw err;
    }

    const meta =
      draftCase.metadata && typeof draftCase.metadata === 'object'
        ? draftCase.metadata
        : {};

    const _outProf = meta.registration_profile || {};
    console.warn('[DRAFT-AUDIT-BE][GET]', {
      draftTokenPrefix: cleanToken.slice(0, 8),
      keys: Object.keys(_outProf),
      alias_name: _outProf.alias_name || null,
      birth_place: _outProf.birth_place || null,
      has_birth_place_obj: Boolean(_outProf.birth_place_obj),
      current_residence: _outProf.current_residence || null,
      has_current_residence_obj: Boolean(_outProf.current_residence_obj),
      has_sp_extended: Boolean(_outProf.sp_extended),
    });

    return {
      caseId: draftCase.id,
      draftToken: cleanToken,
      expiresAt: meta.draft_expires_at || null,
      identifier: draftCase.users?.phone || draftCase.users?.email || '',
      phone: draftCase.users?.phone || '',
      email: draftCase.users?.email || '',
      tenantId: draftCase.tenant_id || null,
      tenant: draftCase.tenants || null,
      claimMode: meta.claim_mode || null,
      profileDraft: meta.registration_profile || {},
    };
  },

  /**
   * [UAT-IMP10/11] Lưu tạm tiến độ khai báo vào bản nháp DRAFT trên DB
   */
  saveRegistrationDraftByToken: async (draftToken, payload = {}) => {
    // [UAT-IMP12-QX-AUDIT] Log kiểm soát đầu vào lưu nháp (loại trừ dữ liệu nhạy cảm)
    const _inProf = payload?.profileDraft || {};
    console.warn('[DRAFT-AUDIT-BE][SAVE]', {
      draftTokenPrefix: String(draftToken || '').slice(0, 8),
      keys: Object.keys(_inProf),
      alias_name: _inProf.alias_name || null,
      birth_place: _inProf.birth_place || null,
      has_birth_place_obj: Boolean(_inProf.birth_place_obj),
      current_residence: _inProf.current_residence || null,
      has_current_residence_obj: Boolean(_inProf.current_residence_obj),
      has_sp_extended: Boolean(_inProf.sp_extended),
    });
    const cleanToken = String(draftToken || '').trim();
    if (!cleanToken || cleanToken.length < 16) {
      const err = new Error('Mã phiên lưu tạm không hợp lệ.');
      err.status = 400;
      err.code = 'INVALID_DRAFT_TOKEN';
      throw err;
    }

    const draftCase = await basePrisma.onboarding_cases.findFirst({
      where: {
        deleted_at: null,
        process_kind: 'REGISTER',
        case_type: 'MEMBER_JOIN',
        status: 'DRAFT',
        metadata: {
          path: ['draft_token'],
          equals: cleanToken,
        },
      },
    });

    if (!draftCase) {
      const err = new Error('Không tìm thấy hồ sơ lưu tạm hoặc hồ sơ đã được gửi duyệt.');
      err.status = 404;
      err.code = 'DRAFT_NOT_FOUND';
      throw err;
    }

    if (isRegisterDraftExpired(draftCase)) {
      const err = new Error('Hồ sơ lưu tạm đã quá hạn 72 giờ (3 ngày).');
      err.status = 410;
      err.code = 'DRAFT_EXPIRED';
      throw err;
    }

    const prevMeta =
      draftCase.metadata && typeof draftCase.metadata === 'object'
        ? draftCase.metadata
        : {};
    const nextTenantId =
      payload.tenantId !== undefined ? payload.tenantId || null : draftCase.tenant_id;
    const nextProfile =
      payload.profileDraft && typeof payload.profileDraft === 'object'
        ? payload.profileDraft
        : prevMeta.registration_profile || {};

    const updated = await basePrisma.onboarding_cases.update({
      where: { id: draftCase.id },
      data: {
        tenant_id: nextTenantId,
        changed_by: draftCase.user_id,
        metadata: {
          ...prevMeta,
          source: REGISTER_DRAFT_SOURCE,
          draft_token: cleanToken,
          claim_mode:
            payload.claimMode !== undefined ? payload.claimMode : prevMeta.claim_mode || null,
          registration_profile: nextProfile,
          last_draft_saved_at: new Date().toISOString(),
        },
      },
    });

    return {
      caseId: updated.id,
      draftToken: cleanToken,
      expiresAt: prevMeta.draft_expires_at || null,
      savedAt: new Date().toISOString(),
    };
  },

  registerUser: async (payload, extraData = {}) => {
    if (payload.isRevision === true) {
      return authService.submitRegistrationRevision(payload, extraData);
    }

    /**
     * [UAT-IMP10/11] Nhận diện linh hoạt SĐT hoặc Email (identifier) và hỗ trợ
     * nâng cấp trực tiếp bản nháp DRAFT (nếu có draftToken) thành SUBMITTED
     * trong cùng 1 DB Transaction ACID để tránh sinh bản ghi mồ côi.
     */
    const { isNewClan, clanName, description, tenantId, phoneCountry, draftToken, ...userData } = payload;
    const { ip_address, user_agent, correlationId: incomingCorrelationId } = extraData;
    const resolvedId = resolveRegistrationIdentifier({
      identifier: payload.identifier,
      phone: userData.phone,
      email: userData.email,
      phoneCountry,
    });
    const resolvedPhone = resolvedId.phone;
    const resolvedEmail =
      resolvedId.email || (userData.email ? cleanInput(userData.email, 'email') : null);
    const logIdentifier = resolvedId.primaryIdentifier;
    let transactionResult = null;

    const validatedProfile = normalizeIncomingRegistrationProfile(
      {
        ...payload,
        phone: resolvedPhone || undefined,
        email: resolvedEmail || undefined,
      },
      resolvedPhone
    );

    if (isNewClan) {
      await assertCanCreateNewClan(basePrisma, {
        phone: resolvedPhone,
        email: resolvedEmail,
      });
    }

    const hashedPassword = await bcrypt.hash(userData.password, 10);

    try {
      transactionResult = await basePrisma.$transaction(
        async (tx) => {
          let tid = tenantId;
          let tenantSlug = 'SYSTEM_GENERATE';

          if (isNewClan) {
            const currentYear = new Date().getFullYear();

            const counter = await tx.slug_counters.upsert({
              where: { year: currentYear },
              update: { last_value: { increment: 1 } },
              create: { year: currentYear, last_value: 1 },
            });

            tenantSlug = formatNumericSlug(currentYear, counter.last_value);

            const newTenant = await tx.tenants.create({
              data: {
                name: clanName,
                slug: tenantSlug,
                description,
                status: 'CHO_DUYET',
              },
            });

            tid = newTenant.id;
          } else if (tid) {
            const tenant = await tx.tenants.findUnique({
              where: { id: tid },
            });

            tenantSlug = tenant?.slug || 'SYSTEM_GENERATE';
          }

          let existingDraftCase = null;
          if (!isNewClan && draftToken) {
            const candidateDraft = await tx.onboarding_cases.findFirst({
              where: {
                deleted_at: null,
                process_kind: 'REGISTER',
                case_type: 'MEMBER_JOIN',
                status: 'DRAFT',
                metadata: {
                  path: ['draft_token'],
                  equals: String(draftToken).trim(),
                },
              },
            });
            if (candidateDraft && !isRegisterDraftExpired(candidateDraft)) {
              existingDraftCase = candidateDraft;
            }
          }

          if (!existingDraftCase && (resolvedPhone || resolvedEmail)) {
            const dupUser = await tx.users.findFirst({
              where: {
                deleted_at: null,
                OR: [
                  ...(resolvedPhone ? [{ phone: resolvedPhone }] : []),
                  ...(resolvedEmail ? [{ email: resolvedEmail }] : []),
                ],
              },
            });
            if (dupUser) {
              const dupDraft =
                dupUser.status === 'CHO_DUYET'
                  ? await tx.onboarding_cases.findFirst({
                      where: {
                        user_id: dupUser.id,
                        deleted_at: null,
                        process_kind: 'REGISTER',
                        status: 'DRAFT',
                      },
                      orderBy: { created_at: 'desc' },
                    })
                  : null;
              if (dupDraft) {
                existingDraftCase = dupDraft;
              } else {
                const dupErr = new Error(
                  'Số điện thoại hoặc Email này đã được đăng ký trong hệ thống. Bác vui lòng chuyển sang màn hình Đăng nhập hoặc dùng số/email khác.'
                );
                dupErr.status = 409;
                dupErr.code = 'IDENTITY_ALREADY_EXISTS';
                throw dupErr;
              }
            }
          }

          const shortId = crypto.randomBytes(4).toString('hex');
          const technicalName = `${tenantSlug}_${shortId}`;

          const newUser = existingDraftCase
            ? await tx.users.update({
                where: { id: existingDraftCase.user_id },
                data: {
                  name: technicalName,
                  email: resolvedEmail,
                  phone: resolvedPhone,
                  password: hashedPassword,
                  // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
                  tenant_id: tid,
                  role: 'VIEWER',
                  status: 'CHO_DUYET',
                  changed_by: existingDraftCase.user_id,
                },
              })
            : await tx.users.create({
                data: {
                  name: technicalName,
                  email: resolvedEmail,
                  phone: resolvedPhone,
                  password: hashedPassword,
                  // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
                  tenant_id: tid,
                  role: isNewClan ? 'CLAN_ADMIN' : 'VIEWER',
                  status: 'CHO_DUYET',
                },
              });

          await propagateFromRegistration({
            tx,
            user: {
              id: newUser.id,
              email: newUser.email,
              phone: newUser.phone,
              status: newUser.status,
              role: newUser.role,
              // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
              tenant_id: newUser.tenant_id,
            },
            rawUserData: userData,
            isNewClan,
          });

          const C = existingDraftCase?.correlation_id || incomingCorrelationId || crypto.randomUUID();
          const caseType = isNewClan ? 'CLAN_SETUP' : 'MEMBER_JOIN';
          const registrationType = isNewClan ? 'NEW_CLAN' : 'JOIN_CLAN';

          const rapSeed = buildRapSeedPayload({
            isClanSetup: Boolean(isNewClan),
            rawPayload: payload,
            validatedProfile,
          });

          const caseMetadataPayload = {
            source: 'REGISTER',
            registrationType,
            registration_profile: validatedProfile,
            rap_seed: rapSeed,
            ...(existingDraftCase ? { converted_from_draft_at: new Date().toISOString() } : {}),
          };

          const newCase = existingDraftCase
            ? await tx.onboarding_cases.update({
                where: { id: existingDraftCase.id },
                data: {
                  status: 'SUBMITTED',
                  tenant_id: tid,
                  submitted_at: new Date(),
                  changed_by: newUser.id,
                  metadata: caseMetadataPayload,
                },
              })
            : await tx.onboarding_cases.create({
                data: {
                  correlation_id: C,
                  case_type: caseType,
                  process_kind: 'REGISTER',
                  status: 'SUBMITTED',
                  user_id: newUser.id,
                  tenant_id: tid,
                  submitted_at: new Date(),
                  changed_by: newUser.id,
                  metadata: caseMetadataPayload,
                },
              });

          await onboardingConsentAndRulesService.recordRulesAgreementFromRegistration(
            tx,
            {
              caseRecord: newCase,
              payload,
              clanName: clanName || '',
              actorId: newUser.id,
            }
          );

          return {
            userId: newUser.id,
            tenantId: tid,
            slug: tenantSlug,
            status: newUser.status,
            validatedProfile,
            correlationId: C,
            caseId: newCase.id,
            caseType,
          };
        },
        {
          maxWait: 10000,
          timeout: 20000,
        }
      );

      const C = transactionResult.correlationId;
      const userId = transactionResult.userId;
      const tid = transactionResult.tenantId;
      const caseType = transactionResult.caseType;
      const registrationType = isNewClan ? 'NEW_CLAN' : 'JOIN_CLAN';
      const displayName =
        transactionResult.validatedProfile?.full_name || logIdentifier || 'new-user';
      const caseId = transactionResult.caseId;

      await authLogService.logAttempt({
        identifier: logIdentifier,
        ip_address,
        user_agent,
        status: 'THANH_CONG',
        failure_reason: 'REGISTER_SUCCESS',
      });

      try {
        const { withTransaction } = require('../../lib/prisma.js');

        await withTransaction(
          {
            correlationId: C,
            actorId: userId,
            actorType: 'USER',
            tenantId: tid,
            activeTenantId: tid,
          },
          async (tx) => {
            try {
              await businessLogger.createLog(
                {
                  correlation_id: C,
                  attempt_no: 1,
                  process_type: 'USER_REGISTER',
                  actor_type: 'USER',
                  actor_id: userId,
                  tenant_id: tid,
                  process_status: 'SUCCESS',
                  context: {
                    target_id: userId,
                    target_name: displayName,
                  },
                  payload: {
                    email: userData.email ? cleanInput(userData.email, 'email') : null,
                    phone: logIdentifier || null,
                    registered_via: 'WEB',
                    full_name: displayName,
                    claimed_member_id:
                      transactionResult.validatedProfile?.claimed_member_id || null,
                  },
                },
                tx
              );
            } catch (err) {
              console.error('[REGISTER_LEDGER][BPL_USER_REGISTER]', err.message || err);
            }

            try {
              await businessLogger.createLog(
                {
                  correlation_id: C,
                  attempt_no: 2,
                  process_type: 'ONBOARDING_CASE_CREATE',
                  actor_type: 'USER',
                  actor_id: userId,
                  tenant_id: tid,
                  process_status: 'SUCCESS',
                  context: {
                    target_id: caseId || userId,
                    target_name: caseType,
                  },
                  payload: {
                    case_type: caseType,
                    initial_step: 'REGISTER',
                    user_id: userId,
                    member_id: null,
                    branch_id: null,
                  },
                },
                tx
              );
            } catch (err) {
              console.error('[REGISTER_LEDGER][BPL_CASE]', err.message || err);
            }

            try {
              await auditService.logAction(
                'THEM_MOI',
                'users',
                userId,
                null,
                {
                  status: 'CHO_DUYET',
                  role: isNewClan ? 'CLAN_ADMIN' : 'VIEWER',
                  tenant_id: tid,
                },
                userId,
                isNewClan ? 'REGISTER_CREATE_CLAN' : 'REGISTER_JOIN_CLAN',
                tid,
                C,
                tx
              );

              if (isNewClan && tid) {
                await auditService.logAction(
                  'THEM_MOI',
                  'tenants',
                  tid,
                  null,
                  { status: 'CHO_DUYET', name: clanName || null },
                  userId,
                  'REGISTER_CREATE_CLAN',
                  tid,
                  C,
                  tx
                );
              }
            } catch (err) {
              console.error('[REGISTER_LEDGER][AUDIT]', err.message || err);
            }
          }
        );
      } catch (ledgerTxErr) {
        console.error('[REGISTER_LEDGER][TX_WRAPPER_ERROR]', ledgerTxErr.message || ledgerTxErr);
      }

      try {
        const { runWithTenantContext } = require('../../lib/prisma.js');

        await runWithTenantContext(
          {
            tenantId: tid,
            activeTenantId: tid,
            userId,
          },
          async () => {
            await notificationOrchestrator.emit(
              'USER_REGISTERED',
              {
                userId,
                correlationId: C,
                metadata: {
                  tenantId: tid,
                  registrationType,
                  status: transactionResult.status,
                  caseId: caseId || null,
                },
                executeImmediately: false,
              },
              null
            );
          }
        );
      } catch (emitError) {
        console.error('[EGAL-25][SilentEmit][USER_REGISTERED]', emitError);
      }

      return {
        userId: transactionResult.userId,
        tenantId: transactionResult.tenantId,
        slug: transactionResult.slug,
        status: transactionResult.status,
      };
    } catch (error) {
      await authLogService.logAttempt({
        identifier: logIdentifier || 'unknown',
        ip_address,
        user_agent,
        status: 'THAT_BAI',
        failure_reason: `REGISTER_FAILED: ${error.message}`,
      });

      throw error;
    }
  },

  checkIdentity: async (type, value, country = 'VN') => {
    const cleanedValue = cleanInput(value, type, country || 'VN');

    if (!cleanedValue) {
      return {
        available: false,
        message: 'Dữ liệu không hợp lệ',
      };
    }

    let existing = null;

    switch (type) {
      case 'slug':
        existing = await basePrisma.tenants.findFirst({
          where: { slug: cleanedValue, deleted_at: null },
        });
        break;

      case 'email':
        existing = await basePrisma.users.findFirst({
          where: { email: cleanedValue, deleted_at: null },
        });
        break;

      case 'phone':
        existing = await basePrisma.users.findFirst({
          where: { phone: cleanedValue, deleted_at: null },
        });
        break;

      default:
        throw new Error('INVALID_TYPE');
    }

    return {
      available: !existing,
      message: existing
        ? type === 'phone'
          ? 'Số điện thoại này đã được sử dụng.'
          : type === 'email'
            ? 'Email này đã được sử dụng.'
            : 'Giá trị này đã được sử dụng.'
        : undefined,
    };
  },

  forgotPassword: async (identifier, extraData = {}) => {
    const { ip_address, user_agent } = extraData;

    const rawIdentifier = cleanInput(
      identifier,
      identifier?.includes('@') ? 'email' : 'phone'
    );

    if (!rawIdentifier) {
      const err = new Error('Dữ liệu không hợp lệ.');
      err.status = 400;
      err.code = 'INVALID_IDENTIFIER';
      throw err;
    }

    const user = await basePrisma.users.findFirst({
      where: {
        OR: [{ email: rawIdentifier }, { phone: rawIdentifier }],
        deleted_at: null,
      },
    });

    if (!user) {
      await authLogService.logAttempt({
        identifier: rawIdentifier,
        ip_address,
        user_agent,
        status: 'THAT_BAI',
        failure_reason: 'FORGOT_PASSWORD_IDENTIFIER_NOT_FOUND',
      });

      const err = new Error('Email hoặc số điện thoại này chưa được đăng ký.');
      err.status = 404;
      err.code = 'IDENTIFIER_NOT_FOUND';
      throw err;
    }

    if (!user.email) {
      await authLogService.logAttempt({
        identifier: rawIdentifier,
        ip_address,
        user_agent,
        status: 'THAT_BAI',
        failure_reason: 'FORGOT_PASSWORD_NO_EMAIL_CHANNEL',
      });

      const err = new Error('Tài khoản này chưa có email để nhận mã xác nhận.');
      err.status = 400;
      err.code = 'NO_EMAIL_CHANNEL';
      throw err;
    }

    const now = new Date();
    const requestWindowStart = new Date(
      now.getTime() -
        securityConfig.RESET_OTP_REQUEST_WINDOW_MINUTES * 60 * 1000
    );

    const recentRequestCount = await basePrisma.password_reset_sessions.count({
      where: {
        identifier: rawIdentifier,
        created_at: { gte: requestWindowStart },
        deleted_at: null,
      },
    });

    if (recentRequestCount >= securityConfig.RESET_OTP_MAX_REQUESTS_PER_WINDOW) {
      await authLogService.logAttempt({
        identifier: rawIdentifier,
        ip_address,
        user_agent,
        status: 'THAT_BAI',
        failure_reason: 'FORGOT_PASSWORD_REQUEST_LIMITED',
      });

      const err = new Error(
        'Bạn đã yêu cầu mã xác nhận quá nhiều lần. Vui lòng thử lại sau.'
      );
      err.status = 429;
      err.code = 'RESET_OTP_REQUEST_LIMITED';
      throw err;
    }

    const latestSession = await basePrisma.password_reset_sessions.findFirst({
      where: {
        user_id: user.id,
        identifier: rawIdentifier,
        status: { in: ['PENDING', 'VERIFIED'] },
        deleted_at: null,
      },
      orderBy: { created_at: 'desc' },
    });

    if (latestSession?.created_at) {
      const elapsedSeconds =
        (now.getTime() - new Date(latestSession.created_at).getTime()) / 1000;

      if (elapsedSeconds < securityConfig.RESET_OTP_RESEND_COOLDOWN_SECONDS) {
        const waitSeconds = Math.ceil(
          securityConfig.RESET_OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds
        );

        const err = new Error(
          `Mã xác nhận đã được gửi. Vui lòng chờ khoảng ${waitSeconds} giây trước khi yêu cầu lại.`
        );
        err.status = 429;
        err.code = 'RESET_OTP_COOLDOWN';
        err.waitSeconds = waitSeconds;
        throw err;
      }
    }

    await basePrisma.password_reset_sessions.updateMany({
      where: {
        user_id: user.id,
        status: { in: ['PENDING', 'VERIFIED', 'LOCKED'] },
        deleted_at: null,
      },
      data: {
        status: 'CANCELLED',
        updated_at: now,
      },
    });

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = hashResetSecret(otp);
    const expiresAt = new Date(
      now.getTime() + securityConfig.RESET_OTP_EXPIRES_MINUTES * 60 * 1000
    );

    const session = await basePrisma.password_reset_sessions.create({
      data: {
        user_id: user.id,
        identifier: rawIdentifier,
        otp_hash: otpHash,
        reset_token_hash: null,
        status: 'PENDING',
        request_count: recentRequestCount + 1,
        resend_count: 0,
        verify_attempt_count: 0,
        expires_at: expiresAt,
        verified_at: null,
        locked_until: null,
        ip_address: ip_address || null,
        user_agent: user_agent || null,
        metadata: {
          delivery_channel: 'EMAIL',
          delivery_email: user.email,
          otp_expires_minutes: securityConfig.RESET_OTP_EXPIRES_MINUTES,
        },
        updated_at: now,
      },
    });

    await emailService.sendOTP(user.email, otp);

    await authLogService.logAttempt({
      identifier: rawIdentifier,
      ip_address,
      user_agent,
      status: 'THANH_CONG',
      failure_reason: 'FORGOT_PASSWORD_OTP_SENT',
    });

    return {
      dispatched: true,
      channel: 'EMAIL',
      sessionId: session.id,
      expiresInMinutes: securityConfig.RESET_OTP_EXPIRES_MINUTES,
    };
  },

  verifyResetCode: async (identifier, otp, extraData = {}) => {
    const { ip_address, user_agent } = extraData;

    const rawIdentifier = cleanInput(
      identifier,
      identifier?.includes('@') ? 'email' : 'phone'
    );

    if (!rawIdentifier || !otp) {
      const err = new Error('Mã xác nhận không hợp lệ hoặc đã hết hạn.');
      err.status = 400;
      err.code = 'INVALID_RESET_CODE';
      throw err;
    }

    const now = new Date();
    const session = await basePrisma.password_reset_sessions.findFirst({
      where: {
        identifier: rawIdentifier,
        status: 'PENDING',
        deleted_at: null,
      },
      orderBy: { created_at: 'desc' },
    });

    if (!session) {
      await authLogService.logAttempt({
        identifier: rawIdentifier,
        ip_address,
        user_agent,
        status: 'THAT_BAI',
        failure_reason: 'VERIFY_RESET_CODE_SESSION_NOT_FOUND',
      });

      const err = new Error('Mã xác nhận không hợp lệ hoặc đã hết hạn.');
      err.status = 400;
      err.code = 'RESET_SESSION_NOT_FOUND';
      throw err;
    }

    if (session.locked_until && new Date(session.locked_until) > now) {
      const minutesLeft = Math.ceil(
        (new Date(session.locked_until).getTime() - now.getTime()) / 60000
      );

      const err = new Error(
        `Bạn đã nhập sai mã quá nhiều lần. Vui lòng thử lại sau ${minutesLeft} phút.`
      );
      err.status = 429;
      err.code = 'RESET_OTP_LOCKED';
      err.minutesLeft = minutesLeft;
      throw err;
    }

    if (new Date(session.expires_at) < now) {
      await basePrisma.password_reset_sessions.update({
        where: { id: session.id },
        data: { status: 'EXPIRED', updated_at: now },
      });

      const err = new Error('Mã xác nhận đã hết hạn. Vui lòng yêu cầu mã mới.');
      err.status = 400;
      err.code = 'RESET_OTP_EXPIRED';
      throw err;
    }

    const otpHash = hashResetSecret(otp);
    if (otpHash !== session.otp_hash) {
      const nextAttemptCount = (session.verify_attempt_count || 0) + 1;
      const shouldLock =
        nextAttemptCount >= securityConfig.RESET_OTP_MAX_VERIFY_ATTEMPTS;

      await basePrisma.password_reset_sessions.update({
        where: { id: session.id },
        data: {
          verify_attempt_count: nextAttemptCount,
          status: shouldLock ? 'LOCKED' : 'PENDING',
          locked_until: shouldLock
            ? new Date(
                now.getTime() + securityConfig.RESET_OTP_LOCK_MINUTES * 60 * 1000
              )
            : session.locked_until,
          updated_at: now,
        },
      });

      await authLogService.logAttempt({
        identifier: rawIdentifier,
        ip_address,
        user_agent,
        status: 'THAT_BAI',
        failure_reason: shouldLock
          ? 'VERIFY_RESET_CODE_LOCKED'
          : 'VERIFY_RESET_CODE_WRONG_OTP',
      });

      const err = new Error(
        shouldLock
          ? `Bạn đã nhập sai mã quá nhiều lần. Vui lòng thử lại sau ${securityConfig.RESET_OTP_LOCK_MINUTES} phút.`
          : 'Mã xác nhận không đúng. Vui lòng kiểm tra lại.'
      );
      err.status = shouldLock ? 429 : 400;
      err.code = shouldLock ? 'RESET_OTP_LOCKED' : 'INVALID_RESET_CODE';
      err.remainingAttempts = Math.max(
        0,
        securityConfig.RESET_OTP_MAX_VERIFY_ATTEMPTS - nextAttemptCount
      );
      throw err;
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenHash = hashResetSecret(resetToken);
    const resetTokenExpiresAt = new Date(
      now.getTime() + securityConfig.RESET_TOKEN_EXPIRES_MINUTES * 60 * 1000
    );

    await basePrisma.password_reset_sessions.update({
      where: { id: session.id },
      data: {
        status: 'VERIFIED',
        reset_token_hash: resetTokenHash,
        verified_at: now,
        expires_at: resetTokenExpiresAt,
        updated_at: now,
        metadata: {
          ...(session.metadata || {}),
          reset_token_expires_minutes:
            securityConfig.RESET_TOKEN_EXPIRES_MINUTES,
          verified_ip_address: ip_address || null,
          verified_user_agent: user_agent || null,
        },
      },
    });

    await authLogService.logAttempt({
      identifier: rawIdentifier,
      ip_address,
      user_agent,
      status: 'THANH_CONG',
      failure_reason: 'VERIFY_RESET_CODE_SUCCESS',
    });

    return {
      resetToken,
      expiresInMinutes: securityConfig.RESET_TOKEN_EXPIRES_MINUTES,
    };
  },

  changePasswordAfterReset: async (identifier, resetToken, newPassword) => {
    const rawIdentifier = cleanInput(
      identifier,
      identifier?.includes('@') ? 'email' : 'phone'
    );

    if (!rawIdentifier || !resetToken || !newPassword) {
      const err = new Error('Yêu cầu đặt lại mật khẩu không hợp lệ.');
      err.status = 400;
      err.code = 'INVALID_CHANGE_PASSWORD_REQUEST';
      throw err;
    }

    if (newPassword.length < 6) {
      const err = new Error('Mật khẩu mới cần có ít nhất 6 ký tự.');
      err.status = 400;
      err.code = 'WEAK_PASSWORD';
      throw err;
    }

    const now = new Date();
    const resetTokenHash = hashResetSecret(resetToken);

    const session = await basePrisma.password_reset_sessions.findFirst({
      where: {
        identifier: rawIdentifier,
        reset_token_hash: resetTokenHash,
        status: 'VERIFIED',
        deleted_at: null,
      },
      orderBy: { verified_at: 'desc' },
    });

    if (!session) {
      const err = new Error(
        'Phiên đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.'
      );
      err.status = 400;
      err.code = 'INVALID_RESET_SESSION';
      throw err;
    }

    if (session.locked_until && new Date(session.locked_until) > now) {
      const minutesLeft = Math.ceil(
        (new Date(session.locked_until).getTime() - now.getTime()) / 60000
      );

      const err = new Error(
        `Phiên đặt lại mật khẩu đang bị khóa. Vui lòng thử lại sau ${minutesLeft} phút.`
      );
      err.status = 429;
      err.code = 'RESET_SESSION_LOCKED';
      err.minutesLeft = minutesLeft;
      throw err;
    }

    if (new Date(session.expires_at) < now) {
      await basePrisma.password_reset_sessions.update({
        where: { id: session.id },
        data: { status: 'EXPIRED', updated_at: now },
      });

      const err = new Error(
        'Phiên đặt lại mật khẩu đã hết hạn. Vui lòng yêu cầu mã mới.'
      );
      err.status = 400;
      err.code = 'RESET_TOKEN_EXPIRED';
      throw err;
    }

    const user = await basePrisma.users.findFirst({
      where: { id: session.user_id, deleted_at: null },
    });

    if (!user) {
      const err = new Error('Tài khoản không còn tồn tại hoặc đã bị xóa.');
      err.status = 404;
      err.code = 'RESET_USER_NOT_FOUND';
      throw err;
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await basePrisma.$transaction(async (tx) => {
      await tx.users.update({
        where: { id: user.id },
        data: {
          password: hashedPassword,
          attempt_count: 0,
          updated_at: now,
        },
      });

      await tx.password_reset_sessions.update({
        where: { id: session.id },
        data: {
          status: 'COMPLETED',
          reset_token_hash: null,
          updated_at: now,
          metadata: {
            ...(session.metadata || {}),
            completed_at: now.toISOString(),
          },
        },
      });

      await tx.password_reset_sessions.updateMany({
        where: {
          user_id: user.id,
          id: { not: session.id },
          status: { in: ['PENDING', 'VERIFIED', 'LOCKED'] },
          deleted_at: null,
        },
        data: {
          status: 'CANCELLED',
          updated_at: now,
        },
      });
    });

    return { userId: user.id, changed: true };
  },

  resetPassword: async (email, otp, newPassword) => {
    const user = await authService.verifyOTP(email, otp);
    if (!user) {
      const err = new Error('Mã OTP không hợp lệ hoặc đã hết hạn.');
      err.status = 400;
      err.code = 'INVALID_OTP';
      throw err;
    }
    await authService.updatePassword(email, newPassword);
    return { changed: true };
  },

  saveResetToken: async (userId, otp) => {
    return await basePrisma.users.update({
      where: { id: userId },
      data: {
        reset_token: otp,
        reset_expires: new Date(
          Date.now() + securityConfig.RESET_OTP_EXPIRES_MINUTES * 60 * 1000
        ),
      },
    });
  },

  verifyOTP: async (email, otp) => {
    return await basePrisma.users.findFirst({
      where: {
        email,
        reset_token: otp,
        reset_expires: { gte: new Date() },
      },
    });
  },

  updatePassword: async (email, newPassword) => {
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    return await basePrisma.users.update({
      where: { email },
      data: {
        password: hashedPassword,
        reset_token: null,
        reset_expires: null,
      },
    });
  },

  getPendingUsers: async (actorRole, actorTenantId) => {
    try {
      const users = await basePrisma.users.findMany({
        where: {
          status: 'CHO_DUYET',
          deleted_at: null,
          ...(actorRole !== 'SYSTEM_ADMIN' && actorTenantId
            ? { tenant_id: actorTenantId }
            : {}),
        },
        orderBy: { created_at: 'desc' },
        take: 30,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          status: true,
          role: true,
          tenant_id: true,
          created_at: true,
          tenants: {
            where: { deleted_at: null },
            select: {
              id: true,
              name: true,
              description: true,
              slug: true,
              status: true,
            },
          },
        },
      });

      return users.map(({ tenants, ...user }) => ({
        ...user,
        tenant: tenants || null,
      }));
    } catch (error) {
      console.error('[getPendingUsers Error]:', error);
      throw error;
    }
  },

  queryReviewableUsers: async (filters, actorRole, actorTenantId) => {
    try {
      const {
        status,
        role,
        searchKeyword,
        fromDate,
        toDate,
        page = 1,
        limit = 20,
      } = filters;

      const whereClause = {
        deleted_at: null,
        ...(actorRole !== 'SYSTEM_ADMIN' ? { tenant_id: actorTenantId } : {}),
      };

      const isFilterNeedsRevision = status === 'NEEDS_REVISION';
      if (isFilterNeedsRevision) {
        whereClause.status = 'CHO_DUYET';
      } else if (status) {
        whereClause.status = status;
      } else {
        whereClause.status = {
          in: ['CHO_DUYET', 'TU_CHOI', 'DA_DUYET', 'BI_KHOA', 'BI_CAM', 'TAM_NGUNG'],
        };
      }

      if (role) {
        whereClause.role = role;
      }

      if (fromDate || toDate) {
        whereClause.updated_at = {};
        if (fromDate) whereClause.updated_at.gte = new Date(fromDate);
        if (toDate) whereClause.updated_at.lte = new Date(toDate);
      }

      if (searchKeyword && searchKeyword.trim() !== '') {
        const keyword = searchKeyword.trim();
        whereClause.OR = [
          { name: { contains: keyword, mode: 'insensitive' } },
          { temp_full_name: { contains: keyword, mode: 'insensitive' } },
          { email: { contains: keyword, mode: 'insensitive' } },
          { phone: { contains: keyword, mode: 'insensitive' } },
        ];
      }

      const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
      const take = parseInt(limit, 10);

      const [totalRecords, users] = await Promise.all([
        basePrisma.users.count({ where: whereClause }),
        basePrisma.users.findMany({
          where: whereClause,
          skip,
          take,
          orderBy: { updated_at: 'desc' },
          select: {
            ...PRISMA_SELECTS.USER_REGISTRATION,
            tenants: {
              select: PRISMA_SELECTS.TENANT_STANDARD,
            },
          },
        }),
      ]);

      const enrichedData = await Promise.all(
        users.map(async (user) => {
          let linkedMember = null;
          let openCase = null;

          try {
            openCase = await basePrisma.onboarding_cases.findFirst({
              where: {
                user_id: user.id,
                deleted_at: null,
                process_kind: 'REGISTER',
              },
              orderBy: { created_at: 'desc' },
              select: {
                id: true,
                case_type: true,
                status: true,
                review_note: true,
                rejection_reason: true,
                agreed_at: true,
                agreed_tos_version: true,
                agreed_clan_rules_version: true,
                agreed_rules_checksum: true,
                metadata: true,
              },
            });
          } catch (e) {
            console.error('[queryReviewableUsers][Case]', e.message || e);
          }

          const rawCaseMeta =
            openCase?.metadata && typeof openCase.metadata === 'object'
              ? openCase.metadata
              : {};
          const profile =
            rawCaseMeta.registration_profile &&
            typeof rawCaseMeta.registration_profile === 'object'
              ? rawCaseMeta.registration_profile
              : rawCaseMeta;
          const spafApplicant =
            profile.applicant && typeof profile.applicant === 'object'
              ? profile.applicant
              : {};
          const spafLineage =
            profile.lineage_and_family && typeof profile.lineage_and_family === 'object'
              ? profile.lineage_and_family
              : {};
          const spafGov =
            profile.governance_and_proofs && typeof profile.governance_and_proofs === 'object'
              ? profile.governance_and_proofs
              : {};
          const spafClanSetup =
            profile.clan_setup_info && typeof profile.clan_setup_info === 'object'
              ? profile.clan_setup_info
              : {};

          // [NOP-V3.1-SMOKEBUG3] Đồng bộ dữ liệu SPAF v2.0-NOP (CTX-01..06) vào temp_snapshot
          // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
          const baseSnap =
            user.temp_snapshot && typeof user.temp_snapshot === 'object'
              ? user.temp_snapshot
              : {};
          const hydratedSpafSnapshot = {
            ...baseSnap,
            full_name:
              profile.full_name ||
              spafApplicant.full_name ||
              baseSnap.full_name ||
              user.temp_full_name ||
              '',
            alias:
              profile.alias ||
              spafApplicant.alias_name ||
              baseSnap.alias ||
              '',
            gender:
              profile.gender ||
              spafApplicant.gender ||
              baseSnap.gender ||
              'NAM',
            birth_year:
              profile.birth_year ??
              spafApplicant.birth_date_info?.year ??
              baseSnap.birth_year ??
              null,
            father_name:
              profile.father_name ||
              (spafLineage.father && !spafLineage.father.is_unknown
                ? spafLineage.father.full_name
                : '') ||
              baseSnap.father_name ||
              '',
            mother_name:
              profile.mother_name ||
              (spafLineage.mother && !spafLineage.mother.is_unknown
                ? spafLineage.mother.full_name
                : '') ||
              baseSnap.mother_name ||
              '',
            grandfather_name:
              profile.grandfather_name ||
              (spafLineage.grandfather && !spafLineage.grandfather.is_unknown
                ? spafLineage.grandfather.full_name
                : '') ||
              baseSnap.grandfather_name ||
              '',
            grandmother_name:
              profile.grandmother_name ||
              (spafLineage.grandmother && !spafLineage.grandmother.is_unknown
                ? spafLineage.grandmother.full_name
                : '') ||
              baseSnap.grandmother_name ||
              '',
            referrer_name:
              profile.referrer_name ||
              spafGov.referrer?.full_name ||
              baseSnap.referrer_name ||
              '',
            referrer_phone:
              profile.referrer_phone ||
              spafGov.referrer?.phone ||
              baseSnap.referrer_phone ||
              '',
            claimed_member_id:
              profile.claimed_member_id ||
              profile.application_context?.target_member_id ||
              baseSnap.claimed_member_id ||
              null,
            earliest_ancestor_name:
              profile.earliest_ancestor_name ||
              spafClanSetup.founderAncestorName ||
              baseSnap.earliest_ancestor_name ||
              '',
            clan_origin_place:
              profile.clan_origin_place ||
              spafClanSetup.ancestralHallPlace ||
              baseSnap.clan_origin_place ||
              '',
            context_code:
              profile.context_code ||
              profile.application_context?.ctx_code ||
              baseSnap.context_code ||
              null,
            anchor_type:
              profile.anchor_type ||
              spafLineage.anchor_spec?.anchor_level ||
              baseSnap.anchor_type ||
              null,
          };
          // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
          user.temp_snapshot = hydratedSpafSnapshot;
          if (hydratedSpafSnapshot.full_name && !user.temp_full_name) {
            user.temp_full_name = hydratedSpafSnapshot.full_name;
          }

          // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
          const activeLink = user.tenant_id
            ? await basePrisma.user_member_links.findFirst({
                where: {
                  user_id: user.id,
                  // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
                  tenant_id: user.tenant_id,
                  deleted_at: null,
                },
                select: { member_id: true, status: true, role_in_tenant: true },
              })
            : null;

          const memberIdToInspect =
            activeLink?.member_id || profile.claimed_member_id || null;

          // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
          if (memberIdToInspect && user.tenant_id) {
            const rawMember = await basePrisma.members.findFirst({
              where: {
                id: memberIdToInspect,
                // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
                tenant_id: user.tenant_id,
                deleted_at: null,
              },
              select: {
                id: true,
                full_name: true,
                generation: true,
                gender: true,
                is_clan: true,
                child_type: true,
                is_alive: true,
                branch_id: true,
                status: true,
                role: true,
                branch: {
                  select: { id: true, name: true },
                },
                marriages_as_husband: {
                  where: { deleted_at: null },
                  select: {
                    id: true,
                    members_marriages_wife_idTomembers: {
                      select: { id: true, is_clan: true },
                    },
                  },
                  take: 5,
                },
                marriages_as_wife: {
                  where: { deleted_at: null },
                  select: {
                    id: true,
                    members_marriages_husband_idTomembers: {
                      select: { id: true, is_clan: true },
                    },
                  },
                  take: 5,
                },
              },
            });
            if (rawMember) {
              const rel = resolveMemberClanRelation(rawMember);
              const {
                marriages_as_husband,
                marriages_as_wife,
                ...cleanMember
              } = rawMember;
              linkedMember = {
                ...cleanMember,
                is_clan: rel.isClan,
                child_type: rel.childType,
              };
            }
          }

          const isFinalRejection =
            user.status === 'TU_CHOI' && rawCaseMeta.is_final_rejection === true;

          const isClanSetup =
            openCase?.case_type === 'CLAN_SETUP' || user.role === 'CLAN_ADMIN';
          const claimCategory = isClanSetup
            ? 'CLAN_SETUP_C2S'
            : profile.claimed_member_id
              ? 'CLAIM_EM'
              : 'NEW_MEMBER_21_FIELDS';

          const summaryObj =
            profile.claim_verification?.claimed_member_summary || {};
          const effectiveIsClan =
            linkedMember?.is_clan !== undefined
              ? linkedMember.is_clan
              : summaryObj.is_clan !== undefined
                ? summaryObj.is_clan
                : null;
          const effectiveChildType =
            linkedMember?.child_type ||
            summaryObj.child_type ||
            null;
          const resolvedRelationship =
            effectiveChildType ||
            profile.child_type ||
            profile.temp_relationship ||
            rawCaseMeta.link_type ||
            // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
            user.temp_relationship ||
            'CON_DE';

          // [UNIFIED-E2E-V2.1 Lát 1] Chấm điểm trùng đa tín hiệu cho hồ sơ chờ duyệt
          const dedupCheck =
            // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
            user.status === 'CHO_DUYET' && !isClanSetup && !profile.claimed_member_id && user.tenant_id
              ? await evaluateMemberDuplication(basePrisma, {
                  // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
                  tenantId: user.tenant_id,
                  profile: {
                    ...profile,
                    sp_core: rawCaseMeta.rap_seed?.sp_core,
                    sp_extended: rawCaseMeta.rap_seed?.sp_extended,
                  },
                })
              : { maxScore: 0, requiresConfirmation: false, candidates: [] };

          return {
            id: user.id,
            name: user.name,
            email: user.email,
            phone: user.phone,
            status: user.status,
            role: user.role,
            isFinalRejection,
            claimCategory,
            caseId: openCase?.id || null,
            caseType: openCase?.case_type || (isClanSetup ? 'CLAN_SETUP' : 'MEMBER_JOIN'),
            caseStatus: openCase?.status || null,
            reviewNote: openCase?.review_note || null,
            caseMetadata: rawCaseMeta,
            rapSeed: rawCaseMeta.rap_seed || null,
            dedupCheck,
            agreedRules: {
              agreed: Boolean(openCase?.agreed_at || profile.agreed_rules),
              agreedAt: openCase?.agreed_at || null,
              tosVersion: openCase?.agreed_tos_version || profile.agreed_tos_version || null,
              clanRulesVersion:
                openCase?.agreed_clan_rules_version ??
                profile.agreed_clan_rules_version ??
                null,
              checksum: openCase?.agreed_rules_checksum || null,
            },
            created_at: user.created_at,
            updated_at: user.updated_at,
            temp_snapshot: {
              full_name:
                // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
                profile.full_name || user.temp_full_name || user.name || 'Chưa khai báo',
              alias: profile.alias || null,
              gender: profile.gender || 'NAM',
              birth_year:
                // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
                profile.birth_year || user.temp_birth_year || 'Chưa khai báo',
              birth_month: profile.birth_month || null,
              birth_day: profile.birth_day || null,
              birth_place: profile.birth_place || null,
              death_year: profile.death_year || null,
              is_alive: profile.is_alive !== undefined ? profile.is_alive : true,
              generation: profile.generation || null,
              member_role: profile.member_role || 'THANH_VIEN',
              branch_name:
                // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
                profile.branch_name || user.temp_branch_name || 'Chưa khai báo',
              father_name:
                // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
                profile.father_name || user.temp_father_name || 'Chưa khai báo',
              mother_name: profile.mother_name || null,
              grandfather_name:
                profile.grandfather_name ||
                // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
                user.temp_grandfather_name ||
                'Chưa khai báo',
              grandmother_name: profile.grandmother_name || null,
              // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
              address: profile.address || user.temp_address || 'Chưa khai báo',
              is_clan: effectiveIsClan,
              relationship: resolvedRelationship,
              child_type: effectiveChildType,
              link_type: rawCaseMeta.link_type || null,
              // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
              note: profile.note || user.temp_note || 'Không có ghi chú',
              claimed_member_id: profile.claimed_member_id || null,
              referrer_name: profile.referrer_name || profile.referrer_info?.full_name || null,
              referrer_phone: profile.referrer_phone || profile.referrer_info?.phone || null,
              elder_name: profile.elder_name || null,
              elder_phone: profile.elder_phone || null,
              setup_purpose: profile.setup_purpose || null,
              known_generations: profile.known_generations || null,
              earliest_ancestor_name: profile.earliest_ancestor_name || null,
              clan_origin_place: profile.clan_origin_place || null,
              proof_documents: profile.proof_documents || [],
              social_profiles: profile.social_profiles || {},
              registration_reason: 'Nộp đơn gia nhập tộc hệ',
            },
            tenant: user.tenants || null,
            member_profile: linkedMember,
          };
        })
      );

      const c1CaseWhere = {
        deleted_at: null,
        process_kind: 'REGISTER',
        ...(actorRole !== 'SYSTEM_ADMIN'
          ? { tenant_id: actorTenantId, case_type: 'MEMBER_JOIN' }
          : {}),
        status:
          status === 'TU_CHOI'
            ? { in: ['REJECTED'] }
            : status === 'DA_DUYET'
              ? { in: ['APPROVED', 'MERGED'] }
              : status === 'NEEDS_REVISION'
                ? { in: ['NEEDS_REVISION'] }
                : { in: ['SUBMITTED', 'UNDER_REVIEW', 'NEEDS_REVISION'] },
        users: {
          status: 'DA_DUYET',
          deleted_at: null,
        },
      };

      const c1Cases = await basePrisma.onboarding_cases.findMany({
        where: c1CaseWhere,
        orderBy: { updated_at: 'desc' },
        take: 30,
        include: {
          users: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              status: true,
              role: true,
              created_at: true,
              updated_at: true,
            },
          },
          tenants: {
            select: PRISMA_SELECTS.TENANT_STANDARD,
          },
        },
      });

      const c1Items = await Promise.all(
        c1Cases.map(async (c) => {
          const u = c.users;
          const rawCaseMeta = c.metadata && typeof c.metadata === 'object' ? c.metadata : {};
          const profile =
            rawCaseMeta.registration_profile &&
            typeof rawCaseMeta.registration_profile === 'object'
              ? rawCaseMeta.registration_profile
              : rawCaseMeta;

          let linkedMember = null;
          if (profile.claimed_member_id && c.tenant_id) {
            const rawMember = await basePrisma.members.findFirst({
              where: {
                id: profile.claimed_member_id,
                tenant_id: c.tenant_id,
                deleted_at: null,
              },
              select: {
                id: true,
                full_name: true,
                generation: true,
                gender: true,
                is_clan: true,
                child_type: true,
                is_alive: true,
                branch_id: true,
                status: true,
                role: true,
                branch: { select: { id: true, name: true } },
                marriages_as_husband: {
                  where: { deleted_at: null },
                  select: {
                    id: true,
                    members_marriages_wife_idTomembers: {
                      select: { id: true, is_clan: true },
                    },
                  },
                  take: 5,
                },
                marriages_as_wife: {
                  where: { deleted_at: null },
                  select: {
                    id: true,
                    members_marriages_husband_idTomembers: {
                      select: { id: true, is_clan: true },
                    },
                  },
                  take: 5,
                },
              },
            });
            if (rawMember) {
              const rel = resolveMemberClanRelation(rawMember);
              const {
                marriages_as_husband,
                marriages_as_wife,
                ...cleanMember
              } = rawMember;
              linkedMember = {
                ...cleanMember,
                is_clan: rel.isClan,
                child_type: rel.childType,
              };
            }
          }

          const isClanSetup = c.case_type === 'CLAN_SETUP';
          const mappedStatus =
            c.status === 'REJECTED'
              ? 'TU_CHOI'
              : c.status === 'APPROVED' || c.status === 'MERGED'
                ? 'DA_DUYET'
                : 'CHO_DUYET';

          const summaryObj =
            profile.claim_verification?.claimed_member_summary || {};
          const effectiveIsClan =
            linkedMember?.is_clan !== undefined
              ? linkedMember.is_clan
              : summaryObj.is_clan !== undefined
                ? summaryObj.is_clan
                : null;
          const effectiveChildType =
            linkedMember?.child_type ||
            summaryObj.child_type ||
            null;
          const resolvedRelationship =
            effectiveChildType ||
            profile.child_type ||
            profile.temp_relationship ||
            rawCaseMeta.link_type ||
            'CON_DE';

          const dedupCheck =
            mappedStatus === 'CHO_DUYET' && !isClanSetup && !profile.claimed_member_id && c.tenant_id
              ? await evaluateMemberDuplication(basePrisma, {
                  tenantId: c.tenant_id,
                  profile: {
                    ...profile,
                    sp_core: rawCaseMeta.rap_seed?.sp_core,
                    sp_extended: rawCaseMeta.rap_seed?.sp_extended,
                  },
                })
              : { maxScore: 0, requiresConfirmation: false, candidates: [] };

          return {
            id: u.id,
            caseId: c.id,
            isMultiHomeCase: true,
            name: u.name,
            email: u.email,
            phone: u.phone,
            status: mappedStatus,
            role: isClanSetup ? 'CLAN_ADMIN' : 'USER',
            isFinalRejection:
              c.status === 'REJECTED' && rawCaseMeta.is_final_rejection === true,
            claimCategory: isClanSetup ? 'CLAN_SETUP_C1S' : 'MULTIHOME_C1',
            caseType: c.case_type,
            caseStatus: c.status,
            reviewNote: c.review_note || null,
            caseMetadata: rawCaseMeta,
            rapSeed: rawCaseMeta.rap_seed || null,
            dedupCheck,
            agreedRules: {
              agreed: Boolean(c.agreed_at || profile.agreed_rules),
              agreedAt: c.agreed_at || null,
              tosVersion: c.agreed_tos_version || profile.agreed_tos_version || null,
              clanRulesVersion:
                c.agreed_clan_rules_version ??
                profile.agreed_clan_rules_version ??
                null,
              checksum: c.agreed_rules_checksum || null,
            },
            created_at: c.created_at,
            updated_at: c.updated_at,
            temp_snapshot: {
              full_name: profile.full_name || u.name || 'Chưa khai báo',
              alias: profile.alias || null,
              gender: profile.gender || 'NAM',
              birth_year: profile.birth_year || 'Chưa khai báo',
              birth_month: profile.birth_month || null,
              birth_day: profile.birth_day || null,
              birth_place: profile.birth_place || null,
              death_year: profile.death_year || null,
              is_alive: profile.is_alive !== undefined ? profile.is_alive : true,
              generation: profile.generation || null,
              member_role: profile.member_role || 'THANH_VIEN',
              branch_name: profile.branch_name || 'Chưa khai báo',
              father_name: profile.father_name || 'Chưa khai báo',
              mother_name: profile.mother_name || null,
              grandfather_name: profile.grandfather_name || 'Chưa khai báo',
              grandmother_name: profile.grandmother_name || null,
              address: profile.address || 'Chưa khai báo',
              relationship: resolvedRelationship,
              child_type: effectiveChildType,
              link_type: rawCaseMeta.link_type || null,
              note: profile.note || 'Không có ghi chú',
              claimed_member_id: profile.claimed_member_id || null,
              referrer_name: profile.referrer_name || profile.referrer_info?.full_name || null,
              referrer_phone: profile.referrer_phone || profile.referrer_info?.phone || null,
              elder_name: profile.elder_name || null,
              elder_phone: profile.elder_phone || null,
              setup_purpose: profile.setup_purpose || null,
              known_generations: profile.known_generations || null,
              earliest_ancestor_name: profile.earliest_ancestor_name || null,
              clan_origin_place: profile.clan_origin_place || null,
              proof_documents: profile.proof_documents || [],
              social_profiles: profile.social_profiles || {},
              registration_reason: isClanSetup
                ? 'Thành viên hiện hữu lập dòng họ mới (C1-S)'
                : 'Thành viên hiện hữu xin gia nhập dòng họ thứ hai (C1)',
            },
            tenant: c.tenants || null,
            member_profile: linkedMember,
          };
        })
      );

      const filteredEnriched = isFilterNeedsRevision
        ? enrichedData.filter((item) => item?.caseStatus === 'NEEDS_REVISION')
        : enrichedData;

      const combinedData = [...c1Items, ...filteredEnriched];
      const effectiveTotal = isFilterNeedsRevision
        ? combinedData.length
        : totalRecords + c1Items.length;

      return {
        pagination: {
          total_records: effectiveTotal,
          current_page: parseInt(page, 10),
          limit: take,
          total_pages: Math.max(1, Math.ceil(effectiveTotal / take)),
        },
        data: combinedData,
      };
    } catch (error) {
      console.error('❌ [queryReviewableUsers Advanced Exception]:', error.message);
      throw error;
    }
  },

  processUserApproval: async (payload) => {
    const {
      userId,
      caseId: explicitCaseId,
      newStatus,
      adminNote,
      actorId,
      role,
      actorTenantId,
      actorStatus,
      correlation_id,
      correlationId: correlationIdCamel,
      isFinalRejection,
      targetMemberId,
      confirmDistinctPerson,
      grantUnanchored,
      grantMaxOpenLots,
      grantDurationDays,
      approvedAnchorMemberId,
      anchorResolutionStatus,
    } = payload;

    const finalRejection =
      isFinalRejection === true ||
      isFinalRejection === 'true' ||
      isFinalRejection === 1;

    if (!adminNote || adminNote.trim() === '') {
      const error = new Error('Tiến trình bị hủy. Ghi chú phê duyệt không được phép để trống.');
      error.status = 400;
      throw error;
    }

    const sourceUser = await basePrisma.users.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });
    if (!sourceUser) {
      throw new Error('Không tìm thấy tài khoản yêu cầu phê duyệt.');
    }

    if (sourceUser.status === 'DA_DUYET') {
      const targetMultiHomeCase = await basePrisma.onboarding_cases.findFirst({
        where: {
          ...(explicitCaseId ? { id: explicitCaseId } : {}),
          user_id: userId,
          deleted_at: null,
          process_kind: 'REGISTER',
          ...(role !== 'SYSTEM_ADMIN' && actorTenantId && !explicitCaseId
            ? { tenant_id: actorTenantId }
            : {}),
          status: {
            in: [
              'SUBMITTED',
              'UNDER_REVIEW',
              'NEEDS_REVISION',
              'DRAFT',
              'PROFILE_COMPLETED',
              'FAMILY_TREE_DRAFT',
            ],
          },
        },
        orderBy: { created_at: 'desc' },
        select: { id: true },
      });

      if (targetMultiHomeCase) {
        const membershipService = require('../membership/membership.service');
        return membershipService.approveMultiHomeCase({
          caseId: targetMultiHomeCase.id,
          newStatus,
          adminNote,
          actorId,
          actorRole: role,
          actorTenantId,
          actorStatus,
          isFinalRejection: finalRejection,
          targetMemberId: targetMemberId || null,
          confirmDistinctPerson: confirmDistinctPerson === true,
          grantUnanchored,
          grantMaxOpenLots,
          grantDurationDays,
          correlationId: correlation_id || correlationIdCamel || null,
        });
      }
    }

    if (sourceUser.status === 'TU_CHOI' && newStatus === 'CHO_DUYET') {
      return authService.reopenRejectedUser({
        userId,
        adminNote,
        actorId,
        role,
        actorTenantId,
        actorStatus,
        correlation_id: correlation_id || correlationIdCamel || undefined,
      });
    }

    if (
      sourceUser.status === 'TU_CHOI' &&
      newStatus === 'TU_CHOI' &&
      finalRejection
    ) {
      return authService.markFinalRejection({
        userId,
        adminNote,
        actorId,
        role,
        actorTenantId,
        actorStatus,
        correlation_id: correlation_id || correlationIdCamel || undefined,
      });
    }

    const pastAttemptsCount = await basePrisma.business_process_logs.count({
      where: {
        process_type: 'USER_APPROVAL',
        metadata: { path: ['context', 'target_id'], equals: userId },
      },
    });
    const currentAttemptNo = pastAttemptsCount + 1;

    const C =
      correlation_id ||
      correlationIdCamel ||
      prisma.correlation.create();

    let securityLogIdentifier = 'unknown';
    let resultUser = null;

    resultUser = await basePrisma.$transaction(
      async (tx) => {
        const targetUser = await tx.users.findUnique({
          where: { id: userId },
          select: {
            id: true,
            tenant_id: true,
            status: true,
            phone: true,
            email: true,
            name: true,
            role: true,
            tenants: {
              select: {
                id: true,
                name: true,
                status: true,
                social_configs: true,
              },
            },
          },
        });

        if (!targetUser) {
          throw new Error('Không tìm thấy tài khoản yêu cầu phê duyệt.');
        }

        const openCase = await tx.onboarding_cases.findFirst({
          where: {
            ...(explicitCaseId ? { id: explicitCaseId } : {}),
            user_id: userId,
            deleted_at: null,
            process_kind: 'REGISTER',
            ...(role !== 'SYSTEM_ADMIN' && actorTenantId && !explicitCaseId
              ? { tenant_id: actorTenantId }
              : {}),
            status: {
              in: [
                'SUBMITTED',
                'UNDER_REVIEW',
                'NEEDS_REVISION',
                'DRAFT',
                'PROFILE_COMPLETED',
                'FAMILY_TREE_DRAFT',
              ],
            },
          },
          orderBy: { created_at: 'desc' },
        });

        const isMultiHomeCase = targetUser.status === 'DA_DUYET' && Boolean(openCase);

        if (targetUser.status !== 'CHO_DUYET' && !isMultiHomeCase) {
          throw new Error('DENIED');
        }

        if (!['DA_DUYET', 'TU_CHOI'].includes(newStatus)) {
          const error = new Error('newStatus chỉ nhận DA_DUYET hoặc TU_CHOI.');
          error.status = 400;
          throw error;
        }

        if (actorId === userId) {
          throw new Error('DENIED');
        }
        if (role === 'CLAN_ADMIN' && actorStatus !== 'DA_DUYET') {
          throw new Error('DENIED');
        }

        // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
        const effectiveTargetTenantId = openCase?.tenant_id || targetUser.tenant_id;
        const effectiveTargetTenant = effectiveTargetTenantId
          ? await tx.tenants.findUnique({
              where: { id: effectiveTargetTenantId },
              select: { id: true, name: true, status: true, social_configs: true },
            })
          : targetUser.tenants;

        const isClanSetup =
          openCase?.case_type === 'CLAN_SETUP' ||
          (!isMultiHomeCase && targetUser.role === 'CLAN_ADMIN');

        if (isClanSetup && role !== 'SYSTEM_ADMIN') {
          throw new Error('DENIED');
        }
        if (role !== 'SYSTEM_ADMIN' && effectiveTargetTenantId !== actorTenantId) {
          throw new Error('DENIED');
        }

        securityLogIdentifier = targetUser.phone || targetUser.email || 'unknown';
        const oldUserStatus = targetUser.status;
        const finalReason = adminNote.trim();

        const caseMeta =
          openCase?.metadata && typeof openCase.metadata === 'object'
            ? openCase.metadata
            : {};
        const profile =
          caseMeta.registration_profile &&
          typeof caseMeta.registration_profile === 'object'
            ? caseMeta.registration_profile
            : caseMeta;

        const snapshotName =
          profile.full_name || targetUser.name || 'Thành viên';

        let resolvedMemberId = null;
        let createdNewMember = false;
        let grantedUnanchoredAccess = false;

        if (newStatus === 'DA_DUYET') {
          if (!effectiveTargetTenantId) {
            const err = new Error('Hồ sơ thiếu mã định danh dòng họ (tenant_id).');
            err.status = 400;
            throw err;
          }

          const claimedMemberId =
            targetMemberId || profile.claimed_member_id || null;

          // [UNIFIED-E2E-V2.1 Lát 1] Chặn cứng HTTP 422 nếu trùng >= 75 điểm mà thiếu confirmDistinctPerson
          await assertNoUnconfirmedDuplicate(tx, {
            tenantId: effectiveTargetTenantId,
            profile: {
              ...profile,
              sp_core: caseMeta.rap_seed?.sp_core,
              sp_extended: caseMeta.rap_seed?.sp_extended,
            },
            claimedMemberId,
            isClanSetup,
            confirmDistinctPerson: confirmDistinctPerson === true,
          });

          if (claimedMemberId && !isClanSetup) {
            const existingEm = await tx.members.findFirst({
              where: {
                id: claimedMemberId,
                tenant_id: effectiveTargetTenantId,
                deleted_at: null,
              },
              select: { id: true, full_name: true, status: true },
            });

            if (!existingEm || existingEm.status !== 'CHINH_THUC') {
              const err = new Error(
                'Thành viên được chọn trên cây không tồn tại hoặc chưa ở trạng thái chính thức.'
              );
              err.status = 400;
              err.code = 'INVALID_CLAIMED_MEMBER';
              throw err;
            }

            const existingActiveOwner = await tx.user_member_links.findFirst({
              where: {
                tenant_id: effectiveTargetTenantId,
                member_id: existingEm.id,
                status: 'DA_DUYET',
                deleted_at: null,
                user_id: { not: userId },
              },
              select: { id: true, user_id: true },
            });

            if (existingActiveOwner) {
              const conflictErr = new Error(
                'Thành viên này trên cây phả hệ đã được liên kết với một tài khoản khác.'
              );
              conflictErr.status = 409;
              conflictErr.code = 'EM_ALREADY_CLAIMED';
              throw conflictErr;
            }

            resolvedMemberId = existingEm.id;
          } else {
            const memberGender = VALID_MEMBER_GENDERS.has(profile.gender)
              ? profile.gender
              : 'NAM';
            const memberRole = isClanSetup
              ? 'TRUONG_HO'
              : VALID_MEMBER_ROLES.has(profile.member_role)
                ? profile.member_role
                : 'THANH_VIEN';
            const memberChildType = isClanSetup
              ? 'CON_DE'
              : VALID_MEMBER_CHILD_TYPES.has(profile.child_type)
                ? profile.child_type
                : VALID_MEMBER_CHILD_TYPES.has(profile.temp_relationship)
                  ? profile.temp_relationship
                  : 'CON_DE';
            const memberIsClan = isClanSetup
              ? true
              : !['CON_DAU', 'CON_RE'].includes(memberChildType);

            const newMember = await tx.members.create({
              data: {
                tenant_id: effectiveTargetTenantId,
                full_name: profile.full_name || targetUser.name || 'Thành viên mới',
                alias: profile.alias || null,
                gender: memberGender,
                is_clan: memberIsClan,
                child_type: memberChildType,
                is_alive:
                  profile.is_alive !== undefined ? Boolean(profile.is_alive) : true,
                generation:
                  profile.generation != null
                    ? Number(profile.generation)
                    : isClanSetup
                      ? 1
                      : null,
                birth_year:
                  profile.birth_year != null ? Number(profile.birth_year) : null,
                birth_month:
                  profile.birth_month != null ? Number(profile.birth_month) : null,
                birth_day:
                  profile.birth_day != null ? Number(profile.birth_day) : null,
                birth_note: profile.birth_place || null,
                death_year:
                  profile.death_year != null ? Number(profile.death_year) : null,
                phone_number: profile.phone || targetUser.phone || null,
                email: profile.email || targetUser.email || null,
                role: memberRole,
                status: 'CHINH_THUC',
                social_profiles:
                  profile.social_profiles &&
                  typeof profile.social_profiles === 'object'
                    ? profile.social_profiles
                    : {},
                note: buildMemberNoteFromProfile(profile),
                changed_by: actorId,
                ...creatorStamp({ id: actorId, member_id: null }),
              },
            });

            resolvedMemberId = newMember.id;
            createdNewMember = true;

            try {
              let resAddrId = null;
              let originAddrId = null;
              if (profile.address && String(profile.address).trim()) {
                const resAddr = await upsertAddress(tx, effectiveTargetTenantId, actorId, {
                  country_code: 'VN',
                  full_address: String(profile.address).trim(),
                });
                if (resAddr?.id) {
                  resAddrId = resAddr.id;
                  await tx.member_residences.create({
                    data: {
                      tenant_id: effectiveTargetTenantId,
                      member_id: newMember.id,
                      address_id: resAddr.id,
                      kind: 'RESIDENCE',
                      is_current: true,
                      changed_by: actorId,
                    },
                  });
                }
              }
              if (profile.birth_place && String(profile.birth_place).trim()) {
                const origAddr = await upsertAddress(tx, effectiveTargetTenantId, actorId, {
                  country_code: 'VN',
                  full_address: String(profile.birth_place).trim(),
                });
                if (origAddr?.id) {
                  originAddrId = origAddr.id;
                  await tx.member_residences.create({
                    data: {
                      tenant_id: effectiveTargetTenantId,
                      member_id: newMember.id,
                      address_id: origAddr.id,
                      kind: 'ORIGIN',
                      is_current: false,
                      changed_by: actorId,
                    },
                  });
                }
              }
              if (resAddrId || originAddrId) {
                await tx.members.update({
                  where: { id: newMember.id },
                  data: {
                    ...(resAddrId ? { current_address_id: resAddrId } : {}),
                    ...(originAddrId ? { origin_address_id: originAddrId } : {}),
                  },
                });
              }
            } catch (addrErr) {
              console.error('[USER_APPROVAL][SHARED_ADDRESS]', addrErr.message || addrErr);
            }

            await auditService.logAction(
              'THEM_MOI',
              'members',
              newMember.id,
              null,
              {
                full_name: newMember.full_name,
                status: 'CHINH_THUC',
                role: memberRole,
                tenant_id: effectiveTargetTenantId,
              },
              actorId,
              finalReason,
              effectiveTargetTenantId,
              C,
              tx
            );
          }

          // Tạo / Cập nhật bản ghi SSOT user_member_links + ghi source_onboarding_case_id
          const assignedRoleInTenant = isClanSetup ? 'CLAN_ADMIN' : 'USER';
          const resolvedLinkType =
            caseMeta.link_type ||
            (isClanSetup ? 'PRIMARY_PATERNAL' : isMultiHomeCase ? 'SPOUSE_FAMILY' : 'PRIMARY_PATERNAL');

          const existingDefaultLink = await tx.user_member_links.findFirst({
            where: {
              user_id: userId,
              is_default: true,
              status: 'DA_DUYET',
              deleted_at: null,
            },
            select: { id: true },
          });

          const existingTenantLink = await tx.user_member_links.findFirst({
            where: {
              user_id: userId,
              tenant_id: effectiveTargetTenantId,
              deleted_at: null,
            },
            select: { id: true, is_default: true },
          });

          const resolvedIsDefault = isMultiHomeCase
            ? false
            : existingTenantLink
              ? existingTenantLink.is_default || !existingDefaultLink
              : !existingDefaultLink;

          const upsertedLink = await membershipLinkService.upsertLink(tx, {
            userId,
            tenantId: effectiveTargetTenantId,
            memberId: resolvedMemberId,
            linkType: resolvedLinkType,
            roleInTenant: assignedRoleInTenant,
            isDefault: resolvedIsDefault,
            approvedBy: actorId,
            sourceOnboardingCaseId: openCase?.id || null,
          });

          // [2026-12-03T18:15:00+07:00] QX-MULTIHOME-AUDIT: Ghi vết audit_logs cho user_member_links
          if (upsertedLink?.id) {
            await auditService.logAction(
              existingTenantLink ? 'CAP_NHAT' : 'THEM_MOI',
              'user_member_links',
              upsertedLink.id,
              existingTenantLink ? { id: existingTenantLink.id, is_default: existingTenantLink.is_default } : null,
              {
                user_id: userId,
                tenant_id: effectiveTargetTenantId,
                member_id: resolvedMemberId,
                link_type: resolvedLinkType,
                role_in_tenant: assignedRoleInTenant,
                status: 'DA_DUYET',
                is_default: resolvedIsDefault,
              },
              actorId,
              finalReason,
              effectiveTargetTenantId,
              C,
              tx
            );
          }

          // [UNIFIED-E2E-V2.1 Lát 1] Cấp UNANCHORED_GRANT trong cùng DB Transaction nếu Admin chấp thuận
          const seedWantsGrant = Boolean(caseMeta.rap_seed?.needs_unanchored_grant);
          const shouldGrantUnanchored =
            !isClanSetup &&
            !claimedMemberId &&
            (grantUnanchored !== undefined
              ? Boolean(grantUnanchored)
              : seedWantsGrant);

          if (shouldGrantUnanchored) {
            await setUnanchoredGrant({
              actor: { id: actorId, role },
              tenantId: effectiveTargetTenantId,
              targetUserId: userId,
              enabled: true,
              maxOpenLots: grantMaxOpenLots ?? null,
              durationDays: grantDurationDays ?? null,
              reason: `Cấp tự động khi duyệt RAP (${finalReason})`,
              correlationId: C,
              db: tx,
            });
            grantedUnanchoredAccess = true;
          }

          // [PHASE-0 W0.2] G-02 (DOWNGRADED_TO_ANC0) + luu ben vung mfo_flow_id vao onboarding_cases.metadata
          try {
            const { resolveMfoFlowFromNop } = require('../mfo/mfo.payload.js');
            const normAnchorRes = String(anchorResolutionStatus || '').toUpperCase();
            const isDowngradedToAnc0 =
              normAnchorRes === 'DOWNGRADE_TO_ANC0' || normAnchorRes === 'DOWNGRADED_TO_ANC0';
            const rawSpaf = (caseMeta && (caseMeta.spaf || caseMeta.registration_profile)) || {};
            const nextSpaf = isDowngradedToAnc0
              ? {
                  ...rawSpaf,
                  anchor_level: 'ANC-0',
                  anchor_type: 'ANC-0',
                  anchor_spec: {
                    ...(rawSpaf.anchor_spec || {}),
                    anchor_level: 'ANC-0',
                    anchor_type: 'ANC-0',
                    anchor_resolution_status: 'DOWNGRADED_TO_ANC0',
                  },
                }
              : rawSpaf;
            // [CODE-GAP-02 / G-02] Khi hạ cấp ANC-0, rap_seed (được resolveMfoFlowFromNop ưu tiên trước spaf)
            // phải được đồng bộ ANC-0 để anchor cũ trong seed không ghi đè quyết định hạ cấp.
            const seedForResolve = isDowngradedToAnc0
              ? downgradeRapSeedToAnc0(caseMeta?.rap_seed)
              : caseMeta?.rap_seed || null;
            const resolvedMfoFlow = resolveMfoFlowFromNop(seedForResolve, nextSpaf);
            const nextMeta = {
              ...(caseMeta || {}),
              ...(isDowngradedToAnc0 ? { spaf: nextSpaf } : {}),
              ...(isDowngradedToAnc0 && caseMeta?.rap_seed && typeof caseMeta.rap_seed === 'object'
                ? {
                    rap_seed: {
                      ...downgradeRapSeedToAnc0(caseMeta.rap_seed),
                      mfo_flow_id: resolvedMfoFlow.mfo_flow_id,
                    },
                  }
                : {}),
              ...(isDowngradedToAnc0 && caseMeta?.registration_profile && typeof caseMeta.registration_profile === 'object'
                ? { registration_profile: downgradeSpafAnchorsToAnc0(caseMeta.registration_profile) }
                : {}),
              mfo_flow_id: resolvedMfoFlow.mfo_flow_id,
              nop_handoff: {
                ...(caseMeta?.nop_handoff || {}),
                anchor_level: resolvedMfoFlow.anchor_level,
                mfo_flow_id: resolvedMfoFlow.mfo_flow_id,
                lot_mode: resolvedMfoFlow.lotMode,
                anchor_resolution_status: isDowngradedToAnc0
                  ? 'DOWNGRADED_TO_ANC0'
                  : (normAnchorRes || caseMeta?.nop_handoff?.anchor_resolution_status || null),
                approved_anchor_member_id: isDowngradedToAnc0
                  ? null
                  : (approvedAnchorMemberId || caseMeta?.nop_handoff?.approved_anchor_member_id || null),
                resolved_at: new Date().toISOString(),
              },
            };
            if (openCase?.id) {
              await tx.onboarding_cases.update({
                where: { id: openCase.id },
                data: { metadata: nextMeta },
              });
            }
          } catch (handoffErr) {
            // [CODE-GAP-02] Fail-Closed: mọi lỗi handoff (kể cả lỗi ghi DB) phải rollback transaction duyệt,
            // không được nuốt lỗi để hồ sơ bị duyệt mà thiếu mfo_flow_id.
            console.error('[W0.2_HANDOFF_ERROR]', handoffErr?.message || handoffErr);
            throw handoffErr;
          }
        }

        const nextUserRole = isMultiHomeCase
          ? targetUser.role
          : newStatus === 'DA_DUYET'
            ? isClanSetup
              ? 'CLAN_ADMIN'
              : targetUser.role === 'VIEWER'
                ? 'USER'
                : targetUser.role
            : targetUser.role;

        const nextUserStatus = isMultiHomeCase ? targetUser.status : newStatus;

        if (!isMultiHomeCase) {
          await tx.users.update({
            where: { id: userId },
            data: {
              status: nextUserStatus,
              role: nextUserRole,
              changed_by: actorId,
            },
          });
        }

        let updatedTenantData = null;
        if (
          effectiveTargetTenant &&
          effectiveTargetTenant.status === 'CHO_DUYET' &&
          newStatus === 'DA_DUYET'
        ) {
          const currentSc =
            effectiveTargetTenant.social_configs &&
            typeof effectiveTargetTenant.social_configs === 'object'
              ? effectiveTargetTenant.social_configs
              : {};

          let clanOriginAddressId = null;
          if (isClanSetup) {
            const rawClanOrigin = String(
              profile.clan_origin_place || profile.birth_place || ''
            ).trim();
            if (rawClanOrigin) {
              try {
                const clanOriginAddr = await upsertAddress(tx, effectiveTargetTenantId, actorId, {
                  country_code: 'VN',
                  full_address: rawClanOrigin,
                });
                if (clanOriginAddr?.id) {
                  clanOriginAddressId = clanOriginAddr.id;
                }
              } catch (_) {
                /* optional shared address */
              }
            }
          }

          updatedTenantData = await tx.tenants.update({
            where: { id: effectiveTargetTenantId },
            data: {
              status: 'HOAT_DONG',
              social_configs: buildSandboxInitialConfigs(currentSc, new Date()),
              ...(clanOriginAddressId ? { origin_address_id: clanOriginAddressId } : {}),
              changed_by: actorId,
            },
          });

          if (isClanSetup && (profile.clan_origin_place || profile.earliest_ancestor_name)) {
            try {
              await tx.clan_profiles.upsert({
                where: { tenant_id: effectiveTargetTenantId },
                update: {
                  ...(profile.clan_origin_place
                    ? { origin_summary: String(profile.clan_origin_place).trim() }
                    : {}),
                  ...(profile.earliest_ancestor_name
                    ? { progenitor_summary: String(profile.earliest_ancestor_name).trim() }
                    : {}),
                  changed_by: actorId,
                },
                create: {
                  tenant_id: effectiveTargetTenantId,
                  origin_summary: profile.clan_origin_place
                    ? String(profile.clan_origin_place).trim()
                    : null,
                  progenitor_summary: profile.earliest_ancestor_name
                    ? String(profile.earliest_ancestor_name).trim()
                    : null,
                  changed_by: actorId,
                },
              });
            } catch (_) {
              /* optional seed */
            }
          }
        }

        if (
          newStatus === 'TU_CHOI' &&
          isClanSetup &&
          effectiveTargetTenantId &&
          effectiveTargetTenant &&
          effectiveTargetTenant.status === 'CHO_DUYET'
        ) {
          updatedTenantData = await tx.tenants.update({
            where: { id: effectiveTargetTenantId },
            data: {
              status: 'TU_CHOI',
              changed_by: actorId,
            },
          });
        }

        let affectedCaseId = null;
        let caseStatusAfter = null;

        if (openCase) {
          affectedCaseId = openCase.id;

          if (newStatus === 'DA_DUYET') {
            caseStatusAfter = 'APPROVED';
            await onboardingService.updateCaseStatus({
              caseId: openCase.id,
              status: 'APPROVED',
              changedBy: actorId,
              reviewedBy: actorId,
              reviewNote: adminNote,
              client: tx,
            });

            if (resolvedMemberId) {
              await tx.onboarding_cases.update({
                where: { id: openCase.id },
                data: {
                  primary_member_id: resolvedMemberId,
                  changed_by: actorId,
                },
              });
            }
          } else {
            caseStatusAfter = 'REJECTED';
            await onboardingService.updateCaseStatus({
              caseId: openCase.id,
              status: 'REJECTED',
              changedBy: actorId,
              reviewedBy: actorId,
              rejectionReason: adminNote,
              client: tx,
            });

            await tx.onboarding_cases.update({
              where: { id: openCase.id },
              data: {
                metadata: {
                  ...caseMeta,
                  is_final_rejection: finalRejection,
                  rejected_at: new Date().toISOString(),
                  rejected_by: actorId,
                },
              },
            });
          }
        }

        await businessLogger.createLog(
          {
            correlation_id: C,
            attempt_no: currentAttemptNo,
            process_type: 'USER_APPROVAL',
            actor_type: 'USER',
            actor_id: actorId,
            // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
            tenant_id: targetUser.tenant_id,
            process_status: 'SUCCESS',
            context: {
              target_id: userId,
              target_name: snapshotName,
              attempt_no: currentAttemptNo,
            },
            payload: {
              action:
                newStatus === 'DA_DUYET'
                  ? 'APPROVE'
                  : finalRejection
                    ? 'FINAL_REJECT'
                    : 'REJECT',
              admin_note: adminNote,
              approver_note: adminNote,
              status_before: oldUserStatus,
              status_after: newStatus,
              attempt_no: currentAttemptNo,
              is_final: newStatus === 'TU_CHOI' ? finalRejection : false,
              approved_role: isClanSetup ? 'CLAN_ADMIN' : 'USER',
              resolved_member_id: resolvedMemberId,
              created_new_member: createdNewMember,
              granted_unanchored_access: grantedUnanchoredAccess,
              case_id: affectedCaseId,
              case_status_after: caseStatusAfter,
            },
          },
          tx
        );

        await auditService.logAction(
          'CAP_NHAT',
          'users',
          userId,
          { status: oldUserStatus, role: targetUser.role },
          { status: newStatus, role: nextUserRole },
          actorId,
          finalReason,
          // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
          targetUser.tenant_id,
          C,
          tx
        );

        if (updatedTenantData) {
          await auditService.logAction(
            'CAP_NHAT',
            'tenants',
            // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
            targetUser.tenant_id,
            { status: targetUser.tenants?.status || null },
            { status: updatedTenantData.status },
            actorId,
            finalReason,
            // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
            targetUser.tenant_id,
            C,
            tx
          );
        }

        return {
          ...targetUser,
          status: newStatus,
          role: nextUserRole,
          linkedMemberId: resolvedMemberId,
          grantedUnanchoredAccess,
        };
      },
      { maxWait: 5000, timeout: 15000 }
    );

    authLogService
      .logAttempt({
        identifier: securityLogIdentifier,
        ip_address: 'system_internal',
        user_agent: 'server_orchestrator',
        status: 'THANH_CONG',
        failure_reason: `REVIEW_STATUS_CHANGED_TO_${newStatus}`,
      })
      .catch((err) => console.error('⚠️ [AuthLog Error]:', err.message));

    try {
      const eventType =
        newStatus === 'DA_DUYET' ? 'USER_APPROVED' : 'USER_REJECTED';
      let title = '';
      let content = '';
      let schemaPayload = {};

      if (eventType === 'USER_APPROVED') {
        title = `Hồ sơ gia nhập dòng họ đã được chấp thuận (Lượt #${currentAttemptNo})`;
        content = `Chúc mừng bạn đã trở thành thành viên chính thức của dòng họ. Lời nhắn: ${adminNote}`;
        schemaPayload = {
          approved_role: resultUser.role || 'USER',
          approver_note: adminNote,
          attempt_no: currentAttemptNo,
          // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
          tenant_id: resultUser.tenant_id,
          member_id: resultUser.linkedMemberId || null,
        };
      } else {
        title = `Hồ sơ gia nhập dòng họ bị từ chối (Lượt #${currentAttemptNo})`;
        content = `Hồ sơ đăng ký của bạn không được thông qua. Lý do từ ban quản trị: ${adminNote}`;
        schemaPayload = {
          reason: adminNote,
          approver_note: adminNote,
          attempt_no: currentAttemptNo,
          // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
          tenant_id: resultUser.tenant_id,
        };
      }

      await notificationOrchestrator.emit(eventType, {
        userId: resultUser.id,
        correlationId: C,
        title,
        content,
        level: 'INFO',
        reliability: 'LOW',
        executeImmediately: false,
        metadata: {
          ...schemaPayload,
          target_id: resultUser.id,
          target_name: resultUser.name || 'Thành viên',
          attempt_no: currentAttemptNo,
          changed_by: actorId,
          source: 'auth.service.processUserApproval',
        },
      });
    } catch (commError) {
      console.error('⚠️ [Communication Ledger Exception]:', commError.message);
    }

    return resultUser;
  },

  reopenRejectedUser: async (payload) => {
    const {
      userId,
      adminNote,
      actorId,
      role,
      actorTenantId,
      actorStatus,
      correlation_id,
      correlationId: correlationIdCamel,
    } = payload;

    if (!userId) {
      const error = new Error('Thiếu userId.');
      error.status = 400;
      throw error;
    }
    if (!adminNote || adminNote.trim() === '') {
      const error = new Error('Ghi chú mở lại hồ sơ không được để trống.');
      error.status = 400;
      throw error;
    }

    const C =
      correlation_id ||
      correlationIdCamel ||
      prisma.correlation.create();

    const pastAttemptsCount = await basePrisma.business_process_logs.count({
      where: {
        process_type: 'USER_APPROVAL',
        metadata: { path: ['context', 'target_id'], equals: userId },
      },
    });
    const currentAttemptNo = pastAttemptsCount + 1;

    const result = await basePrisma.$transaction(
      async (tx) => {
        const targetUser = await tx.users.findUnique({
          where: { id: userId },
          select: {
            id: true,
            tenant_id: true,
            status: true,
            phone: true,
            email: true,
            name: true,
            role: true,
          },
        });

        if (!targetUser) {
          throw new Error('Không tìm thấy tài khoản.');
        }

        if (targetUser.status !== 'TU_CHOI') {
          throw new Error('DENIED');
        }

        if (actorId === userId) {
          throw new Error('DENIED');
        }
        if (role === 'CLAN_ADMIN' && actorStatus !== 'DA_DUYET') {
          throw new Error('DENIED');
        }
        if (targetUser.role === 'CLAN_ADMIN' && role !== 'SYSTEM_ADMIN') {
          throw new Error('DENIED');
        }
        // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
        if (role !== 'SYSTEM_ADMIN' && targetUser.tenant_id !== actorTenantId) {
          throw new Error('DENIED');
        }

        const oldUserStatus = targetUser.status;
        const finalReason = adminNote.trim();

        let caseType =
          targetUser.role === 'CLAN_ADMIN' ? 'CLAN_SETUP' : 'MEMBER_JOIN';

        const lastRejectedCase = await tx.onboarding_cases.findFirst({
          where: {
            user_id: userId,
            status: 'REJECTED',
            deleted_at: null,
            process_kind: 'REGISTER',
          },
          orderBy: { created_at: 'desc' },
          select: {
            id: true,
            case_type: true,
            metadata: true,
          },
        });

        if (lastRejectedCase?.case_type) {
          caseType = lastRejectedCase.case_type;
        }

        const lastRejectedMeta =
          lastRejectedCase?.metadata &&
          typeof lastRejectedCase.metadata === 'object'
            ? lastRejectedCase.metadata
            : {};

        if (lastRejectedMeta.is_final_rejection === true) {
          const error = new Error(
            'Hồ sơ đã bị từ chối lần cuối. Không thể mở lại.'
          );
          error.status = 403;
          error.code = 'FINAL_REJECTION';
          throw error;
        }

        await tx.users.update({
          where: { id: userId },
          data: {
            status: 'CHO_DUYET',
            changed_by: actorId,
          },
        });

        // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
        if (targetUser.role === 'CLAN_ADMIN' && targetUser.tenant_id) {
          const tenantRow = await tx.tenants.findUnique({
            // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
            where: { id: targetUser.tenant_id },
            select: { id: true, status: true },
          });

          if (tenantRow && tenantRow.status === 'TU_CHOI') {
            await tx.tenants.update({
              where: { id: tenantRow.id },
              data: {
                status: 'CHO_DUYET',
                changed_by: actorId,
              },
            });

            try {
              await auditService.logAction(
                'CAP_NHAT',
                'tenants',
                tenantRow.id,
                { status: 'TU_CHOI' },
                { status: 'CHO_DUYET' },
                actorId,
                finalReason,
                // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
                targetUser.tenant_id,
                C,
                tx
              );
            } catch (auditErr) {
              console.error('[reopen][tenant audit]', auditErr.message || auditErr);
            }
          }
        }

        const preservedProfile = lastRejectedMeta.registration_profile || null;
        const reopenedMeta = {
          ...lastRejectedMeta,
          source: 'REOPEN_REJECTED',
          previous_case_id: lastRejectedCase?.id || null,
          reopen_note: finalReason,
          is_final_rejection: false,
          ...(preservedProfile ? { registration_profile: preservedProfile } : {}),
        };

        const newCase = await tx.onboarding_cases.create({
          data: {
            correlation_id: C,
            case_type: caseType,
            process_kind: 'REGISTER',
            status: 'NEEDS_REVISION',
            user_id: userId,
            // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
            tenant_id: targetUser.tenant_id,
            submitted_at: new Date(),
            reviewed_by: actorId,
            reviewed_at: new Date(),
            review_note: finalReason,
            changed_by: actorId,
            metadata: reopenedMeta,
          },
        });

        const snapshotName = preservedProfile?.full_name || targetUser.name || 'Thành viên';

        await businessLogger.createLog(
          {
            correlation_id: C,
            attempt_no: currentAttemptNo,
            process_type: 'USER_APPROVAL',
            actor_type: 'USER',
            actor_id: actorId,
            // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
            tenant_id: targetUser.tenant_id,
            process_status: 'SUCCESS',
            context: {
              target_id: userId,
              target_name: snapshotName,
              attempt_no: currentAttemptNo,
            },
            payload: {
              action: 'REOPEN_REJECTED',
              admin_note: finalReason,
              status_before: oldUserStatus,
              status_after: 'CHO_DUYET',
              new_case_id: newCase.id,
              attempt_no: currentAttemptNo,
            },
          },
          tx
        );

        await auditService.logAction(
          'CAP_NHAT',
          'users',
          userId,
          { status: oldUserStatus },
          { status: 'CHO_DUYET' },
          actorId,
          finalReason,
          // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
          targetUser.tenant_id,
          C,
          tx
        );

        return {
          ...targetUser,
          status: 'CHO_DUYET',
          newCaseId: newCase.id,
          correlationId: C,
        };
      },
      { maxWait: 5000, timeout: 15000 }
    );

    try {
      await notificationOrchestrator.emit(
        'ONBOARDING_REVISION_REQUESTED',
        {
          userId: result.id,
          correlationId: C,
          metadata: {
            // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
            tenantId: result.tenant_id,
            status: 'CHO_DUYET',
            caseId: result.newCaseId,
            action: 'REOPEN_REJECTED',
            adminNote: adminNote.trim(),
          },
          executeImmediately: false,
        },
        null
      );
    } catch (emitError) {
      console.error('[EGAL][SilentEmit][USER_REOPENED]', emitError.message || emitError);
    }

    return result;
  },

  markFinalRejection: async (payload) => {
    const {
      userId,
      adminNote,
      actorId,
      role,
      actorTenantId,
      actorStatus,
      correlation_id,
      correlationId: correlationIdCamel,
    } = payload;

    if (!userId) {
      const error = new Error('Thiếu userId.');
      error.status = 400;
      throw error;
    }
    if (!adminNote || adminNote.trim() === '') {
      const error = new Error('Ghi chú từ chối lần cuối không được để trống.');
      error.status = 400;
      throw error;
    }

    const C =
      correlation_id ||
      correlationIdCamel ||
      prisma.correlation.create();

    const pastAttemptsCount = await basePrisma.business_process_logs.count({
      where: {
        process_type: 'USER_APPROVAL',
        metadata: { path: ['context', 'target_id'], equals: userId },
      },
    });
    const currentAttemptNo = pastAttemptsCount + 1;

    const result = await basePrisma.$transaction(
      async (tx) => {
        const targetUser = await tx.users.findUnique({
          where: { id: userId },
          select: {
            id: true,
            tenant_id: true,
            status: true,
            phone: true,
            email: true,
            name: true,
            role: true,
          },
        });

        if (!targetUser) {
          throw new Error('Không tìm thấy tài khoản.');
        }

        if (targetUser.status !== 'TU_CHOI') {
          throw new Error('DENIED');
        }

        if (actorId === userId) {
          throw new Error('DENIED');
        }
        if (role === 'CLAN_ADMIN' && actorStatus !== 'DA_DUYET') {
          throw new Error('DENIED');
        }
        if (targetUser.role === 'CLAN_ADMIN' && role !== 'SYSTEM_ADMIN') {
          throw new Error('DENIED');
        }
        // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
        if (role !== 'SYSTEM_ADMIN' && targetUser.tenant_id !== actorTenantId) {
          throw new Error('DENIED');
        }

        const finalReason = adminNote.trim();

        const rejectedCase = await tx.onboarding_cases.findFirst({
          where: {
            user_id: userId,
            status: 'REJECTED',
            deleted_at: null,
            process_kind: 'REGISTER',
          },
          orderBy: { created_at: 'desc' },
        });

        if (!rejectedCase) {
          const error = new Error(
            'Không tìm thấy hồ sơ từ chối để gắn cờ từ chối lần cuối.'
          );
          error.status = 400;
          throw error;
        }

        const prevMeta =
          rejectedCase.metadata && typeof rejectedCase.metadata === 'object'
            ? rejectedCase.metadata
            : {};

        if (prevMeta.is_final_rejection === true) {
          const error = new Error(
            'Hồ sơ đã được từ chối lần cuối. Không thể thao tác lại.'
          );
          error.status = 400;
          error.code = 'FINAL_REJECTION';
          throw error;
        }

        await tx.onboarding_cases.update({
          where: { id: rejectedCase.id },
          data: {
            metadata: {
              ...prevMeta,
              is_final_rejection: true,
              final_rejected_at: new Date().toISOString(),
              final_rejected_by: actorId,
              final_note: finalReason,
            },
            review_note: finalReason,
            changed_by: actorId,
          },
        });

        // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
        if (targetUser.role === 'CLAN_ADMIN' && targetUser.tenant_id) {
          const tenantRow = await tx.tenants.findUnique({
            // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
            where: { id: targetUser.tenant_id },
            select: { id: true, status: true },
          });
          if (tenantRow && tenantRow.status === 'CHO_DUYET') {
            await tx.tenants.update({
              where: { id: tenantRow.id },
              data: { status: 'TU_CHOI', changed_by: actorId },
            });
          }
        }

        const snapshotName =
          prevMeta.registration_profile?.full_name || targetUser.name || 'Thành viên';

        await businessLogger.createLog(
          {
            correlation_id: C,
            attempt_no: currentAttemptNo,
            process_type: 'USER_APPROVAL',
            actor_type: 'USER',
            actor_id: actorId,
            // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
            tenant_id: targetUser.tenant_id,
            process_status: 'SUCCESS',
            context: {
              target_id: userId,
              target_name: snapshotName,
              attempt_no: currentAttemptNo,
            },
            payload: {
              action: 'FINAL_REJECT',
              is_final: true,
              admin_note: finalReason,
              status_before: 'TU_CHOI',
              status_after: 'TU_CHOI',
              case_id: rejectedCase.id,
              attempt_no: currentAttemptNo,
            },
          },
          tx
        );

        await auditService.logAction(
          'CAP_NHAT',
          'onboarding_cases',
          rejectedCase.id,
          { is_final_rejection: false },
          { is_final_rejection: true, final_note: finalReason },
          actorId,
          finalReason,
          // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
          targetUser.tenant_id,
          C,
          tx
        );

        return {
          id: targetUser.id,
          status: 'TU_CHOI',
          isFinalRejection: true,
          caseId: rejectedCase.id,
          correlationId: C,
        };
      },
      { maxWait: 5000, timeout: 15000 }
    );

    return result;
  },

  returnForRevision: async (payload) => {
    const {
      userId,
      caseId: explicitCaseId,
      adminNote,
      sectionNotes,
      actorId,
      role,
      actorTenantId,
      actorStatus,
      correlation_id,
      correlationId: correlationIdCamel,
    } = payload;

    if (!userId) {
      const error = new Error('Thiếu userId.');
      error.status = 400;
      throw error;
    }

    const cleanSectionNotes = {};
    if (sectionNotes && typeof sectionNotes === 'object') {
      for (const [k, v] of Object.entries(sectionNotes)) {
        const t = String(v || '').trim();
        if (t) cleanSectionNotes[k] = t;
      }
    }
    const sectionSummaryLines = Object.entries(cleanSectionNotes).map(
      ([k, v]) => `[${k}]: ${v}`
    );
    const mergedAdminNote = [
      String(adminNote || '').trim(),
      ...sectionSummaryLines,
    ]
      .filter(Boolean)
      .join(' | ');

    if (!mergedAdminNote) {
      const error = new Error('Ghi chú yêu cầu bổ sung không được để trống.');
      error.status = 400;
      throw error;
    }

    const sourceUser = await basePrisma.users.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });
    if (!sourceUser) {
      throw new Error('Không tìm thấy tài khoản.');
    }

    if (sourceUser.status === 'DA_DUYET') {
      const targetMultiHomeCase = await basePrisma.onboarding_cases.findFirst({
        where: {
          ...(explicitCaseId ? { id: explicitCaseId } : {}),
          user_id: userId,
          deleted_at: null,
          process_kind: 'REGISTER',
          ...(role !== 'SYSTEM_ADMIN' && actorTenantId && !explicitCaseId
            ? { tenant_id: actorTenantId }
            : {}),
          status: {
            in: [
              'SUBMITTED',
              'UNDER_REVIEW',
              'NEEDS_REVISION',
              'DRAFT',
              'PROFILE_COMPLETED',
              'FAMILY_TREE_DRAFT',
            ],
          },
        },
        orderBy: { created_at: 'desc' },
        select: { id: true },
      });

      if (targetMultiHomeCase) {
        const membershipService = require('../membership/membership.service');
        return membershipService.returnMultiHomeForRevision({
          caseId: targetMultiHomeCase.id,
          adminNote,
          actorId,
          actorRole: role,
          actorTenantId,
          actorStatus,
          correlationId: correlation_id || correlationIdCamel || null,
        });
      }
    }

    const C =
      correlation_id ||
      correlationIdCamel ||
      prisma.correlation.create();

    const pastAttemptsCount = await basePrisma.business_process_logs.count({
      where: {
        process_type: 'USER_APPROVAL',
        metadata: { path: ['context', 'target_id'], equals: userId },
      },
    });
    const currentAttemptNo = pastAttemptsCount + 1;

    const result = await basePrisma.$transaction(
      async (tx) => {
        const targetUser = await tx.users.findUnique({
          where: { id: userId },
          select: {
            id: true,
            tenant_id: true,
            status: true,
            phone: true,
            email: true,
            name: true,
            role: true,
          },
        });

        if (!targetUser) {
          throw new Error('Không tìm thấy tài khoản.');
        }

        if (targetUser.status !== 'CHO_DUYET') {
          throw new Error('DENIED');
        }

        if (actorId === userId) {
          throw new Error('DENIED');
        }
        if (role === 'CLAN_ADMIN' && actorStatus !== 'DA_DUYET') {
          throw new Error('DENIED');
        }
        if (targetUser.role === 'CLAN_ADMIN' && role !== 'SYSTEM_ADMIN') {
          throw new Error('DENIED');
        }
        // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
        if (role !== 'SYSTEM_ADMIN' && targetUser.tenant_id !== actorTenantId) {
          throw new Error('DENIED');
        }

        const finalReason = adminNote.trim();

        const openCase = await tx.onboarding_cases.findFirst({
          where: {
            ...(explicitCaseId ? { id: explicitCaseId } : {}),
            user_id: userId,
            deleted_at: null,
            process_kind: 'REGISTER',
            status: {
              in: [
                'SUBMITTED',
                'UNDER_REVIEW',
                'NEEDS_REVISION',
                'DRAFT',
                'PROFILE_COMPLETED',
                'FAMILY_TREE_DRAFT',
              ],
            },
          },
          orderBy: { created_at: 'desc' },
        });

        if (!openCase) {
          const error = new Error(
            'Không tìm thấy hồ sơ onboarding đang mở để yêu cầu bổ sung.'
          );
          error.status = 400;
          throw error;
        }

        // [PHASE-2 W2.1 / CODE-GAP-08] Fail-Closed: bắt buộc có bút phê theo mục hoặc ghi chú chung
        if (Object.keys(cleanSectionNotes).length === 0 && !finalReason) {
          const err = new Error('Vui lòng nhập bút phê theo từng mục hoặc ghi chú chung trước khi trả lại hồ sơ.');
          err.status = 400;
          throw err;
        }
        if (Object.keys(cleanSectionNotes).length > 0 || finalReason) {
          const prevMeta =
            openCase.metadata && typeof openCase.metadata === 'object'
              ? openCase.metadata
              : {};
          await tx.onboarding_cases.update({
            where: { id: openCase.id },
            data: {
              metadata: {
                ...prevMeta,
                revision_section_notes: cleanSectionNotes,
                // NOP-AMEND-003 v3.1.6: SLA 72h & reset giải trình cho vòng mới độc lập
                guest_section_replies: {},
                guest_overall_reply: null,
                revision_deadline_at: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
                revision_history: (() => {
                  const nowIso = new Date().toISOString();
                  const prevHist = Array.isArray(prevMeta?.revision_history)
                    ? prevMeta.revision_history
                    : [];
                  const nextRound = prevHist.length + 1;
                  return [
                    ...prevHist,
                    {
                      round: nextRound,
                      created_at: nowIso,
                      admin_reviewed_at: nowIso,
                      admin_overall_note: String(adminNote || '').trim() || null,
                      admin_section_notes: cleanSectionNotes || {},
                      guest_submitted_at: null,
                      guest_overall_reply: null,
                      guest_section_replies: {},
                    },
                  ];
                })(),
                revision_overall_note: String(adminNote || '').trim() || null,
              },
            },
          });
        }

        await onboardingService.updateCaseStatus({
          caseId: openCase.id,
          status: 'NEEDS_REVISION',
          changedBy: actorId,
          reviewedBy: actorId,
          reviewNote: finalReason,
          client: tx,
        });

        await tx.users.update({
          where: { id: userId },
          data: { changed_by: actorId },
        });

        const snapshotName =
          openCase.metadata?.registration_profile?.full_name ||
          targetUser.name ||
          'Thành viên';

        await businessLogger.createLog(
          {
            correlation_id: C,
            attempt_no: currentAttemptNo,
            process_type: 'USER_APPROVAL',
            actor_type: 'USER',
            actor_id: actorId,
            // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
            tenant_id: targetUser.tenant_id,
            process_status: 'SUCCESS',
            context: {
              target_id: userId,
              target_name: snapshotName,
              attempt_no: currentAttemptNo,
            },
            payload: {
              action: 'RETURN_FOR_REVISION',
              admin_note: finalReason,
              status_before: 'CHO_DUYET',
              status_after: 'CHO_DUYET',
              case_id: openCase.id,
              case_status_after: 'NEEDS_REVISION',
              attempt_no: currentAttemptNo,
            },
          },
          tx
        );

        await auditService.logAction(
          'CAP_NHAT',
          'users',
          userId,
          { status: 'CHO_DUYET', note: 'RETURN_FOR_REVISION' },
          { status: 'CHO_DUYET', review_note: finalReason },
          actorId,
          finalReason,
          // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
          targetUser.tenant_id,
          C,
          tx
        );

        return {
          id: targetUser.id,
          status: 'CHO_DUYET',
          caseId: openCase.id,
          caseStatus: 'NEEDS_REVISION',
          correlationId: C,
        };
      },
      { maxWait: 5000, timeout: 15000 }
    );

    try {
      await notificationOrchestrator.emit(
        'ONBOARDING_REVISION_REQUESTED',
        {
          userId: result.id,
          correlationId: C,
          metadata: {
            // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
            tenantId: result.tenant_id,
            caseId: result.caseId,
            action: 'RETURN_FOR_REVISION',
            adminNote: adminNote.trim(),
          },
          executeImmediately: false,
        },
        null
      );
    } catch (emitError) {
      console.error(
        '[EGAL][SilentEmit][ONBOARDING_REVISION_REQUESTED]',
        emitError.message || emitError
      );
    }

    return result;
  },

  submitRegistrationRevision: async (payload, extraData = {}) => {
    const {
      phone,
      email,
      password,
      description,
      clanName,
    } = payload;

    const { ip_address, user_agent, correlationId: incomingCorrelationId } = extraData;

    if (!password) {
      const error = new Error('Thiếu mật khẩu để xác thực chỉnh sửa hồ sơ.');
      error.status = 400;
      error.code = 'REVISION_PASSWORD_REQUIRED';
      throw error;
    }

    const logIdentifier = phone ? cleanInput(phone, 'phone') : null;
    const cleanEmail = email ? cleanInput(email, 'email') : null;

    if (!logIdentifier && !cleanEmail) {
      const error = new Error('Thiếu số điện thoại hoặc email.');
      error.status = 400;
      throw error;
    }

    const user = await basePrisma.users.findFirst({
      where: {
        deleted_at: null,
        OR: [
          ...(logIdentifier ? [{ phone: logIdentifier }] : []),
          ...(cleanEmail ? [{ email: cleanEmail }] : []),
        ],
      },
    });

    if (!user) {
      const error = new Error('Thông tin tài khoản hoặc mật khẩu không chính xác.');
      error.status = 401;
      error.code = 'INVALID_CREDENTIALS';
      throw error;
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      const error = new Error('Thông tin tài khoản hoặc mật khẩu không chính xác.');
      error.status = 401;
      error.code = 'INVALID_CREDENTIALS';
      throw error;
    }

    if (user.status !== 'CHO_DUYET') {
      const error = new Error('DENIED');
      error.status = 403;
      error.code = 'ACCOUNT_NOT_EDITABLE';
      throw error;
    }

    if (logIdentifier && user.phone && logIdentifier !== user.phone) {
      const error = new Error('Không được thay đổi số điện thoại khi bổ sung hồ sơ.');
      error.status = 400;
      error.code = 'PHONE_LOCKED';
      throw error;
    }
    if (cleanEmail && user.email && cleanEmail !== user.email) {
      const error = new Error('Không được thay đổi email khi bổ sung hồ sơ.');
      error.status = 400;
      error.code = 'EMAIL_LOCKED';
      throw error;
    }

    const C = incomingCorrelationId || prisma.correlation.create();
    const cleanProfile = normalizeIncomingRegistrationProfile(
      payload,
      logIdentifier || user.phone
    );
    const displayName = cleanProfile?.full_name || user.name || logIdentifier || 'user';

    const updated = await basePrisma.$transaction(async (tx) => {
      const u = await tx.users.update({
        where: { id: user.id },
        data: { changed_by: user.id },
        select: {
          id: true,
          status: true,
          // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
          tenant_id: true,
          role: true,
          phone: true,
          email: true,
        },
      });

      if (
        user.role === 'CLAN_ADMIN' &&
        // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
        user.tenant_id &&
        (description !== undefined || clanName !== undefined)
      ) {
        const tenantRow = await tx.tenants.findFirst({
          // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
          where: { id: user.tenant_id, deleted_at: null },
          select: { id: true, status: true, name: true, description: true },
        });

        const onboardingTenant =
          tenantRow &&
          ['CHO_DUYET', 'TU_CHOI', 'TAM_NGUNG'].includes(tenantRow.status);

        if (onboardingTenant) {
          const tenantData = {
            changed_by: user.id,
            ...(description !== undefined
              ? { description: String(description || '').trim() || null }
              : {}),
            ...(clanName !== undefined && String(clanName || '').trim() !== ''
              ? { name: String(clanName).trim() }
              : {}),
          };

          if (Object.keys(tenantData).length > 1) {
            await tx.tenants.update({
              where: { id: tenantRow.id },
              data: tenantData,
            });

            try {
              await auditService.logAction(
                'CAP_NHAT',
                'tenants',
                tenantRow.id,
                {
                  name: tenantRow.name,
                  description: tenantRow.description,
                },
                {
                  ...(tenantData.name !== undefined ? { name: tenantData.name } : {}),
                  ...(tenantData.description !== undefined
                    ? { description: tenantData.description }
                    : {}),
                },
                user.id,
                'REVISION_SUBMIT_TENANT',
                // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
                user.tenant_id,
                C,
                tx
              );
            } catch (auditTenantErr) {
              console.error(
                '[REVISION][AUDIT][TENANT]',
                auditTenantErr.message || auditTenantErr
              );
            }
          }
        }
      }

      let caseId = null;
      const openCase = await tx.onboarding_cases.findFirst({
        where: {
          user_id: user.id,
          deleted_at: null,
          process_kind: 'REGISTER',
          status: {
            in: [
              'SUBMITTED',
              'UNDER_REVIEW',
              'NEEDS_REVISION',
              'DRAFT',
              'PROFILE_COMPLETED',
              'FAMILY_TREE_DRAFT',
            ],
          },
        },
        orderBy: { created_at: 'desc' },
      });

      if (openCase) {
        caseId = openCase.id;
        const currentMeta =
          openCase.metadata && typeof openCase.metadata === 'object'
            ? openCase.metadata
            : {};

        // [UNIFIED-E2E-V2.1 Lát 1] Cập nhật rap_seed đồng bộ khi bổ sung hồ sơ
        const updatedRapSeed = buildRapSeedPayload({
          isClanSetup: openCase.case_type === 'CLAN_SETUP',
          rawPayload: payload,
          validatedProfile: cleanProfile,
          existingRapSeed: currentMeta.rap_seed || null,
        });

        const nowIso = new Date().toISOString();
        const incomingReplies =
          payload.guest_section_replies && typeof payload.guest_section_replies === 'object'
            ? payload.guest_section_replies
            : {};
        const cleanGuestReplies = {};
        for (const [k, v] of Object.entries(incomingReplies)) {
          const text = String(v || '').trim();
          if (text) cleanGuestReplies[k] = text;
        }
        const cleanGuestOverall = String(payload.guest_overall_reply || '').trim() || null;

        // [PHASE-2 / CODE-GAP-08] Fail-Closed: khi nộp lại hồ sơ NEEDS_REVISION có bút phê theo mục,
        // bắt buộc EU phải có giải trình không rỗng cho từng mục bị bút phê.
        const activeSectionNotes =
          currentMeta.revision_section_notes && typeof currentMeta.revision_section_notes === 'object'
            ? currentMeta.revision_section_notes
            : {};
        const flaggedSections = Object.entries(activeSectionNotes)
          .filter(([, noteVal]) => String(noteVal || '').trim().length > 0)
          .map(([secKey]) => secKey);
        if (openCase.status === 'NEEDS_REVISION' && flaggedSections.length > 0) {
          const missingSections = flaggedSections.filter((secKey) => {
            if (cleanGuestReplies[secKey]) return false;
            // Chấp nhận key mở rộng dạng "<SEC>__<LABEL>" khớp prefix mục
            const hasPrefixedReply = Object.keys(cleanGuestReplies).some(
              (rk) => rk === secKey || rk.startsWith(`${secKey}__`) || rk.endsWith(`__${secKey}`)
            );
            return !hasPrefixedReply;
          });
          if (missingSections.length > 0) {
            const revErr = new Error(
              `Thiếu giải trình phản hồi theo từng mục cho các bút phê của Ban Quản trị: ${missingSections.join(', ')}`
            );
            revErr.status = 422;
            revErr.statusCode = 422;
            revErr.code = 'GUEST_SECTION_REPLIES_REQUIRED';
            revErr.missing_sections = missingSections;
            throw revErr;
          }
        }

        const prevHist = Array.isArray(currentMeta.revision_history)
          ? [...currentMeta.revision_history]
          : [];
        if (prevHist.length > 0) {
          const lastIdx = prevHist.length - 1;
          prevHist[lastIdx] = {
            ...prevHist[lastIdx],
            guest_submitted_at: nowIso,
            guest_overall_reply: cleanGuestOverall,
            guest_section_replies: cleanGuestReplies,
          };
        }

        const updatedOpenCase = await tx.onboarding_cases.update({
          where: { id: caseId },
          data: {
            metadata: {
              ...currentMeta,
              registration_profile: cleanProfile,
              rap_seed: updatedRapSeed,
              guest_section_replies: cleanGuestReplies,
              guest_overall_reply: cleanGuestOverall,
              revision_history: prevHist,
              revised_at: nowIso,
            },
            changed_by: user.id,
          },
        });

        await onboardingConsentAndRulesService.recordRulesAgreementFromRegistration(
          tx,
          {
            caseRecord: updatedOpenCase,
            payload,
            clanName: clanName || '',
            actorId: user.id,
          }
        );

        if (openCase.status === 'NEEDS_REVISION') {
          await onboardingService.updateCaseStatus({
            caseId: openCase.id,
            status: 'SUBMITTED',
            changedBy: user.id,
            client: tx,
          });
        }
      }

      try {
        await businessLogger.createLog(
          {
            correlation_id: C,
            attempt_no: 1,
            process_type: 'USER_APPROVAL',
            actor_type: 'USER',
            actor_id: user.id,
            // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
            tenant_id: user.tenant_id,
            process_status: 'SUCCESS',
            context: {
              target_id: user.id,
              target_name: displayName,
              attempt_no: 1,
            },
            payload: {
              action: 'REVISION_SUBMIT',
              case_id: caseId,
              status_before: 'CHO_DUYET',
              status_after: 'CHO_DUYET',
              case_status_after: 'SUBMITTED',
              attempt_no: 1,
              approved_role: 'USER',
              admin_note: 'REVISION_SUBMIT',
              approver_note: 'REVISION_SUBMIT',
            },
          },
          tx
        );
      } catch (bplErr) {
        console.error('[REVISION][BPL]', bplErr.message || bplErr);
      }

      try {
        await auditService.logAction(
          'CAP_NHAT',
          'users',
          user.id,
          { status: 'CHO_DUYET' },
          { status: 'CHO_DUYET', revision: true },
          user.id,
          'REVISION_SUBMIT',
          // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
          user.tenant_id,
          C,
          tx
        );
      } catch (auditErr) {
        console.error('[REVISION][AUDIT]', auditErr.message || auditErr);
      }

      return { ...u, caseId, correlationId: C };
    });

    authLogService
      .logAttempt({
        identifier: logIdentifier || cleanEmail || user.id,
        ip_address: ip_address || 'unknown',
        user_agent: user_agent || 'unknown',
        status: 'THANH_CONG',
        failure_reason: 'REVISION_SUBMIT_SUCCESS',
        action_type: 'REGISTER',
      })
      .catch(() => {});

    return {
      userId: updated.id,
      // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
      tenantId: updated.tenant_id,
      status: updated.status,
      caseId: updated.caseId,
      correlationId: updated.correlationId,
    };
  },

  syncUserStatusWithLinks: async (userId, tx = basePrisma) => {
    const activeLink = await tx.user_member_links.findFirst({
      where: {
        user_id: userId,
        status: 'DA_DUYET',
        deleted_at: null,
      },
    });

    const targetStatus = activeLink ? 'DA_DUYET' : 'CHO_DUYET';

    await tx.users.updateMany({
      where: {
        id: userId,
        status: { notIn: ['BI_KHOA', 'BI_CAM', targetStatus] },
        deleted_at: null,
      },
      data: {
        status: targetStatus,
        updated_at: new Date(),
      },
    });

    return targetStatus;
  },

  switchContext: async (userId, targetTenantId, currentAuthHeader = null) => {
    if (!targetTenantId) {
      const error = new Error('Thiếu mã định danh dòng họ (targetTenantId).');
      error.status = 400;
      error.code = 'TENANT_REQUIRED';
      throw error;
    }

    const link = await basePrisma.user_member_links.findFirst({
      where: {
        user_id: userId,
        tenant_id: targetTenantId,
        deleted_at: null,
      },
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
            status: true,
            logo_url: true,
            slogan: true,
            social_configs: true,
          },
        },
        member: {
          select: {
            id: true,
            full_name: true,
            gender: true,
            generation: true,
            status: true,
            role: true,
            branch_id: true,
          },
        },
      },
    });

    if (!link) {
      const pendingCase = await basePrisma.onboarding_cases.findFirst({
        where: {
          user_id: userId,
          tenant_id: targetTenantId,
          deleted_at: null,
          process_kind: 'REGISTER',
        },
        include: {
          tenants: {
            select: {
              id: true,
              name: true,
              slug: true,
              status: true,
              logo_url: true,
              slogan: true,
              social_configs: true,
            },
          },
        },
        orderBy: { created_at: 'desc' },
      });

      if (!pendingCase) {
        const error = new Error(
          'Bạn không có quyền truy cập hoặc chưa liên kết với dòng họ này.'
        );
        error.status = 403;
        error.code = 'NO_TENANT_ACCESS';
        throw error;
      }

      const user = await basePrisma.users.findUnique({
        where: { id: userId, deleted_at: null },
        select: { id: true, email: true, phone: true, name: true, role: true, status: true },
      });
      if (!user) {
        const error = new Error('Tài khoản không tồn tại.');
        error.status = 404;
        error.code = 'USER_NOT_FOUND';
        throw error;
      }

      const secret = process.env.JWT_SECRET || securityConfig.JWT_SECRET;
      const expiresIn = resolveSwitchExpiresIn(currentAuthHeader);
      const pendingStatus = pendingCase.status === 'REJECTED' ? 'TU_CHOI' : 'CHO_DUYET';
      const pendingRole = pendingCase.case_type === 'CLAN_SETUP' ? 'CLAN_ADMIN' : 'VIEWER';
      const meta = pendingCase.metadata && typeof pendingCase.metadata === 'object' ? pendingCase.metadata : {};
      const resolvedLinkType =
        meta.link_type ||
        (pendingCase.case_type === 'CLAN_SETUP' ? 'PRIMARY_PATERNAL' : 'SPOUSE_FAMILY');

      const contextToken = jwt.sign(
        {
          userId: user.id,
          email: user.email,
          role: pendingRole,
          roleInTenant: pendingRole,
          tenantId: targetTenantId,
          activeTenantId: targetTenantId,
          activeMemberId: null,
          activeLinkStatus: pendingStatus,
          linkType: resolvedLinkType,
          status: user.status,
          tenantStatus: pendingCase.tenants?.status || null,
          isSandbox: false,
        },
        secret,
        { expiresIn }
      );

      return {
        token: contextToken,
        activeTenantId: targetTenantId,
        activeMemberId: null,
        activeLinkStatus: pendingStatus,
        linkType: resolvedLinkType,
        roleInTenant: pendingRole,
        isSandbox: false,
        clanName: pendingCase.tenants?.name || meta.clanName || null,
        activeContext: {
          activeTenantId: targetTenantId,
          activeMemberId: null,
          activeLinkStatus: pendingStatus,
          linkType: resolvedLinkType,
          roleInTenant: pendingRole,
          isSandbox: false,
          tenant: pendingCase.tenants || null,
          member: null,
        },
      };
    }

    if (link.status === 'TU_CHOI' || link.status === 'HUY_LIEN_KET') {
      const error = new Error(
        'Tư cách thành viên của bạn tại dòng họ này đã bị hủy bỏ hoặc từ chối.'
      );
      error.status = 403;
      error.code = 'LINK_INACTIVE';
      throw error;
    }

    const user = await basePrisma.users.findUnique({
      where: { id: userId, deleted_at: null },
      select: {
        id: true,
        email: true,
        phone: true,
        name: true,
        role: true,
        status: true,
      },
    });

    if (!user) {
      const error = new Error('Tài khoản không tồn tại.');
      error.status = 404;
      error.code = 'USER_NOT_FOUND';
      throw error;
    }

    const secret = process.env.JWT_SECRET || securityConfig.JWT_SECRET;
    if (!secret) {
      throw new Error('Cấu hình thiếu JWT_SECRET tại tệp môi trường .env.');
    }

    const expiresIn = resolveSwitchExpiresIn(currentAuthHeader);
    const sc =
      link.tenant?.social_configs && typeof link.tenant.social_configs === 'object'
        ? link.tenant.social_configs
        : {};
    const isSandbox = Boolean(sc.isSandbox);

    const contextToken = jwt.sign(
      {
        userId: user.id,
        email: user.email,
        role: link.role_in_tenant || user.role,
        roleInTenant: link.role_in_tenant || user.role,
        tenantId: link.tenant_id,
        activeTenantId: link.tenant_id,
        activeMemberId: link.member_id,
        activeLinkStatus: link.status,
        linkType: link.link_type,
        status: user.status,
        tenantStatus: link.tenant?.status || null,
        isSandbox,
      },
      secret,
      { expiresIn }
    );

    return {
      token: contextToken,
      activeTenantId: link.tenant_id,
      activeMemberId: link.member_id,
      activeLinkStatus: link.status,
      linkType: link.link_type,
      roleInTenant: link.role_in_tenant,
      isSandbox,
      clanName: link.tenant?.name || null,
      activeContext: {
        activeTenantId: link.tenant_id,
        activeMemberId: link.member_id,
        activeLinkStatus: link.status,
        linkType: link.link_type,
        roleInTenant: link.role_in_tenant,
        isSandbox,
        tenant: link.tenant ? { ...link.tenant, isSandbox } : null,
        member: link.member,
      },
    };
  },
};

module.exports = authService;
