/**
 * ============================================================================
 * PATH        : gia-pha-backend/src/modules/onboarding/onboardingGovernanceSync.helper.js
 * DATETIME    : 2026-12-05T21:15:00+07:00
 * VERSION     : 1.0.0-WAVE5-L1
 * DESCRIPTION : Helper đồng bộ sau khi Admin phê duyệt RP/OP (DA_DUYET):
 *               1. Ghi nhận user_member_links.approved_ep_member_id (EP1/EP2).
 *               2. Nếu Admin cấp quyền ủy quyền (SUBTREE_EXPAND / UNANCHORED_5L)
 *                  cho người khai (MX), tự động gọi grantProfileAuthority() để
 *                  tạo Grant và khởi tạo Source (DELEGATED_INFORMANT).
 * SSOT        : PLAN-MFO-2026-UNIFIED-E2E-IMPL-V2.3-FINAL (Lát 1)
 * CHANGELOGS  :
 *   - [v1.0.0-WAVE5-L1] (2026-12-05): Tạo mới trong Wave 5.1 (Lát 1).
 * ============================================================================
 */

const { grantProfileAuthority } = require('../governance');

async function syncGovernanceOnOnboardingApproved(tx, {
  tenantId,
  userId,
  memberId,
  reviewerUserId,
  caseMetadata = {},
  decisionPayload = {},
  correlationId,
}) {
  if (!tenantId || !userId) return null;

  const resolvedEpId =
    decisionPayload.approved_ep_member_id ||
    decisionPayload.ep2_member_id ||
    decisionPayload.ep1_member_id ||
    caseMetadata.approved_ep_member_id ||
    caseMetadata.ep2_member_id ||
    caseMetadata.ep1_member_id ||
    null;

  if (resolvedEpId) {
    const epValid = await tx.members.findFirst({
      where: { id: resolvedEpId, tenant_id: tenantId, deleted_at: null },
      select: { id: true },
    });

    if (epValid) {
      await tx.user_member_links.updateMany({
        where: {
          tenant_id: tenantId,
          user_id: userId,
          deleted_at: null,
        },
        data: {
          approved_ep_member_id: resolvedEpId,
        },
      });
    }
  }

  const grantSpec = decisionPayload.delegated_grant || caseMetadata.delegated_grant || null;
  let createdGrant = null;

  if (grantSpec && grantSpec.scope) {
    createdGrant = await grantProfileAuthority(
      tenantId,
      reviewerUserId,
      {
        scope: grantSpec.scope,
        target_member_id: grantSpec.target_member_id || resolvedEpId || null,
        target_branch_id: grantSpec.target_branch_id || null,
        grantee_member_id: memberId || null,
        grantee_user_id: userId,
        quota: grantSpec.quota !== undefined ? grantSpec.quota : 1,
        expires_at: grantSpec.expires_at || null,
        reason: grantSpec.reason || 'Cấp quyền ủy quyền khai báo phả hệ khi duyệt RP/OP',
        source_title: grantSpec.source_title || null,
        source_description: grantSpec.source_description || null,
      },
      {
        tx,
        correlationId,
        skipAuthorityCheck: true,
      }
    );
  }

  return {
    approvedEpMemberId: resolvedEpId,
    createdGrant,
  };
}

module.exports = {
  syncGovernanceOnOnboardingApproved,
};
