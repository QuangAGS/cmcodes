/**
 * ============================================================================
 * PATH        : gia-pha-backend/src/modules/governance/office.service.js
 * DATETIME    : 2026-12-05T23:18:00+07:00
 * VERSION     : 1.0.0-WAVE5-L1
 * DESCRIPTION : Dịch vụ quản lý Chức danh & Nhiệm kỳ (member_offices) — SSOT
 *               thay thế members.role tĩnh. Hỗ trợ bổ nhiệm, cập nhật, thu
 *               hồi chức danh, Dual-Write sang members.role và ghi audit_logs.
 * SSOT        : ARCH-SPEC-RBAC-REBAC-2026-V1.3 (Mục 5, 7.3, 8, 10)
 * CHANGELOGS  :
 *   - [v1.0.6-WAVE5-QX] (2026-12-05): Chuẩn hóa startDate về đầu ngày 00:00:00 khi bổ nhiệm tức thì trong ngày (Tuân thủ Q1-Q4).
 *   - [v1.0.3-WAVE5-QX] (2026-12-05): Chuyển sang prisma.withTransaction({ tenantId, actorId, correlationId }) chuẩn src/lib/prisma.js (Tuân thủ Q1-Q4).
 *   - [v1.0.2-WAVE5-QX] (2026-12-05): Chuẩn hóa (prisma.raw || prisma).$transaction
 *     tương thích Prisma Client Extensions trong src/lib/prisma.js (Tuân thủ Q1-Q4).
 *   - [v1.0.0-WAVE5-L1] (2026-12-05): Tạo mới trong Wave 5.1 (Lát 1).
 * ============================================================================
 */

const crypto = require('crypto');
const prisma = require('../../lib/prisma');
const { createError } = require('../../shared/errors/createError');
const {
  CLAN_WIDE_LEADERS,
  resolveAuthorityContext,
  syncLegacyMemberRoleFromOffices,
} = require('./authority-scope.service');

const ALL_VALID_OFFICES = new Set([
  'TRUONG_HO',
  'TRUONG_TOC',
  'TRUONG_NGANH',
  'TRUONG_CHI',
  'TRUONG_BRANCH',
  'THU_QUY',
  'BIEN_SOAN',
  'QUAN_LY_TU_DUONG',
]);

const BRANCH_REQUIRED_OFFICES = new Set(['TRUONG_NGANH', 'TRUONG_CHI', 'TRUONG_BRANCH']);

/**
 * ----------------------------------------------------------------------------
 * HÀM: listMemberOffices
 * Mục đích: Liệt kê danh sách chức danh trong tenant (có thể lọc theo
 *           member_id, branch_id, status).
 * ----------------------------------------------------------------------------
 */
async function listMemberOffices(tenantId, filters = {}, tx = prisma) {
  const where = {
    tenant_id: tenantId,
    deleted_at: null,
  };
  if (filters.member_id) where.member_id = filters.member_id;
  if (filters.branch_id) where.branch_id = filters.branch_id;
  if (filters.status) where.status = filters.status;
  if (filters.office) where.office = filters.office;

  return tx.member_offices.findMany({
    where,
    include: {
      member: {
        select: { id: true, full_name: true, branch_id: true, generation: true, is_alive: true },
      },
      branch: {
        select: { id: true, name: true },
      },
      appointer: {
        select: { id: true, name: true },
      },
    },
    orderBy: [{ status: 'asc' }, { valid_from: 'desc' }],
  });
}

/**
 * ----------------------------------------------------------------------------
 * HÀM: appointMemberOffice
 * Mục đích: Bổ nhiệm chức danh mới cho thành viên trong tenant.
 * Ràng buộc:
 *   - Chỉ Trưởng họ / Trưởng tộc / SYSTEM_ADMIN được quyền bổ nhiệm.
 *   - Chức danh toàn họ (TRUONG_HO, TRUONG_TOC) tự động đặt branch_id = null.
 *   - Chức danh cấp chi/ngành bắt buộc phải chỉ định branch_id hợp lệ.
 *   - Chạy Dual-Write sang members.role và ghi audit_logs.
 * ----------------------------------------------------------------------------
 */
async function appointMemberOffice(tenantId, actorUserId, payload, correlationId = crypto.randomUUID()) {
  const actorCtx = await resolveAuthorityContext(tenantId, actorUserId);
  if (!actorCtx.isClanLeader) {
    throw createError('ERR_AUTH_FORBIDDEN', 'Chỉ Trưởng họ / Trưởng tộc mới có quyền bổ nhiệm chức danh.');
  }

  const { member_id, office, branch_id, valid_from, valid_to, note } = payload || {};
  if (!member_id || !office || !ALL_VALID_OFFICES.has(office)) {
    throw createError('ERR_VALIDATION_FAILED', 'Thiếu member_id hoặc mã chức danh (office) không hợp lệ.');
  }

  const normalizedBranchId = CLAN_WIDE_LEADERS.has(office) ? null : (branch_id || null);
  if (BRANCH_REQUIRED_OFFICES.has(office) && !normalizedBranchId) {
    throw createError('ERR_VALIDATION_FAILED', `Chức danh ${office} bắt buộc phải gắn với một chi/nhánh (branch_id).`);
  }

  const member = await prisma.members.findFirst({
    where: { id: member_id, tenant_id: tenantId, deleted_at: null },
    select: { id: true, full_name: true },
  });
  if (!member) {
    throw createError('ERR_COMMON_NOT_FOUND', 'Không tìm thấy thành viên được bổ nhiệm trong dòng họ.');
  }

  if (normalizedBranchId) {
    const branch = await prisma.branches.findFirst({
      where: { id: normalizedBranchId, tenant_id: tenantId, deleted_at: null },
      select: { id: true },
    });
    if (!branch) {
      throw createError('ERR_COMMON_NOT_FOUND', 'Không tìm thấy chi/nhánh (branch_id) trong dòng họ.');
    }
  }

  const startDate = valid_from ? new Date(valid_from) : new Date();
  if (!valid_from) startDate.setHours(0, 0, 0, 0);
  const endDate = valid_to ? new Date(valid_to) : null;

  return prisma.withTransaction({ tenantId, actorId: actorUserId, correlationId }, async (tx) => {
    // Chặn trùng chức danh đang HIEU_LUC trên cùng (member_id, office, branch_id)
    const duplicate = await tx.member_offices.findFirst({
      where: {
        tenant_id: tenantId,
        member_id,
        office,
        branch_id: normalizedBranchId,
        status: 'HIEU_LUC',
        deleted_at: null,
      },
    });
    if (duplicate) {
      throw createError('ERR_VALIDATION_FAILED', 'Thành viên này đang giữ chức danh tương ứng và còn hiệu lực.');
    }

    const created = await tx.member_offices.create({
      data: {
        tenant_id: tenantId,
        member_id,
        office,
        branch_id: normalizedBranchId,
        status: 'HIEU_LUC',
        valid_from: startDate,
        valid_to: endDate,
        appointed_by: actorUserId,
        changed_by: actorUserId,
        note: note || null,
      },
    });

    await syncLegacyMemberRoleFromOffices(tenantId, member_id, tx);

    await tx.audit_logs.create({
      data: {
        table_name: 'member_offices',
        record_id: created.id,
        action: 'THEM_MOI',
        tenant_id: tenantId,
        new_data: created,
        change_reason: `Bổ nhiệm chức danh ${office} cho ${member.full_name}`,
        changed_by: actorUserId,
        correlation_id: correlationId,
      },
    });

    return created;
  });
}

/**
 * ----------------------------------------------------------------------------
 * HÀM: revokeMemberOffice
 * Mục đích: Thu hồi hoặc kết thúc nhiệm kỳ chức danh (THU_HOI / HET_NHIEM),
 *           cập nhật Dual-Write sang members.role và ghi audit_logs.
 * ----------------------------------------------------------------------------
 */
async function revokeMemberOffice(tenantId, actorUserId, officeId, options = {}, correlationId = crypto.randomUUID()) {
  const actorCtx = await resolveAuthorityContext(tenantId, actorUserId);
  if (!actorCtx.isClanLeader) {
    throw createError('ERR_AUTH_FORBIDDEN', 'Chỉ Trưởng họ / Trưởng tộc mới có quyền thu hồi chức danh.');
  }

  const existing = await prisma.member_offices.findFirst({
    where: { id: officeId, tenant_id: tenantId, deleted_at: null },
  });
  if (!existing) {
    throw createError('ERR_COMMON_NOT_FOUND', 'Không tìm thấy bản ghi chức danh.');
  }

  const nextStatus = options.status === 'HET_NHIEM' ? 'HET_NHIEM' : 'THU_HOI';
  const endDate = options.valid_to ? new Date(options.valid_to) : new Date();

  return prisma.withTransaction({ tenantId, actorId: actorUserId, correlationId }, async (tx) => {
    const updated = await tx.member_offices.update({
      where: { id: officeId },
      data: {
        status: nextStatus,
        valid_to: endDate,
        note: options.note ? `${existing.note ? existing.note + ' | ' : ''}${options.note}` : existing.note,
        changed_by: actorUserId,
      },
    });

    await syncLegacyMemberRoleFromOffices(tenantId, existing.member_id, tx);

    await tx.audit_logs.create({
      data: {
        table_name: 'member_offices',
        record_id: updated.id,
        action: 'CAP_NHAT',
        tenant_id: tenantId,
        old_data: existing,
        new_data: updated,
        change_reason: options.note || `Chuyển trạng thái chức danh sang ${nextStatus}`,
        changed_by: actorUserId,
        correlation_id: correlationId,
      },
    });

    return updated;
  });
}

module.exports = {
  ALL_VALID_OFFICES,
  listMemberOffices,
  appointMemberOffice,
  revokeMemberOffice,
};
