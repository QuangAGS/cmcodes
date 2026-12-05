/**
 * ============================================================================
 * PATH       : src/modules/membership/membershipLink.service.js
 * DATETIME   : 2026-12-01T22:50:00+07:00
 * VERSION    : 1.1.0-UNIFIED-E2E-V2.1
 * DESCRIPTION:
 * - [AMEND-RP-OP-2026-03-BASELINE v7.0 - Sprint 2 / Task 2.3]
 *   Quản lý ghi nhận & thu hồi liên kết thành viên (user_member_links) và quyền sửa hồ sơ:
 *   + [FUNC-06] upsertLink sử dụng Raw SQL ($queryRaw / $executeRaw) theo cặp (user_id, tenant_id)
 *     để bypass middleware soft-delete của Prisma, tái sử dụng bản ghi đã xóa mềm (tránh P2002).
 *   + [UNIFIED-E2E-V2.1] Bổ sung ghi nhận `source_onboarding_case_id` vào `user_member_links.metadata`
 *     (nguồn chân lý duy nhất trỏ về `onboarding_cases`, tuyệt đối không nhân bản dữ liệu `rap_seed`).
 *   + [FUNC-07] revokeGuardianOnEuClaim thu hồi đồng bộ toàn bộ quyền sửa hồ sơ
 *     (profile_edit_grants -> THU_HOI) và soft-delete CHỈ các liên kết GUARDIAN gắn với
 *     target_member_id khi chính chủ (EU) claim lại node.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-11-19 (1.0.0): Khởi tạo MembershipLinkService.
 * - 2026-12-01 (1.1.0): Hỗ trợ ghi `source_onboarding_case_id` vào `user_member_links.metadata`.
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

const { AppError } = require('../../shared/errors');

class MembershipLinkService {
  /**
   * [FUNC-06] + [UNIFIED-E2E-V2.1] Raw SQL UPSERT trên user_member_links theo (user_id, tenant_id).
   */
  async upsertLink(tx, params) {
    if (!tx) {
      throw new AppError('INTERNAL_ERROR', 'MembershipLinkService.upsertLink requires tx.', {
        statusCode: 500,
      });
    }

    const {
      userId,
      tenantId,
      memberId,
      linkType = 'PRIMARY_PATERNAL',
      roleInTenant = 'USER',
      isDefault = false,
      claimReason = null,
      proposalId = null,
      approvedBy = null,
      sourceOnboardingCaseId = null,
    } = params;

    const metaPatch = sourceOnboardingCaseId
      ? JSON.stringify({ source_onboarding_case_id: sourceOnboardingCaseId })
      : null;

    // Truy vấn trực tiếp không qua soft-delete filter để phát hiện cả bản ghi đã xóa mềm
    const rows = await tx.$queryRaw`
      SELECT id FROM user_member_links
      WHERE user_id = ${userId} AND tenant_id = ${tenantId}
      LIMIT 1
    `;

    if (rows.length > 0) {
      const existingId = rows[0].id;
      await tx.$executeRaw`
        UPDATE user_member_links
        SET member_id = ${memberId},
            link_type = ${linkType}::member_link_type,
            role_in_tenant = ${roleInTenant},
            status = 'DA_DUYET'::user_member_link_status,
            is_default = ${Boolean(isDefault)},
            claim_reason = ${claimReason},
            proposal_id = ${proposalId},
            approved_by = ${approvedBy},
            approved_at = NOW(),
            changed_by = ${approvedBy},
            metadata = CASE
              WHEN ${metaPatch}::jsonb IS NOT NULL
              THEN COALESCE(metadata, '{}'::jsonb) || ${metaPatch}::jsonb
              ELSE metadata
            END,
            deleted_at = NULL,
            updated_at = NOW()
        WHERE id = ${existingId}
      `;
      return { id: existingId, reactivated: true };
    }

    const created = await tx.user_member_links.create({
      data: {
        user_id: userId,
        tenant_id: tenantId,
        member_id: memberId,
        link_type: linkType,
        role_in_tenant: roleInTenant,
        status: 'DA_DUYET',
        is_default: Boolean(isDefault),
        claim_reason: claimReason,
        proposal_id: proposalId,
        approved_by: approvedBy,
        approved_at: new Date(),
        changed_by: approvedBy,
        ...(sourceOnboardingCaseId
          ? { metadata: { source_onboarding_case_id: sourceOnboardingCaseId } }
          : {}),
      },
      select: { id: true },
    });

    return { id: created.id, reactivated: false };
  }

  /**
   * [FUNC-07] Thu hồi quyền Giám hộ / Khai hộ đồng bộ khi chính chủ (EU) Claim lại node.
   */
  async revokeGuardianOnEuClaim(tx, { tenantId, targetMemberId, actorId = null }) {
    if (!tx) {
      throw new AppError(
        'INTERNAL_ERROR',
        'MembershipLinkService.revokeGuardianOnEuClaim requires tx.',
        { statusCode: 500 }
      );
    }

    const now = new Date();

    const revokedGrants = await tx.profile_edit_grants.updateMany({
      where: {
        tenant_id: tenantId,
        target_member_id: targetMemberId,
        status: 'HIEU_LUC',
        deleted_at: null,
      },
      data: {
        status: 'THU_HOI',
        decided_at: now,
        changed_by: actorId,
      },
    });

    const revokedLinks = await tx.user_member_links.updateMany({
      where: {
        tenant_id: tenantId,
        member_id: targetMemberId,
        link_type: 'GUARDIAN',
        deleted_at: null,
      },
      data: {
        status: 'HUY_LIEN_KET',
        deleted_at: now,
        changed_by: actorId,
      },
    });

    return {
      revokedGrantsCount: revokedGrants.count,
      revokedGuardianLinksCount: revokedLinks.count,
    };
  }
}

module.exports = {
  MembershipLinkService,
  membershipLinkService: new MembershipLinkService(),
};
