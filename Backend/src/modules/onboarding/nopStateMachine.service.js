/**
 * ============================================================================
 * PATH       : src/modules/onboarding/nopStateMachine.service.js
 * DATETIME   : 2026-12-14T11:55:00+07:00
 * VERSION    : 1.1.0-NOP-V3.1-SLICE2
 * DESCRIPTION:
 * - Facade điều phối luồng NOP v3.1.0-FINAL-FROZEN (Slice 2):
 *   1. Single Active Case Guard (HTTP 429 ACTIVE_CASE_LIMIT_EXCEEDED):
 *      Mỗi Guest hoặc EEU chỉ được giữ tối đa 01 hồ sơ chưa duyệt trên toàn hệ thống.
 *   2. EEU Proxy Guard (HTTP 403 PROXY_REQUIRES_ACTIVE_EEU):
 *      Chặn Guest (chưa có >= 1 liên kết user_member_links status = 'DA_DUYET')
 *      tạo hồ sơ Khai hộ (CTX-03).
 *   3. Ràng buộc kép CLAN_SETUP (CTX-05):
 *      Bắt buộc CLAN_ADMIN cung cấp đầy đủ cả Số điện thoại VÀ Email.
 *   4. Optimistic Locking (HTTP 409 DRAFT_VERSION_CONFLICT):
 *      Kiểm tra expected_draft_version khi lưu nháp, hỗ trợ force_overwrite: true
 *      kèm ghi vết audit_logs.
 *   5. Auth 423 Separation:
 *      Phân tách trạng thái NEEDS_REVISION / PENDING_APPROVAL trả HTTP 423 trước khi
 *      tăng bộ đếm khóa đăng nhập sai mật khẩu.
 * - Tái sử dụng createError (shared/errors), OnboardingStateMachineService &
 *   OnboardingLockService hiện hữu.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T11:45:00+07:00: Khởi tạo nopStateMachine.service.js cho NOP v3.1.0 Slice 2 (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T11:55:00+07:00: Chuẩn hóa khởi tạo lỗi qua factory createError của shared/errors sau khi đối chiếu SSOT AppError.js & httpMap.js (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

const crypto = require('crypto');
const { basePrisma } = require('../../lib/prisma');
const { createError } = require('../../shared/errors');
const ONBOARDING_CODES = require('../../shared/errors/codes/onboarding.codes');
const { mergeOnboardingMetadata } = require('../../types/metadata');
const { ACTIVE_ONBOARDING_CASE_STATUSES } = require('./nop.types');
const {
  SPAF_SCHEMA_VERSION,
  validateSpafPayload,
  toCanonicalSpaf,
  normalizePhoneE164,
} = require('./spaf');
const { onboardingStateMachineService } = require('./onboardingStateMachine.service');
const { onboardingLockService } = require('./onboardingLock.service');

class NopStateMachineService {
  /**
   * - Mục đích: Kiểm tra giới hạn tối đa 01 hồ sơ đang hoạt động/chưa duyệt cho mỗi Guest hoặc EEU.
   * - Lý do: Thực thi INV-NOP-03 (Single Active Case Rule - HTTP 429) ngăn chặn tạo nhiều hồ sơ
   *          chồng chéo gây xung đột phê duyệt trên cây phả hệ.
   * - Cách giải quyết: Truy vấn bảng onboarding_cases (deleted_at: null) theo userId hoặc định danh
   *                   phone/email chuẩn hóa; nếu tồn tại hồ sơ khác excludeCaseId thuộc tập
   *                   ACTIVE_ONBOARDING_CASE_STATUSES thì ném lỗi HTTP 429 ACTIVE_CASE_LIMIT_EXCEEDED.
   *
   * @param {import('@prisma/client').PrismaClient} db
   * @param {{ userId?: string|null, phone?: string|null, email?: string|null, excludeCaseId?: string|null }} params
   */
  async assertSingleActiveCase(db, { userId = null, phone = null, email = null, excludeCaseId = null } = {}) {
    const client = db || basePrisma;
    const normalizedPhone = normalizePhoneE164(phone);
    const normalizedEmail = email ? String(email).trim().toLowerCase() : null;

    const identityFilters = [];
    if (userId) {
      identityFilters.push({ user_id: String(userId) });
    }
    if (normalizedPhone) {
      identityFilters.push({ users: { phone: normalizedPhone, deleted_at: null } });
    }
    if (normalizedEmail) {
      identityFilters.push({ users: { email: normalizedEmail, deleted_at: null } });
    }

    if (identityFilters.length === 0) {
      return { allowed: true };
    }

    const activeCase = await client.onboarding_cases.findFirst({
      where: {
        deleted_at: null,
        status: { in: ACTIVE_ONBOARDING_CASE_STATUSES },
        ...(excludeCaseId ? { id: { not: String(excludeCaseId) } } : {}),
        OR: identityFilters,
      },
      select: {
        id: true,
        status: true,
        case_type: true,
        created_at: true,
      },
      orderBy: { created_at: 'desc' },
    });

    if (activeCase) {
      throw createError(
        ONBOARDING_CODES.ACTIVE_CASE_LIMIT_EXCEEDED,
        'Bạn đang có một hồ sơ gia nhập hoặc khởi tạo dòng họ chưa hoàn tất. Vui lòng tiếp tục hồ sơ hiện tại trước khi tạo hồ sơ mới.',
        {
          statusCode: 429,
          details: {
            activeCaseId: activeCase.id,
            activeCaseStatus: activeCase.status,
            activeCaseType: activeCase.case_type,
          },
        }
      );
    }

    return { allowed: true };
  }

  /**
   * - Mục đích: Kiểm tra điều kiện được phép sử dụng luồng Khai hộ thành viên (CTX-03).
   * - Lý do: Thực thi INV-NOP-02: chỉ tài khoản EEU đã có ít nhất 01 liên kết thành viên chính thức
   *          (user_member_links.status = 'DA_DUYET') mới được phép khai hộ; cấm tuyệt đối Guest mới.
   * - Cách giải quyết: Đếm số bản ghi user_member_links hợp lệ (status = 'DA_DUYET', deleted_at: null)
   *                   của userId; nếu < 1 thì ném lỗi HTTP 403 PROXY_REQUIRES_ACTIVE_EEU.
   *
   * @param {import('@prisma/client').PrismaClient} db
   * @param {{ userId?: string|null, contextCode?: string|null }} params
   */
  async assertEeuProxyEligibility(db, { userId = null, contextCode = null } = {}) {
    if (contextCode !== 'CTX-03') {
      return { eligible: true };
    }

    if (!userId) {
      throw createError(
        ONBOARDING_CODES.PROXY_REQUIRES_ACTIVE_EEU,
        'Chức năng khai hộ chỉ dành cho thành viên đã được duyệt chính thức trong dòng họ.',
        { statusCode: 403 }
      );
    }

    const client = db || basePrisma;
    const activeLinksCount = await client.user_member_links.count({
      where: {
        user_id: String(userId),
        status: 'DA_DUYET',
        deleted_at: null,
      },
    });

    if (activeLinksCount < 1) {
      throw createError(
        ONBOARDING_CODES.PROXY_REQUIRES_ACTIVE_EEU,
        'Tài khoản mới chưa là thành viên chính thức nên không thể khai hộ người khác. Vui lòng hoàn tất hồ sơ của chính mình trước.',
        {
          statusCode: 403,
          details: { activeLinksCount },
        }
      );
    }

    return { eligible: true, activeLinksCount };
  }

  /**
   * - Mục đích: Kiểm tra ràng buộc kép Phone + Email đối với người sáng lập dòng họ (CTX-05 / CLAN_SETUP).
   * - Lý do: Thực thi INV-NOP-04: CLAN_ADMIN bắt buộc có đồng thời cả Số điện thoại và Email để
   *          đảm bảo kênh khôi phục và xác thực quản trị cao nhất của dòng họ.
   * - Cách giải quyết: Kiểm tra phone và email trong khối spaf.spf.contact (hoặc fallback user);
   *                   thiếu một trong hai sẽ ném lỗi HTTP 400 CLAN_SETUP_PHONE_AND_EMAIL_REQUIRED.
   *
   * @param {object} spaf
   * @param {{ phone?: string|null, email?: string|null }} [fallbackIdentity={}]
   */
  assertClanSetupDualContact(spaf, fallbackIdentity = {}) {
    if (!spaf || spaf.context_code !== 'CTX-05') {
      return { valid: true };
    }

    const phone = normalizePhoneE164(
      spaf.spf?.contact?.phone || fallbackIdentity.phone
    );
    const email = String(
      spaf.spf?.contact?.email || fallbackIdentity.email || ''
    )
      .trim()
      .toLowerCase();

    if (!phone || !email || !email.includes('@')) {
      throw createError(
        ONBOARDING_CODES.CLAN_SETUP_PHONE_AND_EMAIL_REQUIRED,
        'Người sáng lập dòng họ mới bắt buộc cung cấp đầy đủ cả Số điện thoại và Email hợp lệ.',
        {
          statusCode: 400,
          details: {
            hasPhone: Boolean(phone),
            hasEmail: Boolean(email && email.includes('@')),
          },
        }
      );
    }

    return { valid: true, phone, email };
  }

  /**
   * - Mục đích: Phân tách phản hồi trạng thái tài khoản/hồ sơ ở cổng đăng nhập LP (HTTP 423).
   * - Lý do: Thực thi INV-NOP-06: khi tài khoản đang ở trạng thái NEEDS_REVISION hoặc CHO_DUYET,
   *          trả về HTTP 423 Locked kèm ngữ cảnh sửa hồ sơ mà KHÔNG tăng bộ đếm khóa sai mật khẩu.
   * - Cách giải quyết: Kiểm tra user.status và hồ sơ onboarding_cases gần nhất; trả về descriptor
   *                   HTTP 423 chuẩn hóa để auth.service.js trả về trước bước đếm lỗi đăng nhập.
   *
   * @param {{ user: object, activeCase?: object|null }} params
   */
  evaluateAuth423Separation({ user, activeCase = null } = {}) {
    if (!user) {
      return { blockedWith423: false };
    }

    if (activeCase && activeCase.status === 'NEEDS_REVISION') {
      return {
        blockedWith423: true,
        statusCode: 423,
        code: ONBOARDING_CODES.ACCOUNT_NEEDS_REVISION_LOCK,
        canEdit: true,
        caseId: activeCase.id,
        caseStatus: 'NEEDS_REVISION',
        reviewNote: activeCase.revision_request || activeCase.review_note || null,
        incrementLoginFailureCounter: false,
      };
    }

    if (user.status === 'CHO_DUYET' || (activeCase && ['SUBMITTED', 'UNDER_REVIEW'].includes(activeCase.status))) {
      return {
        blockedWith423: true,
        statusCode: 423,
        code: 'ACCOUNT_CHO_DUYET',
        canEdit: false,
        caseId: activeCase?.id || null,
        caseStatus: activeCase?.status || 'SUBMITTED',
        reviewNote: activeCase?.review_note || null,
        incrementLoginFailureCounter: false,
      };
    }

    return { blockedWith423: false };
  }

  /**
   * - Mục đích: Lưu nháp dữ liệu SPAF v2.0-NOP với cơ chế khóa lạc quan (Optimistic Locking).
   * - Lý do: Thực thi INV-NOP-06: ngăn hai tab/thiết bị ghi đè dữ liệu nháp của nhau (HTTP 409);
   *          hỗ trợ force_overwrite: true sau khi người dùng xác nhận phụ và ghi audit_logs.
   * - Cách giải quyết: Khóa dòng onboarding_cases bằng executeWithStrictLock, đối chiếu
   *                   metadata.draft_version với expected_draft_version, tăng draft_version + 1
   *                   và ghi nhận vào audit_logs nếu dùng force_overwrite.
   *
   * @param {object} params
   * @param {string} params.caseId
   * @param {string} params.userId
   * @param {object} params.spafInput
   * @param {number|null} [params.expectedDraftVersion=null]
   * @param {boolean} [params.forceOverwrite=false]
   * @param {string|null} [params.correlationId=null]
   * @param {import('@prisma/client').PrismaClient} [db=basePrisma]
   */
  async saveDraftWithOptimisticLock(params, db = basePrisma) {
    const {
      caseId,
      userId,
      spafInput = {},
      expectedDraftVersion = null,
      forceOverwrite = false,
      correlationId = null,
    } = params;

    return onboardingLockService.executeWithStrictLock(
      { caseId, lockUserId: userId },
      async (tx) => {
        const caseRecord = await tx.onboarding_cases.findFirst({
          where: {
            id: String(caseId),
            user_id: String(userId),
            deleted_at: null,
          },
        });

        if (!caseRecord) {
          throw createError(
            ONBOARDING_CODES.CASE_NOT_FOUND,
            'Không tìm thấy hồ sơ đăng ký của bạn.',
            { statusCode: 404 }
          );
        }

        if (!['DRAFT', 'NEEDS_REVISION', 'PENDING_VERIFICATION'].includes(caseRecord.status)) {
          throw createError(
            ONBOARDING_CODES.CASE_NOT_EDITABLE,
            'Hồ sơ đã gửi duyệt nên không thể chỉnh sửa nháp.',
            { statusCode: 423, details: { status: caseRecord.status } }
          );
        }

        const prevMeta =
          caseRecord.metadata && typeof caseRecord.metadata === 'object'
            ? caseRecord.metadata
            : {};
        const currentVersion = Number(prevMeta.draft_version || 1);

        if (
          expectedDraftVersion !== null &&
          expectedDraftVersion !== undefined &&
          Number(expectedDraftVersion) !== currentVersion &&
          !forceOverwrite
        ) {
          throw createError(
            ONBOARDING_CODES.DRAFT_VERSION_CONFLICT,
            'Hồ sơ nháp vừa được cập nhật ở một cửa sổ khác. Vui lòng xác nhận nếu bạn muốn ghi đè bằng nội dung hiện tại.',
            {
              statusCode: 409,
              details: {
                expectedDraftVersion: Number(expectedDraftVersion),
                currentDraftVersion: currentVersion,
                requiresForceOverwrite: true,
              },
            }
          );
        }

        const nextSpaf = toCanonicalSpaf(spafInput, prevMeta.spaf || null);
        if (nextSpaf.schema_version !== SPAF_SCHEMA_VERSION) {
          const mismatchMsg = 'Phiên bản dữ liệu SPAF không khớp (' + SPAF_SCHEMA_VERSION + ').';
          throw createError(
            ONBOARDING_CODES.SPAF_SCHEMA_VERSION_MISMATCH,
            mismatchMsg,
            { statusCode: 422 }
          );
        }

        await this.assertEeuProxyEligibility(tx, {
          userId,
          contextCode: nextSpaf.context_code,
        });

        const nextVersion = currentVersion + 1;
        const nextMetadata = mergeOnboardingMetadata(prevMeta, {
          spaf: nextSpaf,
          draft_version: nextVersion,
        });

        const updatedCase = await tx.onboarding_cases.update({
          where: { id: caseRecord.id },
          data: {
            metadata: nextMetadata,
            is_proxy: nextSpaf.context_code === 'CTX-03',
            changed_by: String(userId),
          },
        });

        if (forceOverwrite && caseRecord.tenant_id) {
          await tx.audit_logs.create({
            data: {
              table_name: 'onboarding_cases',
              record_id: caseRecord.id,
              action: 'CAP_NHAT',
              old_data: { draft_version: currentVersion },
              new_data: { draft_version: nextVersion, force_overwrite: true },
              tenant_id: caseRecord.tenant_id,
              change_reason: 'NOP_FORCE_OVERWRITE_DRAFT_VERSION_CONFLICT',
              changed_by: String(userId),
              correlation_id: correlationId || caseRecord.correlation_id || crypto.randomUUID(),
            },
          });
        }

        return {
          caseId: updatedCase.id,
          status: updatedCase.status,
          draftVersion: nextVersion,
          spaf: nextSpaf,
        };
      },
      db
    );
  }

  /**
   * - Mục đích: Nộp hồ sơ NOP sang trạng thái SUBMITTED sau khi kiểm tra toàn bộ chốt an toàn.
   * - Lý do: Đảm bảo không có hồ sơ thiếu dữ liệu SPF, thiếu Phone+Email (CTX-05) hoặc vượt hạn mức
   *          Single Active Case lọt vào hàng đợi phê duyệt của Ban Quản trị.
   * - Cách giải quyết: Kiểm tra validateSpafPayload(strict: true), assertClanSetupDualContact,
   *                   assertEeuProxyEligibility và chuyển trạng thái qua onboardingStateMachineService.transition.
   *
   * @param {import('@prisma/client').Prisma.TransactionClient} tx
   * @param {{ caseRecord: object, user: object, actorId?: string|null }} params
   */
  async submitNopCase(tx, { caseRecord, user, actorId = null }) {
    const prevMeta =
      caseRecord.metadata && typeof caseRecord.metadata === 'object'
        ? caseRecord.metadata
        : {};
    const spaf = prevMeta.spaf;

    const validation = validateSpafPayload(spaf, { strict: true });
    if (!validation.valid) {
      throw createError(
        ONBOARDING_CODES.PROFILE_INCOMPLETE,
        validation.errors[0] || 'Hồ sơ chưa đủ thông tin bắt buộc.',
        { statusCode: 400, details: { errors: validation.errors } }
      );
    }

    await this.assertEeuProxyEligibility(tx, {
      userId: user?.id || caseRecord.user_id,
      contextCode: spaf.context_code,
    });

    this.assertClanSetupDualContact(spaf, {
      phone: user?.phone,
      email: user?.email,
    });

    await this.assertSingleActiveCase(tx, {
      userId: user?.id || caseRecord.user_id,
      phone: spaf.spf?.contact?.phone || user?.phone,
      email: spaf.spf?.contact?.email || user?.email,
      excludeCaseId: caseRecord.id,
    });

    return onboardingStateMachineService.transition(tx, {
      caseRecord,
      toState: 'SUBMITTED',
      actorId: actorId || user?.id || caseRecord.user_id,
    });
  }
}

module.exports = {
  NopStateMachineService,
  nopStateMachineService: new NopStateMachineService(),
};
