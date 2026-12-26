/**
 * PATH: src/modules/members/member.service.js
 * DATETIME: 2026-12-25T11:15:57+07:00
 * VERSION: 1.13.0-SYSADMIN-TENANT-OVERRIDE
 * CHANGELOGS:
 * - 2026-12-25T11:15:57+07:00 (1.13.0-SYSADMIN-TENANT-OVERRIDE): Hỗ trợ filters.bypassTenantExtension dùng basePrisma trong getAllMembers khi SYSTEM_ADMIN tra cứu theo tenant_id đích.
 * DESCRIPTION:
 * - [AMEND-RP-OP-2026-02 V1.2] Lát 3/7 Member Service:
 *   + getMemberTreeData: Fail-closed nếu thiếu tenantId (tự nạp từ ALS store).
 *   + Khép kín include lồng: Gắn where { tenant_id, deleted_at: null } ở cấp 1 (marriages_as_*)
 *     và cấp 2 (members_marriages_*_idTomembers).
 *   + buildTreeLogic: Bổ sung lớp khử nhiễm in-memory loại bỏ spouse nếu lệch tenant_id hoặc bị xóa mềm.
 *   + Cung cấp alias getRawMembersForTree trỏ về getMemberTreeData tương thích 100% với controller.
 *   + createFullMember: Ưu tiên activeMemberId, tra cứu link theo activeTenantId.
 * - Tích hợp Dual-write FTDI Bước 3: Đồng bộ quan hệ phụ mẫu vào bảng parentages.
 */

const { prisma, basePrisma, tenantContext } = require('../../lib/prisma.js');
const auditService = require('../../services/audit.service');
const dataIntegrityService = require('../../services/dataIntegrity.service');
const { syncMemberParentages, flushParentageAudit } = require('../genealogy/parentage.mapper.js');

const memberService = {
  /**
   * CREATE FULL MEMBER: Lưu đồng thời vào nhiều bảng (Transaction).
   */
  createFullMember: async (payload, tenantId, actor = null) => {
    const { memberData, currentAddr, biographyData, changed_by, change_reason } = payload;

    return await prisma.$transaction(async (tx) => {
      let curId = null;
      if (currentAddr?.full_address) {
        const addr = await tx.addresses.create({
          data: { ...currentAddr, tenant_id: tenantId, changed_by },
        });
        curId = addr.id;
        await auditService.logAction('THEM_MOI', 'addresses', addr.id, null, addr, changed_by, 'Đi kèm tạo mới thành viên', tenantId);
      }

      const {
        created_by: _ignoreCreatedBy,
        created_by_member_id: _ignoreCreatedByMember,
        changed_by: _ignoreChangedBy,
        tenant_id: _ignoreTenant,
        ...safeMemberData
      } = memberData || {};

      let createdByMemberId =
        payload.created_by_member_id ||
        actor?.activeMemberId ||
        actor?.member_id ||
        null;

      if (changed_by && !createdByMemberId && tenantId) {
        const link = await tx.user_member_links.findFirst({
          where: { user_id: changed_by, tenant_id: tenantId, deleted_at: null },
          select: { member_id: true },
        });
        createdByMemberId = link?.member_id || null;
      }

      const member = await tx.members.create({
        data: {
          ...safeMemberData,
          tenant_id: tenantId,
          current_address_id: curId,
          changed_by,
          created_by: changed_by || null,
          created_by_member_id: createdByMemberId,
        },
      });

      const fatherId = safeMemberData.father_id || null;
      const motherId = safeMemberData.mother_id || null;
      const parentUnionId = safeMemberData.parent_union_id || null;
      const childType = safeMemberData.child_type || 'CON_DE';

      if (fatherId || motherId) {
        const auditQueue = [];
        await syncMemberParentages(tx, {
          tenantId,
          childId: member.id,
          fatherId,
          motherId,
          unionId: parentUnionId,
          childType,
          actorId: changed_by,
          correlationId: payload.correlationId || null,
          isNewChild: true,
          auditQueue,
          ticketId: 'OP_MEMBER_CREATE',
        });
        await flushParentageAudit(tx, auditQueue);
      }

      if (biographyData) {
        const bio = await tx.biographies.create({
          data: { ...biographyData, member_id: member.id, tenant_id: tenantId, changed_by },
        });
        await auditService.logAction('THEM_MOI', 'biographies', bio.id, null, bio, changed_by, 'Đi kèm tạo mới thành viên', tenantId);
      }

      await auditService.logAction('THEM_MOI', 'members', member.id, null, member, changed_by, change_reason, tenantId);

      return member;
    });
  },

  // =========================================================================
  // KHỐI TIẾN TRÌNH: KIỂM TRA SỨC KHỎE DỮ LIỆU & DỰNG CÂY
  // =========================================================================

  getMemberTreeData: async (branchId, tenantId = null) => {
    const store = tenantContext && typeof tenantContext.getStore === 'function' ? tenantContext.getStore() : null;
    const effectiveTenantId = tenantId || store?.activeTenantId || store?.tenantId || null;

    if (!effectiveTenantId) {
      const err = new Error('getMemberTreeData yêu cầu tenantId hợp lệ (fail-closed).');
      err.statusCode = 400;
      err.code = 'TENANT_REQUIRED';
      throw err;
    }

    const where = { 
      branch_id: branchId,
      tenant_id: effectiveTenantId,
      deleted_at: null,
    };

    const marriageWhere = {
      tenant_id: effectiveTenantId,
      deleted_at: null,
    };

    const spouseWhere = {
      tenant_id: effectiveTenantId,
      deleted_at: null,
    };

    // AMEND-02 V1.2: Lọc tường minh tenant_id và deleted_at ở cấp 1 (marriages) và cấp 2 (spouse)
    const all = await prisma.members.findMany({
      where,
      include: {
        marriages_as_husband: { 
          where: marriageWhere,
          include: {
            members_marriages_wife_idTomembers: {
              where: spouseWhere,
            },
          },
        },
        marriages_as_wife: { 
          where: marriageWhere,
          include: {
            members_marriages_husband_idTomembers: {
              where: spouseWhere,
            },
          },
        },
      },
    });

    let changed = true;
    while (changed) {
      changed = false;
      all.forEach(m => {
        const parent = all.find(p => p.id === m.father_id || p.id === m.mother_id);
        if (parent && m.generation === null && parent.generation !== null) {
          m.generation = parent.generation + 1;
          changed = true;
        }
      });
    }

    const healthIssues = dataIntegrityService.checkBranchHealth(all);
    const tree = memberService.buildTreeLogic(all, effectiveTenantId);

    return {
      tree,
      healthIssues,
      stats: {
        totalMembers: all.length,
        issueCount: healthIssues.length
      }
    };
  },

  getRawMembersForTree: async (branchId, tenantId = null) => {
    return memberService.getMemberTreeData(branchId, tenantId);
  },

  buildTreeLogic: (members, tenantId = null) => {
    if (members.length === 0) return [];
    
    const sortedMembers = [...members].sort((a, b) => (a.generation || 0) - (b.generation || 0));
    const map = {};
    
    sortedMembers.forEach(m => { 
      map[m.id] = { ...m, children: [], partners: [] }; 
    });

    sortedMembers.forEach(m => {
      const marriages = [...(m.marriages_as_husband || []), ...(m.marriages_as_wife || [])];
      marriages.forEach(rel => {
        let spouse = rel.members_marriages_wife_idTomembers || rel.members_marriages_husband_idTomembers;
        // BẢO VỆ ĐA TẦNG IN-MEMORY LÁT 3: Loại bỏ đối tác nếu lệch tenant_id hoặc bị xóa mềm
        if (spouse && (spouse.deleted_at || (tenantId && spouse.tenant_id && spouse.tenant_id !== tenantId))) {
          spouse = null;
        }
        if (spouse || rel.spouse_name_literal) {
          map[m.id].partners.push({ 
            id: spouse?.id || null, 
            full_name: rel.spouse_name_literal || spouse?.full_name,
            relation_type: rel.relation_type
          });
        }
      });
    });

    const roots = [];
    sortedMembers.forEach(m => {
      const pId = m.father_id || m.mother_id;
      if (pId && map[pId]) {
        map[pId].children.push(map[m.id]);
      } else {
        roots.push(map[m.id]);
      }
    });

    return roots;
  },

  getAllMembers(tenantId, filters = {}) {
    if (!tenantId) {
      const err = new Error('Thiếu tenantId.');
      err.statusCode = 400;
      err.code = 'VALIDATION_ERROR';
      err.isOperational = true;
      throw err;
    }

    const where = {
      tenant_id: tenantId,
      deleted_at: null,
    };

    const includePending =
      filters.includePending === true ||
      filters.includePending === 'true' ||
      filters.includePending === '1';

    const status = filters.status ? String(filters.status).toUpperCase() : null;

    if (includePending || status === 'ALL') {
      // no status filter
    } else if (status) {
      where.status = status;
    } else {
      where.status = 'CHINH_THUC';
    }

    const q = String(filters.q || '').trim();
    if (q.length >= 2) {
      where.OR = [
        { full_name: { contains: q, mode: 'insensitive' } },
        { alias: { contains: q, mode: 'insensitive' } },
      ];
    }

    if (filters.is_clan === 'true' || filters.is_clan === true) {
      where.is_clan = true;
    } else if (filters.is_clan === 'false' || filters.is_clan === false) {
      where.is_clan = false;
    }

    if (filters.gender) {
      const g = String(filters.gender).toUpperCase();
      if (g === 'NAM' || g === 'NU' || g === 'KHAC') where.gender = g;
    }

    if (filters.is_alive === 'true' || filters.is_alive === true) where.is_alive = true;
    if (filters.is_alive === 'false' || filters.is_alive === false) where.is_alive = false;

    let take = Number(filters.limit);
    if (!Number.isInteger(take) || take < 1) take = 20;
    if (take > 50) take = 50;

    const db = filters.bypassTenantExtension && basePrisma ? basePrisma : prisma;
    return db.members.findMany({
      where,
      orderBy: [{ full_name: 'asc' }],
      take,
    });
  },

  getMemberById: async (id, tenantId) => {
    const where = { id, deleted_at: null };
    if (tenantId) where.tenant_id = tenantId;

    const member = await prisma.members.findFirst({ where });
    if (!member) {
      const err = new Error('Không tìm thấy thành viên.');
      err.statusCode = 404;
      err.code = 'MEMBER_NOT_FOUND';
      throw err;
    }
    return member;
  },

  updateFullMember: async (id, body, tenantId) => {
    const existing = await memberService.getMemberById(id, tenantId);

    const allowed = [
      'full_name',
      'alias',
      'gender',
      'is_alive',
      'birth_year',
      'birth_month',
      'birth_day',
      'is_birth_lunar',
      'birth_note',
      'generation',
      'note',
      'phone_number',
      'email',
      'child_type',
      'role',
    ];

    const data = {};
    for (const key of allowed) {
      if (Object.prototype.hasOwnProperty.call(body, key)) {
        data[key] = body[key];
      }
    }

    for (const numKey of ['birth_year', 'birth_month', 'birth_day', 'generation']) {
      if (data[numKey] === '' || data[numKey] === undefined) {
        // không đụng nếu client không gửi
      } else if (data[numKey] === null) {
        data[numKey] = null;
      } else if (typeof data[numKey] === 'string' && data[numKey].trim() === '') {
        data[numKey] = null;
      } else if (data[numKey] != null) {
        const n = Number(data[numKey]);
        data[numKey] = Number.isFinite(n) ? n : null;
      }
    }

    if (typeof data.is_alive === 'string') {
      data.is_alive = data.is_alive === 'true' || data.is_alive === '1';
    }

    if (Object.keys(data).length === 0) {
      return existing;
    }

    if (body.changed_by) {
      data.changed_by = body.changed_by;
    }

    data.updated_at = new Date();

    const result = await prisma.members.updateMany({
      where: {
        id: existing.id,
        tenant_id: tenantId || existing.tenant_id,
        deleted_at: null,
      },
      data,
    });

    if (result.count !== 1) {
      const err = new Error('Không cập nhật được thành viên.');
      err.statusCode = 404;
      err.code = 'MEMBER_NOT_FOUND';
      throw err;
    }

    return memberService.getMemberById(existing.id, tenantId || existing.tenant_id);
  },

  /**
   * Gỡ liên kết tài khoản người dùng (EEU) khỏi hồ sơ thành viên.
   * - Yêu cầu reason >= 15 ký tự.
   * - Chặn gỡ nếu là CLAN_ADMIN duy nhất của tenant (400 CANNOT_UNLINK_SOLE_ADMIN).
   * - Bọc toàn bộ trong 1 DB Transaction.
   */
  unlinkUserFromMember: async ({ memberId, tenantId, adminUserId, reason, correlationId = null }) => {
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 15) {
      const err = new Error('Lý do gỡ liên kết tài khoản bắt buộc phải có ít nhất 15 ký tự.');
      err.statusCode = 400;
      err.code = 'REASON_TOO_SHORT';
      throw err;
    }

    return await prisma.$transaction(async (tx) => {
      const member = await tx.members.findFirst({
        where: { id: memberId, tenant_id: tenantId, deleted_at: null },
        select: { id: true, full_name: true, tenant_id: true },
      });
      if (!member) {
        const err = new Error('Không tìm thấy thành viên.');
        err.statusCode = 404;
        err.code = 'MEMBER_NOT_FOUND';
        throw err;
      }

      const activeLink = await tx.user_member_links.findFirst({
        where: {
          member_id: memberId,
          tenant_id: tenantId,
          status: 'DA_DUYET',
          deleted_at: null,
        },
      });
      if (!activeLink) {
        const err = new Error('Thành viên này hiện chưa gắn tài khoản người dùng nào.');
        err.statusCode = 400;
        err.code = 'NO_USER_LINKED';
        throw err;
      }

      // Chặn gỡ CLAN_ADMIN duy nhất của tenant
      const linkRole = String(activeLink.role || '').toUpperCase();
      if (linkRole === 'CLAN_ADMIN') {
        const otherAdminCount = await tx.user_member_links.count({
          where: {
            tenant_id: tenantId,
            role: 'CLAN_ADMIN',
            status: 'DA_DUYET',
            deleted_at: null,
            NOT: { id: activeLink.id },
          },
        });
        if (otherAdminCount === 0) {
          const err = new Error('Không thể gỡ liên kết của Quản trị viên dòng họ (CLAN_ADMIN) duy nhất.');
          err.statusCode = 400;
          err.code = 'CANNOT_UNLINK_SOLE_ADMIN';
          throw err;
        }
      }

      const now = new Date();
      const updatedLink = await tx.user_member_links.update({
        where: { id: activeLink.id },
        data: {
          status: 'HUY',
          deleted_at: now,
          changed_by: adminUserId || null,
        },
      });

      if (activeLink.is_default) {
        await tx.users.updateMany({
          where: { id: activeLink.user_id, member_id: memberId },
          data: { member_id: null },
        });
      }

      await auditService.logAction(
        'UNLINK_USER',
        'user_member_links',
        activeLink.id,
        activeLink,
        updatedLink,
        adminUserId || null,
        cleanReason,
        tenantId,
        correlationId
      );

      return {
        memberId,
        unlinkedUserId: activeLink.user_id,
        unlinkedAt: now.toISOString(),
        notice: 'Tài khoản của bạn đã được gỡ khỏi hồ sơ thành viên. Vui lòng liên hệ Ban Quản trị.',
      };
    });
  },

  getMemberNames: async (tenantId, ids) => {
    const list = [...new Set((ids || []).map((id) => String(id || '').trim()).filter(Boolean))].slice(0, 40);
    if (!tenantId || list.length === 0) return [];
    const rows = await prisma.members.findMany({
      where: { tenant_id: tenantId, deleted_at: null, id: { in: list } },
      select: { id: true, full_name: true },
    });
    return rows;
  },
};

module.exports = memberService;
