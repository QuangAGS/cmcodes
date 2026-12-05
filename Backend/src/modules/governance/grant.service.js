/**
 * ============================================================================
 * PATH        : gia-pha-backend/src/modules/governance/grant.service.js
 * DATETIME    : 2026-12-05T23:05:00+07:00
 * VERSION     : 1.0.1-WAVE5-L1
 * DESCRIPTION : Dịch vụ quản lý Ủy quyền Đa miền (profile_edit_grants) &
 *               Tự động khởi tạo Nguồn sử liệu (sources: DELEGATED_INFORMANT)
 *               cho người được ủy quyền không chức danh (MX) theo FTDI v1.0.5.
 * SSOT        : ARCH-SPEC-RBAC-REBAC-2026-V1.3 (Mục 6.3, 7.2, 7.3) |
 *               FTDI-PRACTICAL-SPEC-1.0.5 (Mục 6.3, 8.1)
 * CHANGELOGS  :
 *   - [v1.0.4-WAVE5-QX] (2026-12-05): Chuẩn hóa grantee_member_id XOR grantee_user_id
 *     thỏa mãn ràng buộc chk_peg_grantee_xor của PostgreSQL (Tuân thủ Q1-Q4).
 *   - [v1.0.3-WAVE5-QX] (2026-12-05): Chuyển sang prisma.withTransaction({ tenantId, actorId, correlationId }) chuẩn src/lib/prisma.js (Tuân thủ Q1-Q4).
 *   - [v1.0.2-WAVE5-QX] (2026-12-05): Chuẩn hóa (prisma.raw || prisma).$transaction
 *     tương thích Prisma Client Extensions trong src/lib/prisma.js (Tuân thủ Q1-Q4).
 *   - [v1.0.1-WAVE5-L1] (2026-12-05): Fix cú pháp dấu nháy dòng 144 & ghi bằng heredoc.
 *   - [v1.0.0-WAVE5-L1] (2026-12-05): Tạo mới trong Wave 5.1 (Lát 1).
 * ============================================================================
 */

const crypto = require('crypto');
const prisma = require('../../lib/prisma');
const { createError } = require('../../shared/errors/createError');
const { resolveAuthorityContext } = require('./authority-scope.service');

const VALID_GRANT_SCOPES = new Set([
  'PROFILE',
  'BRANCH_PROFILE',
  'SUBTREE_EXPAND',
  'UNANCHORED_5L',
  'FUND_MANAGE',
  'ASSET_WORSHIP_MANAGE',
  'EVENT_MANAGE',
]);

// Các scope khai báo phả hệ cho MX bắt buộc tự sinh/gắn Source (DELEGATED_INFORMANT)
const LINEAGE_DELEGATION_SCOPES = new Set(['SUBTREE_EXPAND', 'UNANCHORED_5L']);

/**
 * ----------------------------------------------------------------------------
 * HÀM NỘI BỘ: ensureDelegatedInformantSource
 * Mục đích  : Tự động tạo mới (hoặc tái sử dụng) bản ghi trong bảng `sources`
 *             với source_type = 'DELEGATED_INFORMANT' đại diện cho người được
 *             ủy quyền MX để truy nguyên Citation tại MFO Gate 2 (FTDI v1.0.5).
 * ----------------------------------------------------------------------------
 */
async function ensureDelegatedInformantSource(tx, {
  tenantId,
  granteeName,
  granteeUserId,
  sourceTitle,
  sourceDescription,
  existingSourceId,
}) {
  if (existingSourceId) {
    const found = await tx.sources.findFirst({
      where: { id: existingSourceId, tenant_id: tenantId },
    });
    if (found) return found;
  }

  const title =
    (sourceTitle && String(sourceTitle).trim()) ||
    `Khai báo ủy quyền của ${granteeName || 'Thành viên được ủy quyền (MX)'}`;

  return tx.sources.create({
    data: {
      tenant_id: tenantId,
      title: title.slice(0, 500),
      source_type: 'DELEGATED_INFORMANT',
      description:
        sourceDescription ||
        'Nguồn sử liệu tự động khởi tạo từ ủy quyền khai báo phả hệ (ARCH-SPEC V1.3 / FTDI v1.0.5).',
      created_by: granteeUserId || null,
    },
  });
}

/**
 * ----------------------------------------------------------------------------
 * HÀM: listProfileGrants
 * Mục đích: Liệt kê danh sách ủy quyền trong tenant (lọc theo grantee, scope, status).
 * ----------------------------------------------------------------------------
 */
async function listProfileGrants(tenantId, filters = {}, tx = prisma) {
  const where = {
    tenant_id: tenantId,
    deleted_at: null,
  };
  if (filters.grantee_user_id) where.grantee_user_id = filters.grantee_user_id;
  if (filters.grantee_member_id) where.grantee_member_id = filters.grantee_member_id;
  if (filters.scope) where.scope = filters.scope;
  if (filters.status) where.status = filters.status;

  return tx.profile_edit_grants.findMany({
    where,
    include: {
      targetMember: { select: { id: true, full_name: true, generation: true } },
      targetBranch: { select: { id: true, name: true } },
      granteeMember: { select: { id: true, full_name: true } },
      granteeUser: { select: { id: true, name: true, phone: true, email: true } },
      defaultSource: { select: { id: true, title: true, source_type: true } },
    },
    orderBy: { created_at: 'desc' },
  });
}

/**
 * ----------------------------------------------------------------------------
 * HÀM: grantProfileAuthority (Có thể gọi độc lập hoặc nhúng vào transaction RP/OP)
 * Mục đích: Cấp mới hoặc kích hoạt ủy quyền đa miền cho thành viên / MX.
 *           Nếu scope là SUBTREE_EXPAND hoặc UNANCHORED_5L, tự động khởi tạo
 *           Source (DELEGATED_INFORMANT) và gán vào default_source_id.
 * ----------------------------------------------------------------------------
 */
async function grantProfileAuthority(
  tenantId,
  actorUserId,
  payload,
  { tx = null, correlationId = crypto.randomUUID(), skipAuthorityCheck = false } = {}
) {
  if (!skipAuthorityCheck) {
    const actorCtx = await resolveAuthorityContext(tenantId, actorUserId, tx || prisma);
    if (!actorCtx.isClanLeader && !actorCtx.isBranchLeader) {
      throw createError('ERR_AUTH_FORBIDDEN', 'Bạn không có thẩm quyền cấp ủy quyền quản trị.');
    }
  }

  const {
    scope = 'PROFILE',
    target_member_id = null,
    target_branch_id = null,
    grantor_member_id = null,
    grantee_member_id = null,
    grantee_user_id = null,
    quota = 1,
    expires_at = null,
    reason = null,
    source_title = null,
    source_description = null,
    default_source_id = null,
  } = payload || {};

  if (!VALID_GRANT_SCOPES.has(scope)) {
    throw createError('ERR_VALIDATION_FAILED', `Phạm vi ủy quyền không hợp lệ: ${scope}`);
  }

  if (!grantee_member_id && !grantee_user_id) {
    throw createError('ERR_VALIDATION_FAILED', 'Phải chỉ định grantee_member_id hoặc grantee_user_id.');
  }

  if (scope === 'PROFILE' && !target_member_id) {
    throw createError('ERR_VALIDATION_FAILED', 'Grant scope=PROFILE bắt buộc phải có target_member_id.');
  }

  if (scope === 'BRANCH_PROFILE' && !target_branch_id) {
    throw createError('ERR_VALIDATION_FAILED', 'Grant scope=BRANCH_PROFILE bắt buộc phải có target_branch_id.');
  }

  if (scope === 'SUBTREE_EXPAND' && !target_member_id && !target_branch_id) {
    throw createError(
      'ERR_VALIDATION_FAILED',
      'Grant scope=SUBTREE_EXPAND bắt buộc phải gắn điểm neo gốc (target_member_id hoặc target_branch_id).'
    );
  }

  const runInTx = async (db) => {
    let granteeName = null;
    if (grantee_member_id) {
      const gm = await db.members.findFirst({
        where: { id: grantee_member_id, tenant_id: tenantId, deleted_at: null },
        select: { full_name: true },
      });
      granteeName = gm?.full_name || null;
    }
    if (!granteeName && grantee_user_id) {
      const gu = await db.users.findFirst({
        where: { id: grantee_user_id, deleted_at: null },
        select: { name: true, temp_full_name: true },
      });
      granteeName = gu?.temp_full_name || gu?.name || null;
    }

    let resolvedSourceId = default_source_id || null;
    if (LINEAGE_DELEGATION_SCOPES.has(scope)) {
      const sourceRecord = await ensureDelegatedInformantSource(db, {
        tenantId,
        granteeName,
        granteeUserId: grantee_user_id,
        sourceTitle: source_title,
        sourceDescription: source_description,
        existingSourceId: default_source_id,
      });
      resolvedSourceId = sourceRecord.id;
    }

    const normalizedQuota = quota === null || quota === 'UNLIMITED' ? null : Number(quota);
    // Ràng buộc PostgreSQL chk_peg_grantee_xor: chỉ lưu grantee_member_id HOẶC grantee_user_id (XOR)
    const finalGranteeMemberId = grantee_member_id || null;
    const finalGranteeUserId = finalGranteeMemberId ? null : (grantee_user_id || null);
    const finalTargetMemberId = target_member_id || null;
    const finalTargetBranchId = finalTargetMemberId ? null : (target_branch_id || null);

    const created = await db.profile_edit_grants.create({
      data: {
        tenant_id: tenantId,
        target_member_id: finalTargetMemberId,
        target_branch_id: finalTargetBranchId,
        grantor_member_id,
        grantee_member_id: finalGranteeMemberId,
        grantee_user_id: finalGranteeUserId,
        default_source_id: resolvedSourceId,
        scope,
        status: 'HIEU_LUC',
        quota: normalizedQuota,
        used_count: 0,
        expires_at: expires_at ? new Date(expires_at) : null,
        reason: reason || null,
        approved_by: actorUserId,
        decided_at: new Date(),
        changed_by: actorUserId,
      },
      include: {
        defaultSource: { select: { id: true, title: true, source_type: true } },
      },
    });

    await db.audit_logs.create({
      data: {
        table_name: 'profile_edit_grants',
        record_id: created.id,
        action: 'THEM_MOI',
        tenant_id: tenantId,
        new_data: created,
        change_reason: reason || `Cấp ủy quyền ${scope} cho ${granteeName || grantee_user_id}`,
        changed_by: actorUserId,
        correlation_id: correlationId,
      },
    });

    return created;
  };

  return tx ? runInTx(tx) : prisma.withTransaction({ tenantId, actorId: actorUserId, correlationId }, runInTx);
}

/**
 * ----------------------------------------------------------------------------
 * HÀM: revokeProfileGrant
 * Mục đích: Thu hồi ủy quyền (chuyển status -> THU_HOI) và ghi audit_logs.
 * ----------------------------------------------------------------------------
 */
async function revokeProfileGrant(tenantId, actorUserId, grantId, reason = null, correlationId = crypto.randomUUID()) {
  const actorCtx = await resolveAuthorityContext(tenantId, actorUserId);
  if (!actorCtx.isClanLeader && !actorCtx.isBranchLeader) {
    throw createError('ERR_AUTH_FORBIDDEN', 'Bạn không có thẩm quyền thu hồi ủy quyền.');
  }

  const existing = await prisma.profile_edit_grants.findFirst({
    where: { id: grantId, tenant_id: tenantId, deleted_at: null },
  });
  if (!existing) {
    throw createError('ERR_COMMON_NOT_FOUND', 'Không tìm thấy bản ghi ủy quyền.');
  }

  return prisma.withTransaction({ tenantId, actorId: actorUserId, correlationId }, async (tx) => {
    const updated = await tx.profile_edit_grants.update({
      where: { id: grantId },
      data: {
        status: 'THU_HOI',
        reason: reason ? `${existing.reason ? existing.reason + ' | ' : ''}${reason}` : existing.reason,
        changed_by: actorUserId,
      },
    });

    await tx.audit_logs.create({
      data: {
        table_name: 'profile_edit_grants',
        record_id: updated.id,
        action: 'CAP_NHAT',
        tenant_id: tenantId,
        old_data: existing,
        new_data: updated,
        change_reason: reason || 'Thu hồi ủy quyền profile_edit_grants',
        changed_by: actorUserId,
        correlation_id: correlationId,
      },
    });

    return updated;
  });
}

module.exports = {
  VALID_GRANT_SCOPES,
  LINEAGE_DELEGATION_SCOPES,
  ensureDelegatedInformantSource,
  listProfileGrants,
  grantProfileAuthority,
  revokeProfileGrant,
};
