/**
 * ============================================================================
 * PATH       : src/modules/membership/membership.service.js
 * DATETIME   : 2026-12-01T22:50:00+07:00
 * VERSION    : 1.8.0-UNIFIED-E2E-V2.1
 * DESCRIPTION:
 * - [PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.1 Lát 1]:
 *   + submitMultiHomeClaim, submitMultiHomeClanSetup & submitMultiHomeRevision:
 *     Đóng gói và lưu trữ SSOT `rap_seed` (`rap_version: "2.1"`, `sp_core`, `sp_extended`,
 *     `needs_unanchored_grant`) vào `onboarding_cases.metadata.rap_seed`.
 *   + approveMultiHomeCase: Chặn cứng HTTP 422 (`DEDUP_CONFIRMATION_REQUIRED`) nếu trùng >= 75 điểm
 *     mà thiếu `confirmDistinctPerson = true`; ghi `source_onboarding_case_id` vào `user_member_links.metadata`
 *     và cấp `UNANCHORED_GRANT` (Pre-checked Grant) trong cùng 1 DB Transaction ACID.
 * - [AMEND-RP-OP-2026-02 V1.5.0 Lát 3] Service xử lý trọn vẹn luồng Multi-Home C1 & C1-S.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-29 (Phase 1 patch, CODE-GAP-10): Chuyển thông báo duyệt/từ chối Multi-Home từ basePrisma.notifications.create sang silentEmit (Communication Orchestrator) sau commit (Tuân thủ QX Q1-Q4).
 * - 2026-12-29 (Phase 0 blocker patch, CODE-GAP-02 / G-02): approveMultiHomeCase khai báo tham số anchorResolutionStatus / approvedAnchorMemberId (sửa ReferenceError bị nuốt); DOWNGRADED_TO_ANC0 đồng bộ rap_seed / registration_profile về ANC-0 (anchor_level + anchor_type) để seed cũ không ghi đè spaf đã hạ cấp; lỗi handoff được ném lại để rollback transaction (Tuân thủ QX Q1-Q4).
 * - 2026-11-23 (1.7.0): UAT Bug 12 founder prefill & shared addresses.
 * - 2026-12-01 (1.8.0): Triển khai Lát 1 (RAP Seed SSOT, Deduplication >= 75 gate, Pre-checked Grant).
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

const crypto = require('crypto');
const { basePrisma } = require('../../lib/prisma.js');
const { formatNumericSlug } = require('../../shared/utils/slug.utils');
const { validateRegistrationProfile, UUID_REGEX } = require('../auth/registrationValidator');
const businessLogger = require('../../services/ledger.service');
const auditService = require('../../services/audit.service');
const notificationBuilder = require('../notifications/services/notification-builder');
const { creatorStamp } = require('../members/profileAccess.service.js');
const { onboardingStateMachineService } = require('../onboarding/onboardingStateMachine.service');
const { onboardingLockService } = require('../onboarding/onboardingLock.service');
const { membershipLinkService } = require('./membershipLink.service');
const { onboardingApprovalGuardService } = require('../onboarding/onboardingApprovalGuard.service');
const { silentEmit } = require('../notifications/services/silentNotificationEmit.service');
const { onboardingProactiveDefenseService } = require('../onboarding/onboardingProactiveDefense.service');
const {
  onboardingConsentAndRulesService,
} = require('../onboarding/onboardingConsentAndRules.service');
const {
  assertCanCreateNewClan,
  buildSandboxInitialConfigs,
} = require('../tenants/sandboxLifecycle.service');
const { upsertAddress } = require('../profile/profile.service.js');
const { assertNoUnconfirmedDuplicate } = require('../onboarding/deduplication.service');
const { buildRapSeedPayload } = require('../onboarding/rapSeed.helper');
const { setUnanchoredGrant } = require('../mfo/mfo.grant');

const VALID_LINK_TYPES = new Set([
  'PRIMARY_PATERNAL',
  'MATERNAL',
  'SPOUSE_FAMILY',
  'DESCENDANT_FAMILY',
  'GUARDIAN',
  'OTHER',
]);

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

const ADMIN_APPROVER_ROLES = new Set([
  'SYSTEM_ADMIN',
  'CLAN_ADMIN',
  'TRUONG_HO',
  'TRUONG_TOC',
  'TRUONG_NGANH',
  'TRUONG_CHI',
]);

function makeHttpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.statusCode = status;
  err.code = code;
  return err;
}

function isTechnicalUserCode(val) {
  const s = String(val || '').trim();
  return !s || /^\d{4,10}_[0-9a-f]{6,8}$/i.test(s);
}

function normalizeMultiHomeProfile(payload, user) {
  const rawProfile =
    payload?.registration_profile && typeof payload.registration_profile === 'object'
      ? payload.registration_profile
      : payload || {};

  const claimedMemberId =
    payload?.claimed_member_id || rawProfile.claimed_member_id || undefined;

  const candidateName = String(
    rawProfile.full_name ||
      payload?.full_name ||
      payload?.temp_full_name ||
      ''
  ).trim();
  const safeUserFallback = !isTechnicalUserCode(user?.name) ? user.name : '';

  return validateRegistrationProfile({
    ...rawProfile,
    full_name: candidateName || safeUserFallback || 'Thành viên mới',
    gender: rawProfile.gender || payload?.gender || 'NAM',
    birth_year:
      rawProfile.birth_year !== undefined && rawProfile.birth_year !== ''
        ? Number(rawProfile.birth_year)
        : undefined,
    birth_month:
      rawProfile.birth_month !== undefined && rawProfile.birth_month !== ''
        ? Number(rawProfile.birth_month)
        : undefined,
    birth_day:
      rawProfile.birth_day !== undefined && rawProfile.birth_day !== ''
        ? Number(rawProfile.birth_day)
        : undefined,
    death_year:
      rawProfile.death_year !== undefined && rawProfile.death_year !== ''
        ? Number(rawProfile.death_year)
        : undefined,
    generation:
      rawProfile.generation !== undefined && rawProfile.generation !== ''
        ? Number(rawProfile.generation)
        : undefined,
    claimed_member_id: claimedMemberId,
    phone: user?.phone || rawProfile.phone || undefined,
    email: user?.email || rawProfile.email || undefined,
    anchor_discovery_status:
      rawProfile.anchor_discovery_status || payload?.anchor_discovery_status || undefined,
    needs_unanchored_grant:
      rawProfile.needs_unanchored_grant !== undefined
        ? Boolean(rawProfile.needs_unanchored_grant)
        : payload?.needs_unanchored_grant !== undefined
          ? Boolean(payload.needs_unanchored_grant)
          : undefined,
    suggested_lot_title:
      rawProfile.suggested_lot_title || payload?.suggested_lot_title || undefined,
    source_citation:
      rawProfile.source_citation || payload?.source_citation || undefined,
    rap_scope: rawProfile.rap_scope || payload?.rap_scope || undefined,
    sp_core:
      rawProfile.sp_core && typeof rawProfile.sp_core === 'object'
        ? rawProfile.sp_core
        : payload?.sp_core && typeof payload.sp_core === 'object'
          ? payload.sp_core
          : undefined,
    sp_extended:
      rawProfile.sp_extended && typeof rawProfile.sp_extended === 'object'
        ? rawProfile.sp_extended
        : payload?.sp_extended && typeof payload.sp_extended === 'object'
          ? payload.sp_extended
          : undefined,
  });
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

const membershipService = {
  checkMultiHomeEligibility: async (userId, targetTenantId) => {
    const cleanTenantId = String(targetTenantId || '').trim();
    if (!cleanTenantId || !UUID_REGEX.test(cleanTenantId)) {
      throw makeHttpError(
        400,
        'INVALID_TENANT_ID',
        'Mã định danh dòng họ không hợp lệ.'
      );
    }

    const tenant = await basePrisma.tenants.findFirst({
      where: {
        id: cleanTenantId,
        deleted_at: null,
      },
      select: { id: true, name: true, slug: true, status: true },
    });

    if (!tenant) {
      throw makeHttpError(
        404,
        'TENANT_NOT_FOUND',
        'Không tìm thấy dòng họ được chọn.'
      );
    }

    const existingLink = await basePrisma.user_member_links.findFirst({
      where: {
        user_id: userId,
        tenant_id: cleanTenantId,
        deleted_at: null,
        status: { in: ['DA_DUYET', 'CHO_DUYET', 'DRAFT'] },
      },
      include: {
        member: {
          select: { id: true, full_name: true, generation: true },
        },
      },
    });

    if (existingLink) {
      const memberDisplay = existingLink.member?.full_name
        ? ` (hồ sơ: ${existingLink.member.full_name})`
        : '';
      return {
        eligible: false,
        reasonCode: 'ALREADY_LINKED_TO_TENANT',
        linkStatus: existingLink.status,
        memberId: existingLink.member_id,
        memberName: existingLink.member?.full_name || null,
        tenantId: tenant.id,
        clanName: tenant.name,
        message:
          existingLink.status === 'DA_DUYET'
            ? `Tài khoản của bác đã là thành viên của dòng họ ${tenant.name}${memberDisplay}. Mỗi tài khoản chỉ được gắn với một thành viên trong một dòng họ.`
            : `Tài khoản của bác đã có liên kết đang chờ xử lý tại dòng họ ${tenant.name}${memberDisplay}.`,
      };
    }

    const existingOpenCase = await basePrisma.onboarding_cases.findFirst({
      where: {
        user_id: userId,
        tenant_id: cleanTenantId,
        deleted_at: null,
        process_kind: 'REGISTER',
        status: {
          in: [
            'DRAFT',
            'PROFILE_COMPLETED',
            'FAMILY_TREE_DRAFT',
            'SUBMITTED',
            'UNDER_REVIEW',
            'NEEDS_REVISION',
          ],
        },
      },
      orderBy: { created_at: 'desc' },
      select: { id: true, status: true },
    });

    if (existingOpenCase) {
      return {
        eligible: false,
        reasonCode: 'DUPLICATE_PENDING_CASE',
        caseId: existingOpenCase.id,
        caseStatus: existingOpenCase.status,
        tenantId: tenant.id,
        clanName: tenant.name,
        message: `Bác đã nộp một hồ sơ xin gia nhập dòng họ ${tenant.name} và đang chờ Ban Quản trị xét duyệt. Không thể nộp thêm hồ sơ trùng lặp.`,
      };
    }

    if (['BI_KHOA', 'TU_CHOI', 'NGUNG_HAN'].includes(tenant.status)) {
      return {
        eligible: false,
        reasonCode: 'TENANT_INACTIVE',
        tenantId: tenant.id,
        clanName: tenant.name,
        message: `Dòng họ ${tenant.name} hiện đang tạm ngừng tiếp nhận thành viên mới.`,
      };
    }

    return {
      eligible: true,
      tenantId: tenant.id,
      clanName: tenant.name,
    };
  },

  submitMultiHomeClaim: async (userId, payload = {}, extra = {}) => {
    const targetTenantId = String(
      payload.tenantId || payload.tenant_id || ''
    ).trim();

    if (!targetTenantId || !UUID_REGEX.test(targetTenantId)) {
      throw makeHttpError(
        400,
        'INVALID_TENANT_ID',
        'Vui lòng chọn dòng họ hợp lệ để xin gia nhập.'
      );
    }

    const user = await basePrisma.users.findFirst({
      where: { id: userId, deleted_at: null },
      select: { id: true, name: true, phone: true, email: true, status: true, role: true },
    });

    if (!user) {
      throw makeHttpError(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản người dùng.');
    }
    if (['BI_KHOA', 'BI_CAM', 'TAM_NGUNG'].includes(user.status)) {
      throw makeHttpError(403, 'USER_BLOCKED', 'Tài khoản hiện không thể thực hiện thao tác này.');
    }

    const tenant = await basePrisma.tenants.findFirst({
      where: {
        id: targetTenantId,
        deleted_at: null,
        status: { notIn: ['BI_KHOA', 'TU_CHOI', 'NGUNG_HAN'] },
      },
      select: { id: true, name: true, slug: true, status: true },
    });

    if (!tenant) {
      throw makeHttpError(
        404,
        'TENANT_NOT_FOUND',
        'Dòng họ không tồn tại hoặc đang tạm ngừng tiếp nhận.'
      );
    }

    const resolvedClaimMode =
      payload.claim_mode ||
      payload.claimMode ||
      (payload.claimed_member_id || payload.claimedMemberId ? 'CLAIM_EXISTING' : 'CREATE_NEW');
    await onboardingProactiveDefenseService.assertNoClaimHopping(basePrisma, {
      userId,
      tenantId: targetTenantId,
      claimMode: resolvedClaimMode,
    });

    const requestedReferrerId =
      payload.referrer_member_id || payload.referrerMemberId || null;
    if (requestedReferrerId) {
      const latestCaseWithHistory = await basePrisma.onboarding_cases.findFirst({
        where: {
          user_id: userId,
          tenant_id: targetTenantId,
          deleted_at: null,
        },
        orderBy: { updated_at: 'desc' },
        select: { metadata: true },
      });
      if (latestCaseWithHistory) {
        onboardingProactiveDefenseService.assertReferrerCooldown(
          latestCaseWithHistory,
          requestedReferrerId
        );
      }
    }

    const existingLink = await basePrisma.user_member_links.findFirst({
      where: {
        user_id: userId,
        tenant_id: targetTenantId,
        deleted_at: null,
        status: { in: ['DA_DUYET', 'CHO_DUYET', 'DRAFT'] },
      },
      include: {
        member: {
          select: { id: true, full_name: true },
        },
      },
    });
    if (existingLink) {
      const memberLabel = existingLink.member?.full_name
        ? ` (hồ sơ: ${existingLink.member.full_name})`
        : '';
      throw makeHttpError(
        409,
        'ALREADY_LINKED_TO_TENANT',
        `Tài khoản của bạn đã gắn với một thành viên trong dòng họ ${tenant.name}${memberLabel}. Không thể gia nhập 2 lần vào cùng một dòng họ.`
      );
    }

    const existingOpenCase = await basePrisma.onboarding_cases.findFirst({
      where: {
        user_id: userId,
        tenant_id: targetTenantId,
        deleted_at: null,
        process_kind: 'REGISTER',
        status: {
          in: [
            'DRAFT',
            'PROFILE_COMPLETED',
            'FAMILY_TREE_DRAFT',
            'SUBMITTED',
            'UNDER_REVIEW',
            'NEEDS_REVISION',
          ],
        },
      },
      orderBy: { created_at: 'desc' },
    });

    if (existingOpenCase) {
      throw makeHttpError(
        409,
        'DUPLICATE_PENDING_CASE',
        `Bạn đã có một hồ sơ xin gia nhập ${tenant.name} đang chờ xử lý.`
      );
    }

    const validatedProfile = normalizeMultiHomeProfile(payload, user);
    const linkType = VALID_LINK_TYPES.has(payload.link_type)
      ? payload.link_type
      : 'SPOUSE_FAMILY';

    if (validatedProfile.claimed_member_id) {
      const em = await basePrisma.members.findFirst({
        where: {
          id: validatedProfile.claimed_member_id,
          tenant_id: targetTenantId,
          deleted_at: null,
        },
        select: { id: true, status: true },
      });

      if (!em || em.status !== 'CHINH_THUC') {
        throw makeHttpError(
          400,
          'INVALID_CLAIMED_MEMBER',
          'Thành viên được chọn trên cây không tồn tại hoặc chưa ở trạng thái chính thức.'
        );
      }

      const takenLink = await basePrisma.user_member_links.findFirst({
        where: {
          tenant_id: targetTenantId,
          member_id: em.id,
          status: 'DA_DUYET',
          deleted_at: null,
          user_id: { not: userId },
        },
      });
      if (takenLink) {
        throw makeHttpError(
          409,
          'EM_ALREADY_CLAIMED',
          'Hồ sơ thành viên này trên cây đã được liên kết với một tài khoản khác.'
        );
      }
    }

    const correlationId = extra.correlationId || crypto.randomUUID();
    const rapSeed = buildRapSeedPayload({
      isClanSetup: false,
      rawPayload: payload,
      validatedProfile,
    });

    const createdCase = await basePrisma.$transaction(async (tx) => {
      const newCase = await tx.onboarding_cases.create({
        data: {
          correlation_id: correlationId,
          case_type: 'MEMBER_JOIN',
          process_kind: 'REGISTER',
          status: 'SUBMITTED',
          user_id: userId,
          tenant_id: targetTenantId,
          primary_member_id: validatedProfile.claimed_member_id || null,
          submitted_at: new Date(),
          changed_by: userId,
          metadata: {
            source: 'MULTIHOME_C1',
            registrationType: 'JOIN_CLAN',
            link_type: linkType,
            clanName: tenant.name,
            tenantSlug: tenant.slug,
            registration_profile: validatedProfile,
            rap_seed: rapSeed,
          },
        },
      });

      await onboardingConsentAndRulesService.recordRulesAgreementFromRegistration(
        tx,
        {
          caseRecord: newCase,
          payload,
          clanName: tenant.name,
          actorId: userId,
        }
      );

      try {
        await businessLogger.createLog(
          {
            correlation_id: correlationId,
            attempt_no: 1,
            process_type: 'ONBOARDING_CASE_CREATE',
            actor_type: 'USER',
            actor_id: userId,
            tenant_id: targetTenantId,
            process_status: 'SUCCESS',
            context: {
              target_id: newCase.id,
              target_name: `Multi-Home C1 Join ${tenant.name}`,
              user_id: userId,
            },
            payload: {
              case_type: 'MEMBER_JOIN',
              source: 'MULTIHOME_C1',
              link_type: linkType,
              claimed_member_id: validatedProfile.claimed_member_id || null,
            },
          },
          tx
        );
      } catch (bplErr) {
        console.error('[MULTIHOME_C1][BPL]', bplErr.message || bplErr);
      }

      try {
        await auditService.logAction(
          'THEM_MOI',
          'onboarding_cases',
          newCase.id,
          null,
          {
            case_type: 'MEMBER_JOIN',
            status: 'SUBMITTED',
            tenant_id: targetTenantId,
            source: 'MULTIHOME_C1',
          },
          userId,
          'MULTIHOME_C1_SUBMIT',
          targetTenantId,
          correlationId,
          tx
        );
      } catch (auditErr) {
        console.error('[MULTIHOME_C1][AUDIT]', auditErr.message || auditErr);
      }

      return newCase;
    });

    return {
      caseId: createdCase.id,
      tenantId: tenant.id,
      clanName: tenant.name,
      status: 'CHO_DUYET',
      caseStatus: createdCase.status,
      correlationId,
    };
  },

  submitMultiHomeClanSetup: async (userId, payload = {}, extra = {}) => {
    const clanName = String(payload.clanName || '').trim();
    const description = String(payload.description || '').trim();

    if (!clanName || clanName.length < 3) {
      throw makeHttpError(
        400,
        'CLAN_NAME_REQUIRED',
        'Vui lòng nhập tên dòng họ (tối thiểu 3 ký tự).'
      );
    }

    const user = await basePrisma.users.findFirst({
      where: { id: userId, deleted_at: null },
      select: { id: true, name: true, phone: true, email: true, status: true },
    });

    if (!user) {
      throw makeHttpError(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản người dùng.');
    }
    if (['BI_KHOA', 'BI_CAM', 'TAM_NGUNG'].includes(user.status)) {
      throw makeHttpError(403, 'USER_BLOCKED', 'Tài khoản hiện không thể thực hiện thao tác này.');
    }

    await assertCanCreateNewClan(basePrisma, {
      userId,
      phone: user.phone || null,
    });

    let defaultMemberInfo = null;
    try {
      const mSel = {
        full_name: true,
        alias: true,
        gender: true,
        birth_year: true,
        father: { select: { full_name: true } },
        mother: { select: { full_name: true } },
        currentAddress: { select: { full_address: true } },
        residences: {
          where: { is_current: true, deleted_at: null },
          take: 1,
          include: { addresses: { select: { full_address: true } } },
        },
        parentages_as_child: {
          where: { deleted_at: null, review_status: 'ACCEPTED' },
          include: { parent: { select: { full_name: true, gender: true } } },
        },
      };
      const defaultLink =
        (await basePrisma.user_member_links.findFirst({
          where: { user_id: userId, is_default: true, status: 'DA_DUYET', deleted_at: null },
          include: { member: { select: mSel } },
        })) ||
        (await basePrisma.user_member_links.findFirst({
          where: { user_id: userId, status: 'DA_DUYET', deleted_at: null },
          include: { member: { select: mSel } },
        }));
      if (defaultLink?.member) defaultMemberInfo = defaultLink.member;
    } catch (_) {
      /* best-effort */
    }

    const inputRp =
      payload.registration_profile && typeof payload.registration_profile === 'object'
        ? payload.registration_profile
        : {};
    const rawCandidateName = String(
      inputRp.full_name || payload.full_name || payload.temp_full_name || ''
    ).trim();
    const resolvedFounderName =
      !isTechnicalUserCode(rawCandidateName)
        ? rawCandidateName
        : defaultMemberInfo?.full_name || rawCandidateName || user.name;

    const pList = Array.isArray(defaultMemberInfo?.parentages_as_child)
      ? defaultMemberInfo.parentages_as_child
      : [];
    const fallbackFather =
      defaultMemberInfo?.father?.full_name ||
      pList.find((p) => p?.parent?.gender === 'NAM')?.parent?.full_name ||
      undefined;
    const fallbackMother =
      defaultMemberInfo?.mother?.full_name ||
      pList.find((p) => p?.parent?.gender === 'NU')?.parent?.full_name ||
      undefined;
    const fallbackAddr =
      defaultMemberInfo?.currentAddress?.full_address ||
      defaultMemberInfo?.residences?.[0]?.addresses?.full_address ||
      undefined;

    const validatedProfile = normalizeMultiHomeProfile(
      {
        ...payload,
        registration_profile: {
          ...inputRp,
          full_name: resolvedFounderName,
          alias: inputRp.alias || defaultMemberInfo?.alias || undefined,
          gender: inputRp.gender || defaultMemberInfo?.gender || 'NAM',
          birth_year: inputRp.birth_year || defaultMemberInfo?.birth_year || undefined,
          father_name: inputRp.father_name || fallbackFather,
          mother_name: inputRp.mother_name || fallbackMother,
          address: inputRp.address || fallbackAddr,
          claim_mode: 'CLAN_SETUP',
          generation: 1,
          member_role: 'TRUONG_HO',
          is_alive: true,
        },
      },
      user
    );

    const correlationId = extra.correlationId || crypto.randomUUID();
    const rapSeed = buildRapSeedPayload({
      isClanSetup: true,
      rawPayload: payload,
      validatedProfile,
    });

    const result = await basePrisma.$transaction(async (tx) => {
      const currentYear = new Date().getFullYear();
      const counter = await tx.slug_counters.upsert({
        where: { year: currentYear },
        update: { last_value: { increment: 1 } },
        create: { year: currentYear, last_value: 1 },
      });

      const tenantSlug = formatNumericSlug(currentYear, counter.last_value);

      const newTenant = await tx.tenants.create({
        data: {
          name: clanName,
          slug: tenantSlug,
          description: description || null,
          status: 'CHO_DUYET',
          changed_by: userId,
        },
      });

      const newCase = await tx.onboarding_cases.create({
        data: {
          correlation_id: correlationId,
          case_type: 'CLAN_SETUP',
          process_kind: 'REGISTER',
          status: 'SUBMITTED',
          user_id: userId,
          tenant_id: newTenant.id,
          submitted_at: new Date(),
          changed_by: userId,
          metadata: {
            source: 'MULTIHOME_C1S',
            registrationType: 'NEW_CLAN',
            link_type: 'PRIMARY_PATERNAL',
            clanName: newTenant.name,
            tenantSlug: newTenant.slug,
            description: newTenant.description,
            registration_profile: validatedProfile,
            rap_seed: rapSeed,
          },
        },
      });

      await onboardingConsentAndRulesService.recordRulesAgreementFromRegistration(
        tx,
        {
          caseRecord: newCase,
          payload,
          clanName: newTenant.name,
          actorId: userId,
        }
      );

      try {
        await businessLogger.createLog(
          {
            correlation_id: correlationId,
            attempt_no: 1,
            process_type: 'CLAN_CREATE',
            actor_type: 'USER',
            actor_id: userId,
            tenant_id: newTenant.id,
            process_status: 'SUCCESS',
            context: {
              target_id: newCase.id,
              target_name: `Multi-Home C1-S Setup ${newTenant.name}`,
              user_id: userId,
            },
            payload: {
              case_type: 'CLAN_SETUP',
              source: 'MULTIHOME_C1S',
              tenant_slug: tenantSlug,
            },
          },
          tx
        );
      } catch (bplErr) {
        console.error('[MULTIHOME_C1S][BPL]', bplErr.message || bplErr);
      }

      return { newTenant, newCase };
    });

    return {
      caseId: result.newCase.id,
      tenantId: result.newTenant.id,
      clanName: result.newTenant.name,
      slug: result.newTenant.slug,
      status: 'CHO_DUYET',
      caseStatus: result.newCase.status,
      correlationId,
    };
  },

  approveMultiHomeCase: async ({
    caseId,
    newStatus,
    adminNote,
    actorId,
    actorRole,
    actorTenantId,
    actorStatus,
    isFinalRejection = false,
    targetMemberId = null,
    confirmDistinctPerson = false,
    grantUnanchored = undefined,
    grantMaxOpenLots = null,
    grantDurationDays = null,
    anchorResolutionStatus = undefined,
    approvedAnchorMemberId = undefined,
    correlationId = null,
  }) => {
    if (!caseId) {
      throw makeHttpError(400, 'CASE_ID_REQUIRED', 'Thiếu mã hồ sơ Multi-Home cần duyệt.');
    }
    if (!['DA_DUYET', 'TU_CHOI'].includes(newStatus)) {
      throw makeHttpError(400, 'INVALID_STATUS', 'newStatus chỉ nhận DA_DUYET hoặc TU_CHOI.');
    }
    const finalReason = String(adminNote || '').trim();
    if (!finalReason) {
      throw makeHttpError(400, 'NOTE_REQUIRED', 'Ghi chú phê duyệt không được để trống.');
    }
    if (!ADMIN_APPROVER_ROLES.has(String(actorRole || '').toUpperCase())) {
      throw makeHttpError(403, 'DENIED', 'Bạn không có quyền phê duyệt hồ sơ này.');
    }
    if (actorRole !== 'SYSTEM_ADMIN' && actorStatus && actorStatus !== 'DA_DUYET') {
      throw makeHttpError(403, 'DENIED', 'Tài khoản quản trị chưa được kích hoạt.');
    }

    const finalRejection =
      isFinalRejection === true ||
      isFinalRejection === 'true' ||
      isFinalRejection === 1;

    const C = correlationId || crypto.randomUUID();

    const preCase = await basePrisma.onboarding_cases.findFirst({
      where: {
        id: caseId,
        deleted_at: null,
        process_kind: 'REGISTER',
      },
      select: {
        id: true,
        user_id: true,
        primary_member_id: true,
        metadata: true,
      },
    });

    if (!preCase) {
      throw makeHttpError(404, 'CASE_NOT_FOUND', 'Không tìm thấy hồ sơ xét duyệt.');
    }

    const preMeta =
      preCase.metadata && typeof preCase.metadata === 'object' ? preCase.metadata : {};
    const preProfile =
      preMeta.registration_profile && typeof preMeta.registration_profile === 'object'
        ? preMeta.registration_profile
        : preMeta;
    const resolvedLockMemberId =
      targetMemberId || preProfile.claimed_member_id || preCase.primary_member_id || null;

    const result = await onboardingLockService.executeWithStrictLock(
      {
        caseId,
        targetMemberId: resolvedLockMemberId,
        lockUserId: preCase.user_id,
      },
      async (tx, lockCtx) => {
        const openCase = await tx.onboarding_cases.findFirst({
          where: {
            id: caseId,
            deleted_at: null,
            process_kind: 'REGISTER',
          },
          include: {
            users: {
              select: {
                id: true,
                name: true,
                phone: true,
                email: true,
                role: true,
                status: true,
                tenant_id: true,
              },
            },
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

        if (!openCase || !openCase.users) {
          throw makeHttpError(404, 'CASE_NOT_FOUND', 'Không tìm thấy hồ sơ xét duyệt.');
        }

        const editableStatuses = [
          'SUBMITTED',
          'UNDER_REVIEW',
          'NEEDS_REVISION',
          'DRAFT',
          'PROFILE_COMPLETED',
          'FAMILY_TREE_DRAFT',
        ];
        if (!editableStatuses.includes(openCase.status)) {
          throw makeHttpError(
            403,
            'CASE_NOT_PENDING',
            `Hồ sơ đang ở trạng thái ${openCase.status}, không thể duyệt lại.`
          );
        }

        if (actorId === openCase.user_id) {
          throw makeHttpError(403, 'DENIED', 'Không thể tự phê duyệt hồ sơ của chính mình.');
        }

        const isClanSetup = openCase.case_type === 'CLAN_SETUP';
        if (isClanSetup && actorRole !== 'SYSTEM_ADMIN') {
          throw makeHttpError(
            403,
            'DENIED',
            'Chỉ Quản trị hệ thống Trung tâm được duyệt hồ sơ thành lập dòng họ mới.'
          );
        }

        const targetTenantId = openCase.tenant_id;
        if (!targetTenantId) {
          throw makeHttpError(400, 'TENANT_REQUIRED', 'Hồ sơ thiếu mã định danh dòng họ.');
        }

        if (actorRole !== 'SYSTEM_ADMIN' && targetTenantId !== actorTenantId) {
          throw makeHttpError(
            403,
            'DENIED',
            'Hồ sơ này thuộc dòng họ khác, bạn không có quyền xét duyệt.'
          );
        }

        if (newStatus === 'DA_DUYET') {
          const referrerCheck =
            await onboardingApprovalGuardService.verifyReferrerOrRequestRevision(tx, {
              caseData: openCase,
              actorId,
            });
          if (!referrerCheck.success) {
            return {
              earlyAborted: true,
              reason: referrerCheck.reason,
              message: referrerCheck.message,
              caseId: openCase.id,
              correlationId: openCase.correlation_id || C,
            };
          }
        }

        const targetUser = openCase.users;
        const caseMeta =
          openCase.metadata && typeof openCase.metadata === 'object'
            ? openCase.metadata
            : {};
        const profile =
          caseMeta.registration_profile &&
          typeof caseMeta.registration_profile === 'object'
            ? caseMeta.registration_profile
            : caseMeta;

        const snapshotName = profile.full_name || targetUser.name || 'Thành viên';
        const now = new Date();
        let resolvedMemberId = null;
        let createdNewMember = false;
        let resolvedIsDefault = false;
        let grantedUnanchoredAccess = false;

        if (newStatus === 'DA_DUYET') {
          const claimedMemberId =
            targetMemberId || profile.claimed_member_id || openCase.primary_member_id || null;

          // [UNIFIED-E2E-V2.1 Lát 1] Chặn cứng HTTP 422 nếu trùng >= 75 điểm mà thiếu confirmDistinctPerson
          await assertNoUnconfirmedDuplicate(tx, {
            tenantId: targetTenantId,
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
                tenant_id: targetTenantId,
                deleted_at: null,
              },
              select: { id: true, full_name: true, status: true },
            });

            if (!existingEm || existingEm.status !== 'CHINH_THUC') {
              throw makeHttpError(
                400,
                'INVALID_CLAIMED_MEMBER',
                'Thành viên được chọn trên cây không tồn tại hoặc chưa ở trạng thái chính thức.'
              );
            }

            const existingActiveOwner = await tx.user_member_links.findFirst({
              where: {
                tenant_id: targetTenantId,
                member_id: existingEm.id,
                status: 'DA_DUYET',
                deleted_at: null,
                user_id: { not: targetUser.id },
              },
              select: { id: true },
            });

            if (existingActiveOwner) {
              throw makeHttpError(
                409,
                'EM_ALREADY_CLAIMED',
                'Thành viên này trên cây phả hệ đã được liên kết với một tài khoản khác.'
              );
            }

            await membershipLinkService.revokeGuardianOnEuClaim(tx, {
              tenantId: targetTenantId,
              targetMemberId: existingEm.id,
              actorId,
            });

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
                tenant_id: targetTenantId,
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
                const resAddr = await upsertAddress(tx, targetTenantId, actorId, {
                  country_code: 'VN',
                  full_address: String(profile.address).trim(),
                });
                if (resAddr?.id) {
                  resAddrId = resAddr.id;
                  await tx.member_residences.create({
                    data: {
                      tenant_id: targetTenantId,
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
                const origAddr = await upsertAddress(tx, targetTenantId, actorId, {
                  country_code: 'VN',
                  full_address: String(profile.birth_place).trim(),
                });
                if (origAddr?.id) {
                  originAddrId = origAddr.id;
                  await tx.member_residences.create({
                    data: {
                      tenant_id: targetTenantId,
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
              console.error('[MULTIHOME_APPROVAL][SHARED_ADDRESS]', addrErr.message || addrErr);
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
                tenant_id: targetTenantId,
              },
              actorId,
              finalReason,
              targetTenantId,
              C,
              tx
            );
          }

          const assignedRoleInTenant = isClanSetup ? 'CLAN_ADMIN' : 'USER';
          const resolvedLinkType = VALID_LINK_TYPES.has(caseMeta.link_type)
            ? caseMeta.link_type
            : isClanSetup
              ? 'PRIMARY_PATERNAL'
              : 'SPOUSE_FAMILY';

          const existingTenantLink = await tx.user_member_links.findFirst({
            where: {
              user_id: targetUser.id,
              tenant_id: targetTenantId,
              deleted_at: null,
            },
            include: {
              member: { select: { id: true, full_name: true } },
            },
          });

          if (existingTenantLink && existingTenantLink.status === 'DA_DUYET') {
            throw makeHttpError(
              409,
              'ALREADY_LINKED_TO_TENANT',
              `Tài khoản này đã được liên kết với thành viên ${existingTenantLink.member?.full_name || ''} trong dòng họ. Không thể tạo thêm liên kết thứ hai.`
            );
          }

          resolvedIsDefault = Boolean(
            (existingTenantLink && existingTenantLink.is_default) || lockCtx.shouldBeDefault
          );

          await membershipLinkService.upsertLink(tx, {
            userId: targetUser.id,
            tenantId: targetTenantId,
            memberId: resolvedMemberId,
            linkType: resolvedLinkType,
            roleInTenant: assignedRoleInTenant,
            isDefault: resolvedIsDefault,
            claimReason: profile.claim_reason || null,
            approvedBy: actorId,
            sourceOnboardingCaseId: openCase.id,
          });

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
              actor: { id: actorId, role: actorRole },
              tenantId: targetTenantId,
              targetUserId: targetUser.id,
              enabled: true,
              maxOpenLots: grantMaxOpenLots ?? null,
              durationDays: grantDurationDays ?? null,
              reason: `Cấp tự động khi duyệt RAP Multi-Home (${finalReason})`,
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

          if (isClanSetup && openCase.tenants && openCase.tenants.status === 'CHO_DUYET') {
            const currentSc =
              openCase.tenants.social_configs &&
              typeof openCase.tenants.social_configs === 'object'
                ? openCase.tenants.social_configs
                : {};

            let clanOriginAddressId = null;
            const rawClanOrigin = String(
              profile.clan_origin_place || profile.birth_place || ''
            ).trim();
            if (rawClanOrigin) {
              try {
                const clanOriginAddr = await upsertAddress(tx, targetTenantId, actorId, {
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

            await tx.tenants.update({
              where: { id: targetTenantId },
              data: {
                status: 'HOAT_DONG',
                social_configs: buildSandboxInitialConfigs(currentSc, now),
                ...(clanOriginAddressId ? { origin_address_id: clanOriginAddressId } : {}),
                changed_by: actorId,
              },
            });

            if (profile.clan_origin_place || profile.earliest_ancestor_name) {
              try {
                await tx.clan_profiles.upsert({
                  where: { tenant_id: targetTenantId },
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
                    tenant_id: targetTenantId,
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

          await onboardingStateMachineService.transition(tx, {
            caseRecord: openCase,
            toState: 'APPROVED',
            actorId,
            extraData: {
              reviewed_by: actorId,
              reviewed_at: now,
              review_note: finalReason,
              primary_member_id: resolvedMemberId,
              reopenable: false,
            },
          });
        } else {
          await onboardingStateMachineService.transition(tx, {
            caseRecord: openCase,
            toState: 'REJECTED',
            actorId,
            extraData: {
              reviewed_by: actorId,
              reviewed_at: now,
              rejection_reason: finalReason,
              review_note: finalReason,
              reopenable: !finalRejection,
              metadata: {
                ...caseMeta,
                is_final_rejection: finalRejection,
                rejected_at: now.toISOString(),
                rejected_by: actorId,
              },
            },
          });

          if (
            isClanSetup &&
            openCase.tenants &&
            openCase.tenants.status === 'CHO_DUYET'
          ) {
            await tx.tenants.update({
              where: { id: targetTenantId },
              data: {
                status: 'TU_CHOI',
                changed_by: actorId,
              },
            });
          }
        }

        await onboardingLockService.writeProcessLogAfterLock(tx, {
          correlationId: C,
          processType: 'USER_APPROVAL',
          actorType: 'USER',
          actorId,
          tenantId: targetTenantId,
          processStatus: 'SUCCESS',
          context: {
            target_id: targetUser.id,
            target_name: snapshotName,
          },
          payload: {
            action:
              newStatus === 'DA_DUYET'
                ? 'APPROVE'
                : finalRejection
                  ? 'FINAL_REJECT'
                  : 'REJECT',
            source: isClanSetup ? 'MULTIHOME_C1S' : 'MULTIHOME_C1',
            admin_note: finalReason,
            approver_note: finalReason,
            status_before: 'CHO_DUYET',
            status_after: newStatus,
            is_final: newStatus === 'TU_CHOI' ? finalRejection : false,
            approved_role: isClanSetup ? 'CLAN_ADMIN' : 'USER',
            resolved_member_id: resolvedMemberId,
            created_new_member: createdNewMember,
            granted_unanchored_access: grantedUnanchoredAccess,
            case_id: openCase.id,
            case_status_after: newStatus === 'DA_DUYET' ? 'APPROVED' : 'REJECTED',
          },
        });

        await auditService.logAction(
          'CAP_NHAT',
          'onboarding_cases',
          openCase.id,
          { status: openCase.status },
          {
            status: newStatus === 'DA_DUYET' ? 'APPROVED' : 'REJECTED',
            resolved_member_id: resolvedMemberId,
          },
          actorId,
          finalReason,
          targetTenantId,
          C,
          tx
        );

        return {
          id: targetUser.id,
          userId: targetUser.id,
          caseId: openCase.id,
          tenantId: targetTenantId,
          clanName: openCase.tenants?.name || caseMeta.clanName || 'Dòng họ',
          status: newStatus,
          role: isClanSetup ? 'CLAN_ADMIN' : 'USER',
          linkedMemberId: resolvedMemberId,
          grantedUnanchoredAccess,
          isDefault: resolvedIsDefault,
          isFinalRejection: newStatus === 'TU_CHOI' ? finalRejection : false,
        };
      }
    );

    if (result && result.earlyAborted) {
      return result;
    }

    try {
      const eventType =
        newStatus === 'DA_DUYET' ? 'USER_APPROVED' : 'USER_REJECTED';
      const title =
        newStatus === 'DA_DUYET'
          ? `Hồ sơ gia nhập ${result.clanName} đã được chấp thuận`
          : `Hồ sơ gia nhập ${result.clanName} chưa được chấp thuận`;
      const content =
        newStatus === 'DA_DUYET'
          ? `Bạn đã được liên kết với ${result.clanName}. Hãy dùng bộ chuyển dòng họ trên thanh tiêu đề để truy cập. Lời nhắn: ${finalReason}`
          : `Hồ sơ tại ${result.clanName} bị từ chối. Lý do: ${finalReason}`;

      await silentEmit(
        eventType,
        {
          userId: result.userId,
          correlationId: C,
          title,
          content,
          level: 'INFO',
          reliability: 'LOW',
          executeImmediately: false,
          metadata: {
            approved_role: result.role,
            approver_note: finalReason,
            tenant_id: result.tenantId,
            member_id: result.linkedMemberId || null,
            target_id: result.userId,
            target_name: result.clanName,
            changed_by: actorId,
            source: 'membership.service.approveMultiHomeCase',
          },
        },
        { source: 'membership.service.approveMultiHomeCase', caseId: result.caseId }
      );
    } catch (notifErr) {
      console.error('[MULTIHOME_APPROVAL][NOTIF]', notifErr.message || notifErr);
    }

    return result;
  },

  returnMultiHomeForRevision: async ({
    caseId,
    adminNote,
    actorId,
    actorRole,
    actorTenantId,
    actorStatus,
    correlationId = null,
  }) => {
    if (!caseId) {
      throw makeHttpError(400, 'CASE_ID_REQUIRED', 'Thiếu mã hồ sơ.');
    }
    const finalReason = String(adminNote || '').trim();
    if (!finalReason) {
      throw makeHttpError(400, 'NOTE_REQUIRED', 'Ghi chú yêu cầu bổ sung không được để trống.');
    }
    if (!ADMIN_APPROVER_ROLES.has(String(actorRole || '').toUpperCase())) {
      throw makeHttpError(403, 'DENIED', 'Bạn không có quyền thao tác trên hồ sơ này.');
    }
    if (actorRole !== 'SYSTEM_ADMIN' && actorStatus && actorStatus !== 'DA_DUYET') {
      throw makeHttpError(403, 'DENIED', 'Tài khoản quản trị chưa được kích hoạt.');
    }

    const openCase = await basePrisma.onboarding_cases.findFirst({
      where: {
        id: caseId,
        deleted_at: null,
        process_kind: 'REGISTER',
      },
      include: {
        users: { select: { id: true, name: true } },
      },
    });

    if (!openCase) {
      throw makeHttpError(404, 'CASE_NOT_FOUND', 'Không tìm thấy hồ sơ.');
    }
    if (actorId === openCase.user_id) {
      throw makeHttpError(403, 'DENIED', 'Không thể thao tác trên hồ sơ của chính mình.');
    }
    if (openCase.case_type === 'CLAN_SETUP' && actorRole !== 'SYSTEM_ADMIN') {
      throw makeHttpError(403, 'DENIED', 'Chỉ SYSTEM_ADMIN được xử lý hồ sơ lập dòng họ.');
    }
    if (actorRole !== 'SYSTEM_ADMIN' && openCase.tenant_id !== actorTenantId) {
      throw makeHttpError(403, 'DENIED', 'Hồ sơ thuộc dòng họ khác.');
    }

    const C = correlationId || crypto.randomUUID();
    const now = new Date();

    await basePrisma.$transaction(async (tx) => {
      await tx.onboarding_cases.update({
        where: { id: openCase.id },
        data: {
          status: 'NEEDS_REVISION',
          review_note: finalReason,
          reviewed_by: actorId,
          reviewed_at: now,
          changed_by: actorId,
        },
      });

      await businessLogger.createLog(
        {
          correlation_id: C,
          attempt_no: 1,
          process_type: 'USER_APPROVAL',
          actor_type: 'USER',
          actor_id: actorId,
          tenant_id: openCase.tenant_id,
          process_status: 'SUCCESS',
          context: {
            target_id: openCase.user_id,
            target_name: openCase.users?.name || 'Thành viên',
            attempt_no: 1,
          },
          payload: {
            action: 'RETURN_FOR_REVISION',
            admin_note: finalReason,
            status_before: 'CHO_DUYET',
            status_after: 'CHO_DUYET',
            case_id: openCase.id,
            case_status_after: 'NEEDS_REVISION',
          },
        },
        tx
      );
    });

    return {
      id: openCase.user_id,
      userId: openCase.user_id,
      caseId: openCase.id,
      status: 'CHO_DUYET',
      caseStatus: 'NEEDS_REVISION',
      reviewNote: finalReason,
      correlationId: C,
    };
  },

  submitMultiHomeRevision: async (userId, caseId, payload = {}, extra = {}) => {
    if (!caseId) {
      throw makeHttpError(400, 'CASE_ID_REQUIRED', 'Thiếu mã hồ sơ cần bổ sung.');
    }

    const existingCase = await basePrisma.onboarding_cases.findFirst({
      where: {
        id: caseId,
        user_id: userId,
        deleted_at: null,
        process_kind: 'REGISTER',
      },
      include: {
        tenants: { select: { id: true, name: true, slug: true, status: true } },
      },
    });

    if (!existingCase) {
      throw makeHttpError(404, 'CASE_NOT_FOUND', 'Không tìm thấy hồ sơ của bạn.');
    }

    if (!['NEEDS_REVISION', 'DRAFT'].includes(existingCase.status)) {
      throw makeHttpError(
        403,
        'CASE_NOT_EDITABLE',
        'Hồ sơ hiện không ở trạng thái cho phép chỉnh sửa.'
      );
    }

    const user = await basePrisma.users.findFirst({
      where: { id: userId, deleted_at: null },
      select: { id: true, name: true, phone: true, email: true },
    });

    const cleanProfile = normalizeMultiHomeProfile(payload, user);
    const prevMeta =
      existingCase.metadata && typeof existingCase.metadata === 'object'
        ? existingCase.metadata
        : {};
    const correlationId = extra.correlationId || crypto.randomUUID();
    const updatedRapSeed = buildRapSeedPayload({
      isClanSetup: existingCase.case_type === 'CLAN_SETUP',
      rawPayload: payload,
      validatedProfile: cleanProfile,
      existingRapSeed: prevMeta.rap_seed || null,
    });

    await basePrisma.$transaction(async (tx) => {
      if (
        existingCase.case_type === 'CLAN_SETUP' &&
        existingCase.tenant_id &&
        (payload.clanName !== undefined || payload.description !== undefined)
      ) {
        const clanNameClean = String(payload.clanName || '').trim();
        const descClean = String(payload.description || '').trim();
        if (
          existingCase.tenants &&
          ['CHO_DUYET', 'TU_CHOI', 'TAM_NGUNG'].includes(existingCase.tenants.status)
        ) {
          await tx.tenants.update({
            where: { id: existingCase.tenant_id },
            data: {
              ...(clanNameClean ? { name: clanNameClean } : {}),
              ...(payload.description !== undefined ? { description: descClean || null } : {}),
              changed_by: userId,
            },
          });
        }
      }

      const updatedRevCase = await tx.onboarding_cases.update({
        where: { id: existingCase.id },
        data: {
          status: 'SUBMITTED',
          submitted_at: new Date(),
          primary_member_id: cleanProfile.claimed_member_id || null,
          changed_by: userId,
          metadata: {
            ...prevMeta,
            ...(payload.link_type && VALID_LINK_TYPES.has(payload.link_type)
              ? { link_type: payload.link_type }
              : {}),
            ...(payload.clanName ? { clanName: String(payload.clanName).trim() } : {}),
            ...(payload.description !== undefined
              ? { description: String(payload.description || '').trim() }
              : {}),
            registration_profile: cleanProfile,
            rap_seed: updatedRapSeed,
            revised_at: new Date().toISOString(),
          },
        },
      });

      await onboardingConsentAndRulesService.recordRulesAgreementFromRegistration(
        tx,
        {
          caseRecord: updatedRevCase,
          payload,
          clanName: payload.clanName || existingCase.tenants?.name || '',
          actorId: userId,
        }
      );
    });

    return {
      caseId: existingCase.id,
      tenantId: existingCase.tenant_id,
      status: 'CHO_DUYET',
      caseStatus: 'SUBMITTED',
      correlationId,
    };
  },

  reopenMultiHomeCase: async (userId, caseId) => {
    const existingCase = await basePrisma.onboarding_cases.findFirst({
      where: {
        id: caseId,
        user_id: userId,
        deleted_at: null,
        process_kind: 'REGISTER',
      },
    });

    if (!existingCase) {
      throw makeHttpError(404, 'CASE_NOT_FOUND', 'Không tìm thấy hồ sơ.');
    }

    if (existingCase.status !== 'REJECTED') {
      throw makeHttpError(
        400,
        'INVALID_CASE_STATE',
        'Chỉ có thể mở lại hồ sơ đã bị từ chối.'
      );
    }

    const meta =
      existingCase.metadata && typeof existingCase.metadata === 'object'
        ? existingCase.metadata
        : {};

    if (meta.is_final_rejection === true) {
      throw makeHttpError(
        403,
        'ACCOUNT_PERMANENTLY_REJECTED',
        'Hồ sơ đã bị từ chối vĩnh viễn và không thể mở lại.'
      );
    }

    await basePrisma.$transaction(async (tx) => {
      await tx.onboarding_cases.update({
        where: { id: existingCase.id },
        data: {
          status: 'NEEDS_REVISION',
          changed_by: userId,
          metadata: {
            ...meta,
            reopened_by_user_at: new Date().toISOString(),
          },
        },
      });

      if (existingCase.case_type === 'CLAN_SETUP' && existingCase.tenant_id) {
        await tx.tenants.updateMany({
          where: {
            id: existingCase.tenant_id,
            status: 'TU_CHOI',
          },
          data: {
            status: 'CHO_DUYET',
            changed_by: userId,
          },
        });
      }
    });

    return {
      caseId: existingCase.id,
      caseType: existingCase.case_type,
      status: 'NEEDS_REVISION',
    };
  },

  getMultiHomeStatus: async (userId, { caseId = null, tenantId = null } = {}) => {
    const where = {
      user_id: userId,
      deleted_at: null,
      process_kind: 'REGISTER',
      ...(caseId ? { id: caseId } : {}),
      ...(!caseId && tenantId ? { tenant_id: tenantId } : {}),
    };

    const targetCase = await basePrisma.onboarding_cases.findFirst({
      where,
      include: {
        tenants: {
          select: { id: true, name: true, slug: true, description: true, status: true },
        },
      },
      orderBy: { updated_at: 'desc' },
    });

    if (!targetCase) {
      return null;
    }

    const meta =
      targetCase.metadata && typeof targetCase.metadata === 'object'
        ? targetCase.metadata
        : {};
    const isFinalRejection =
      targetCase.status === 'REJECTED' && meta.is_final_rejection === true;

    let uiStatus = 'CHO_DUYET';
    if (targetCase.status === 'APPROVED' || targetCase.status === 'MERGED') {
      uiStatus = 'DA_DUYET';
    } else if (targetCase.status === 'NEEDS_REVISION') {
      uiStatus = 'NEEDS_REVISION';
    } else if (targetCase.status === 'REJECTED') {
      uiStatus = isFinalRejection ? 'TU_CHOI_LAN_CUOI' : 'TU_CHOI';
    }

    const adminFeedback = targetCase.review_note || null;

    return {
      caseId: targetCase.id,
      id: targetCase.id,
      caseType: targetCase.case_type,
      caseStatus: targetCase.status,
      status: uiStatus,
      isFinalRejection,
      tenantId: targetCase.tenant_id,
      tenantName: targetCase.tenants?.name || meta.clanName || 'Dòng họ',
      tenantSlug: targetCase.tenants?.slug || meta.tenantSlug || '',
      description: targetCase.tenants?.description || meta.description || '',
      linkType: meta.link_type || 'SPOUSE_FAMILY',
      reviewNote: adminFeedback || targetCase.rejection_reason || null,
      revisionRequest: adminFeedback,
      submittedAt: targetCase.submitted_at || targetCase.created_at,
      caseMetadata: meta,
      registration_profile: meta.registration_profile || null,
    };
  },

  getFounderPrefillData: async (userId) => {
    const memberSelect = {
      full_name: true,
      alias: true,
      gender: true,
      birth_year: true,
      father: { select: { full_name: true } },
      mother: { select: { full_name: true } },
      currentAddress: { select: { full_address: true } },
      residences: {
        where: { is_current: true, deleted_at: null },
        take: 1,
        include: { addresses: { select: { full_address: true } } },
      },
      parentages_as_child: {
        where: { deleted_at: null, review_status: 'ACCEPTED' },
        include: {
          parent: { select: { full_name: true, gender: true } },
        },
      },
    };

    let targetLink = await basePrisma.user_member_links.findFirst({
      where: { user_id: userId, is_default: true, status: 'DA_DUYET', deleted_at: null },
      include: {
        member: { select: memberSelect },
        tenant: { select: { name: true } },
      },
    });

    if (!targetLink) {
      targetLink = await basePrisma.user_member_links.findFirst({
        where: { user_id: userId, status: 'DA_DUYET', deleted_at: null },
        include: {
          member: { select: memberSelect },
          tenant: { select: { name: true } },
        },
      });
    }

    if (!targetLink || !targetLink.member) {
      return null;
    }

    const m = targetLink.member;
    const parentages = Array.isArray(m.parentages_as_child) ? m.parentages_as_child : [];
    const fatherFromParentage =
      parentages.find((p) => p?.parent?.gender === 'NAM')?.parent?.full_name || null;
    const motherFromParentage =
      parentages.find((p) => p?.parent?.gender === 'NU')?.parent?.full_name || null;

    const currentAddrText =
      m.currentAddress?.full_address ||
      m.residences?.[0]?.addresses?.full_address ||
      null;

    return {
      defaultTenantName: targetLink.tenant?.name || 'Dòng họ hiện tại',
      full_name: !isTechnicalUserCode(m.full_name) ? m.full_name : null,
      alias: m.alias || null,
      gender: m.gender || 'NAM',
      birth_year: m.birth_year || null,
      father_name: m.father?.full_name || fatherFromParentage || null,
      mother_name: m.mother?.full_name || motherFromParentage || null,
      current_address: currentAddrText,
    };
  },
};

module.exports = membershipService;
