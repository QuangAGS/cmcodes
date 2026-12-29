/**
 * ============================================================================
 * PATH        : gia-pha-backend/src/modules/governance/authority-scope.service.js
 * DATETIME    : 2026-12-05T23:18:00+07:00
 * VERSION     : 1.0.1-WAVE5-L0
 * DESCRIPTION : Bộ máy giải quyền 4 tầng (RBAC + ReBAC), tính toán phạm vi
 *               dữ liệu AllowedScope(EU), xác định 5 ngữ cảnh khởi tạo Canvas
 *               MFO, kiểm soát Bypass Gate 1 (LƯU-01), kế thừa quyền khi qua
 *               đời (is_alive = false) và Dual-Write member_offices <-> members.role.
 * SSOT        : ARCH-SPEC-RBAC-REBAC-2026-V1.3 | FTDI-PRACTICAL-SPEC-1.0.5 |
 *               PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.3
 * CHANGELOGS  :
 *   - [v1.0.8-PHASE0-S01-ALS] (2026-12-29): Phase 0 blocker patch (CODE-GAP-05): khôi phục withActiveTenantContext (mẫu 0c55257) quanh các truy vấn STRICT_TENANT_MODELS (member_offices, branches, profile_edit_grants) trong resolveAuthorityContext; chỉ thiết lập lại ALS khi store hiện tại thiếu hoặc khác tenant, giữ nguyên activeMemberId/activeLinkStatus của request (Tuân thủ S0.1, Fail-Closed, QX Q1-Q4).
 *   - [v1.0.6-WAVE5-QX] (2026-12-05): So sánh valid_from <= endOfToday để nhận diện nhiệm kỳ bổ nhiệm ngay trong ngày (Tuân thủ Q1-Q4).
 *   - [v1.0.5-WAVE5-QX] (2026-12-05): Trả kèm multi_cluster_grant trong mode ANCHORED_SUBTREE khi MX sở hữu đồng thời SUBTREE_EXPAND và UNANCHORED_5L (Tuân thủ Q1-Q4).
 *   - [v1.0.1-WAVE5-L0] (2026-12-05): Khởi tạo tập trung tại src/modules/governance/.
 *     Không làm thay đổi các file middleware/service hiện hữu (Q2-Bảo tồn).
 * ============================================================================
 */

const prisma = require('../../lib/prisma');
const { tenantContext, runWithTenantContext } = prisma;

// [S0.1] Bảo toàn ALS tenant context trước truy vấn STRICT_TENANT_MODELS (mẫu 0c55257).
function withActiveTenantContext(tenantId, userId, fn) {
  if (!tenantId || typeof runWithTenantContext !== 'function') {
    return fn();
  }
  const current = tenantContext && typeof tenantContext.getStore === 'function'
    ? tenantContext.getStore()
    : null;
  const currentTid = current && (current.activeTenantId || current.tenantId);
  if (currentTid && currentTid === tenantId) {
    return fn();
  }
  return runWithTenantContext(
    { tenantId, activeTenantId: tenantId, userId: userId || null, allowUnscoped: false },
    fn
  );
}

/**
 * Danh sách mã chức danh cấp Toàn họ (branch_id = NULL trong member_offices)
 */
const CLAN_WIDE_LEADERS = new Set(['TRUONG_HO', 'TRUONG_TOC']);

/**
 * Danh sách mã chức danh cấp Chi / Ngành (gắn với branch_id trong member_offices)
 */
const BRANCH_LEADERS = new Set(['TRUONG_NGANH', 'TRUONG_CHI', 'TRUONG_BRANCH']);

/**
 * ----------------------------------------------------------------------------
 * HÀM NỘI BỘ: expandBranchSubtrees
 * Mục đích  : Duyệt đồ thị cây nhánh trên RAM từ mảng branches của tenant để
 *             mở rộng đệ quy toàn bộ các chi con / phái con thuộc nhánh quản lý.
 * Lý do     : Trưởng ngành / Trưởng chi có thẩm quyền trên nhánh của mình và
 *             mọi chi trực thuộc bên dưới theo branches.parent_id.
 * ----------------------------------------------------------------------------
 * @param {Array<{id: string, parent_id: string|null}>} allBranches
 * @param {string[]} rootBranchIds
 * @returns {string[]}
 */
function expandBranchSubtrees(allBranches, rootBranchIds) {
  const childrenMap = new Map();
  for (const b of allBranches) {
    if (!b.parent_id) continue;
    if (!childrenMap.has(b.parent_id)) childrenMap.set(b.parent_id, []);
    childrenMap.get(b.parent_id).push(b.id);
  }

  const visited = new Set();
  const queue = [...rootBranchIds.filter(Boolean)];

  while (queue.length > 0) {
    const currentId = queue.shift();
    if (visited.has(currentId)) continue;
    visited.add(currentId);

    const kids = childrenMap.get(currentId) || [];
    for (const kidId of kids) {
      if (!visited.has(kidId)) queue.push(kidId);
    }
  }

  return Array.from(visited);
}

/**
 * ----------------------------------------------------------------------------
 * HÀM CHÍNH (TẦNG 1 -> TẦNG 4): resolveAuthorityContext
 * Mục đích  : Giải mã toàn bộ ngữ cảnh quyền hạn 4 tầng của một User trong một
 *             Tenant tại thời điểm hiện tại.
 * Chi tiết  :
 *   - Tầng 1: Kiểm tra users.role (SYSTEM_ADMIN) & tư cách user_member_links
 *             (status = DA_DUYET, lấy member_id và approved_ep_member_id).
 *   - Tầng 2: Truy vấn member_offices đang HIEU_LUC trong nhiệm kỳ
 *             (valid_from <= today <= COALESCE(valid_to, +inf)), mở rộng chi con.
 *   - Tầng 3: Truy vấn profile_edit_grants đang HIEU_LUC, chưa hết hạn và còn
 *             quota (quota === null || used_count < quota).
 *   - Tầng 4: Tổng hợp cờ vai trò nghiệp vụ (isClanLeader, isBranchLeader,
 *             isTreasurer, isCompiler, isWorshipManager) & grant chuyên biệt.
 * ----------------------------------------------------------------------------
 * @param {string} tenantId
 * @param {string} userId
 * @param {object} [tx=prisma]
 * @returns {Promise<object>}
 */
async function resolveAuthorityContext(tenantId, userId, tx = prisma) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);

  // TẦNG 1: TƯ CÁCH DÒNG HỌ (user_member_links) & SYSTEM_ADMIN
  const [user, memberLink] = await Promise.all([
    tx.users.findFirst({
      where: { id: userId, deleted_at: null },
      select: { id: true, role: true, status: true },
    }),
    tx.user_member_links.findFirst({
      where: {
        tenant_id: tenantId,
        user_id: userId,
        deleted_at: null,
      },
      include: {
        member: {
          select: {
            id: true,
            full_name: true,
            branch_id: true,
            generation: true,
            status: true,
            is_alive: true,
            created_by_member_id: true,
          },
        },
        approved_ep_member: {
          select: {
            id: true,
            full_name: true,
            branch_id: true,
            generation: true,
            status: true,
          },
        },
      },
    }),
  ]);

  const isSystemAdmin = user?.role === 'SYSTEM_ADMIN';
  const memberId = memberLink?.member_id || null;
  const isApprovedMember = memberLink?.status === 'DA_DUYET' && Boolean(memberId);

  // TẦNG 2: CHỨC DANH ĐƯƠNG NHIỆM (member_offices) + MỞ RỘNG CHI CON ĐỆ QUY
  const activeOffices = memberId
    ? await withActiveTenantContext(tenantId, userId, () => tx.member_offices.findMany({
        where: {
          tenant_id: tenantId,
          member_id: memberId,
          status: 'HIEU_LUC',
          deleted_at: null,
          valid_from: { lte: endOfToday },
          OR: [{ valid_to: null }, { valid_to: { gte: today } }],
        },
      }))
    : [];

  const officeCodes = new Set(activeOffices.map((o) => o.office));
  const isClanLeader =
    isSystemAdmin ||
    activeOffices.some((o) => CLAN_WIDE_LEADERS.has(o.office));

  const directLeaderBranchIds = activeOffices
    .filter((o) => BRANCH_LEADERS.has(o.office) && o.branch_id)
    .map((o) => o.branch_id);

  let managedBranchIds = [];
  let allBranches = [];

  if (isClanLeader || directLeaderBranchIds.length > 0) {
    allBranches = await withActiveTenantContext(tenantId, userId, () => tx.branches.findMany({
      where: { tenant_id: tenantId, deleted_at: null },
      select: {
        id: true,
        parent_id: true,
        origin_member_id: true,
        max_generation_span: true,
      },
    }));

    if (isClanLeader) {
      managedBranchIds = allBranches.map((b) => b.id);
    } else {
      managedBranchIds = expandBranchSubtrees(allBranches, directLeaderBranchIds);
    }
  }

  // TẦNG 3: ỦY QUYỀN ĐỘNG (profile_edit_grants) & NGUỒN SỬ LIỆU MX
  const now = new Date();
  const activeGrants = await withActiveTenantContext(tenantId, userId, () => tx.profile_edit_grants.findMany({
    where: {
      tenant_id: tenantId,
      status: 'HIEU_LUC',
      deleted_at: null,
      AND: [
        {
          OR: [
            { grantee_user_id: userId },
            ...(memberId ? [{ grantee_member_id: memberId }] : []),
          ],
        },
        {
          OR: [{ expires_at: null }, { expires_at: { gt: now } }],
        },
      ],
    },
    include: {
      targetMember: {
        select: { id: true, full_name: true, generation: true, branch_id: true },
      },
      targetBranch: {
        select: { id: true, name: true, origin_member_id: true, max_generation_span: true },
      },
    },
    orderBy: { created_at: 'desc' },
  }));

  // Lọc các grant còn quota sử dụng (quota === null nghĩa là không giới hạn)
  const usableGrants = activeGrants.filter(
    (g) => g.quota === null || g.used_count < g.quota
  );

  // TẦNG 4: TỔNG HỢP QUYỀN & PHẠM VI DỮ LIỆU
  const isBranchLeader = directLeaderBranchIds.length > 0;
  const isTreasurer =
    officeCodes.has('THU_QUY') ||
    usableGrants.some((g) => g.scope === 'FUND_MANAGE');
  const isCompiler = officeCodes.has('BIEN_SOAN');
  const isWorshipManager =
    officeCodes.has('QUAN_LY_TU_DUONG') ||
    usableGrants.some((g) => g.scope === 'ASSET_WORSHIP_MANAGE');

  const subtreeGrant = usableGrants.find((g) => g.scope === 'SUBTREE_EXPAND') || null;
  const multiClusterGrant = usableGrants.find((g) => g.scope === 'UNANCHORED_5L') || null;

  return {
    tenantId,
    userId,
    memberId,
    isSystemAdmin,
    isApprovedMember,
    member: memberLink?.member || null,
    approvedEpMember: memberLink?.approved_ep_member || null,
    linkMetadata: memberLink?.metadata || {},

    activeOffices,
    officeCodes: Array.from(officeCodes),
    isClanLeader,
    isBranchLeader,
    isTreasurer,
    isCompiler,
    isWorshipManager,
    directLeaderBranchIds,
    managedBranchIds,
    allBranches,

    activeGrants,
    usableGrants,
    subtreeGrant,
    multiClusterGrant,
  };
}

/**
 * ----------------------------------------------------------------------------
 * HÀM PHẠM VI DỮ LIỆU: buildMemberSearchScopeWhere
 * Mục đích  : Sinh điều kiện lọc Prisma `where` tương ứng với AllowedScope(EU)
 *             để khóa chặt kết quả tìm kiếm/chọn thành viên của EU trong đúng
 *             phạm vi đăng ký và sở hữu (QA-E2E-01).
 * ----------------------------------------------------------------------------
 * @param {string} tenantId
 * @param {string} userId
 * @param {object} [tx=prisma]
 * @returns {Promise<object>}
 */
async function buildMemberSearchScopeWhere(tenantId, userId, tx = prisma) {
  const ctx = await resolveAuthorityContext(tenantId, userId, tx);

  if (ctx.isClanLeader || ctx.isCompiler) {
    return { tenant_id: tenantId, deleted_at: null };
  }

  const orConditions = [];

  if (ctx.memberId) {
    orConditions.push({ id: ctx.memberId });
    orConditions.push({ created_by_member_id: ctx.memberId });
  }

  if (ctx.approvedEpMember?.id) {
    orConditions.push({ id: ctx.approvedEpMember.id });
  }

  if (ctx.managedBranchIds.length > 0) {
    orConditions.push({ branch_id: { in: ctx.managedBranchIds } });
  }

  const grantedMemberIds = ctx.usableGrants
    .map((g) => g.target_member_id)
    .filter(Boolean);
  if (grantedMemberIds.length > 0) {
    orConditions.push({ id: { in: grantedMemberIds } });
  }

  const grantedBranchIds = ctx.usableGrants
    .map((g) => g.target_branch_id)
    .filter(Boolean);
  if (grantedBranchIds.length > 0) {
    orConditions.push({ branch_id: { in: grantedBranchIds } });
  }

  if (orConditions.length === 0) {
    return { tenant_id: tenantId, id: '__NONE__' };
  }

  return {
    tenant_id: tenantId,
    deleted_at: null,
    OR: orConditions,
  };
}

/**
 * ----------------------------------------------------------------------------
 * HÀM KIỂM TRA QUYỀN SỬA BẢN GHI: canEditMemberRecord
 * Mục đích  : Xác định user có quyền chỉnh sửa thông tin của targetMemberId
 *             hay không. Khóa cứng bản ghi gốc của EP nếu EU không phải người
 *             tạo hoặc không được cấp grant trực tiếp trên EP đó.
 * ----------------------------------------------------------------------------
 * @param {string} tenantId
 * @param {string} userId
 * @param {string} targetMemberId
 * @param {object} [tx=prisma]
 * @returns {Promise<{allowed: boolean, reason: string}>}
 */
async function canEditMemberRecord(tenantId, userId, targetMemberId, tx = prisma) {
  const ctx = await resolveAuthorityContext(tenantId, userId, tx);
  if (ctx.isClanLeader || ctx.isCompiler) {
    return { allowed: true, reason: 'CLAN_WIDE_AUTHORITY' };
  }

  const target = await tx.members.findFirst({
    where: { id: targetMemberId, tenant_id: tenantId, deleted_at: null },
    select: { id: true, branch_id: true, created_by_member_id: true },
  });
  if (!target) {
    return { allowed: false, reason: 'MEMBER_NOT_FOUND' };
  }

  // 1. Chính chủ hoặc người kiến tạo bản ghi
  if (ctx.memberId && (target.id === ctx.memberId || target.created_by_member_id === ctx.memberId)) {
    return { allowed: true, reason: 'OWNER_OR_CREATOR' };
  }

  // 2. Trưởng chi / Trưởng ngành quản lý nhánh chứa member
  if (target.branch_id && ctx.managedBranchIds.includes(target.branch_id)) {
    return { allowed: true, reason: 'BRANCH_LEADER_SCOPE' };
  }

  // 3. Có grant trực tiếp trên member hoặc nhánh đó
  const hasDirectGrant = ctx.usableGrants.some(
    (g) =>
      (g.target_member_id === target.id && ['PROFILE', 'SUBTREE_EXPAND'].includes(g.scope)) ||
      (target.branch_id &&
        g.target_branch_id === target.branch_id &&
        ['BRANCH_PROFILE', 'SUBTREE_EXPAND'].includes(g.scope))
  );
  if (hasDirectGrant) {
    return { allowed: true, reason: 'EXPLICIT_GRANT' };
  }

  // 4. Fallback kế thừa khi người tạo ban đầu qua đời (is_alive === false)
  if (target.created_by_member_id) {
    const effectiveOwner = await resolveEffectiveOwner(target.id, tenantId, tx);
    if (effectiveOwner?.effectiveUserId === userId) {
      return { allowed: true, reason: 'DECEASED_CREATOR_FALLBACK' };
    }
  }

  return { allowed: false, reason: 'OUT_OF_ALLOWED_SCOPE' };
}

/**
 * ----------------------------------------------------------------------------
 * HÀM NGỮ CẢNH CANVAS MFO: resolveMfoSeedContext
 * Mục đích  : Xác định chính xác 1 trong 5 Seed Modes cho Canvas MFO
 *             (NEW_EU_EP_LOCKED, NEW_EU_UN_EP, EEU_ANCHORED, ANCHORED_SUBTREE,
 *             MULTI_CLUSTER_UN_EP) kèm cờ bypass_gate1 theo LƯU-01.
 * ----------------------------------------------------------------------------
 * @param {string} tenantId
 * @param {string} userId
 * @param {object} [tx=prisma]
 * @returns {Promise<object>}
 */
async function resolveMfoSeedContext(tenantId, userId, tx = prisma) {
  const ctx = await resolveAuthorityContext(tenantId, userId, tx);

  // Lấy danh sách cụm dự bị VERIFIED_CLUSTER do user tạo để hiển thị đối chiếu / gắn EP
  const verifiedClusters = await tx.provisional_trees.findMany({
    where: {
      tenant_id: tenantId,
      created_by_user_id: userId,
      status: 'VERIFIED_CLUSTER',
      deleted_at: null,
    },
    select: {
      id: true,
      code: true,
      title: true,
      _count: { select: { nodes: true } },
    },
    orderBy: { created_at: 'desc' },
  });

  const formattedClusters = verifiedClusters.map((c) => ({
    id: c.id,
    code: c.code,
    title: c.title,
    node_count: c._count.nodes,
  }));

  // MODE 4: ANCHORED_SUBTREE (Trưởng họ / Trưởng chi hoặc MX có grant SUBTREE_EXPAND)
  if (ctx.isClanLeader || ctx.isBranchLeader || ctx.subtreeGrant) {
    let anchorMember = null;
    let maxGenerationSpan = null;

    if (ctx.subtreeGrant?.targetMember) {
      anchorMember = ctx.subtreeGrant.targetMember;
      maxGenerationSpan = ctx.subtreeGrant.targetBranch?.max_generation_span || null;
    } else if (ctx.subtreeGrant?.targetBranch?.origin_member_id) {
      anchorMember = await tx.members.findFirst({
        where: { id: ctx.subtreeGrant.targetBranch.origin_member_id, tenant_id: tenantId },
        select: { id: true, full_name: true, generation: true, branch_id: true },
      });
      maxGenerationSpan = ctx.subtreeGrant.targetBranch.max_generation_span || null;
    } else if (ctx.directLeaderBranchIds.length > 0) {
      const primaryBranch = ctx.allBranches.find((b) => b.id === ctx.directLeaderBranchIds[0]);
      if (primaryBranch?.origin_member_id) {
        anchorMember = await tx.members.findFirst({
          where: { id: primaryBranch.origin_member_id, tenant_id: tenantId },
          select: { id: true, full_name: true, generation: true, branch_id: true },
        });
      }
      maxGenerationSpan = primaryBranch?.max_generation_span || null;
    } else if (ctx.approvedEpMember) {
      anchorMember = ctx.approvedEpMember;
    }

    // LƯU-01: Trưởng họ hoặc Trưởng chi được Bypass Gate 1 trong phạm vi nhánh quản lý
    const canBypassGate1 = ctx.isClanLeader || ctx.isBranchLeader;

    return {
      ok: true,
      mode: 'ANCHORED_SUBTREE',
      bypass_gate1: canBypassGate1,
      drawing_direction: 'ITERATIVE_5L_SUBTREE',
      max_generation_span: maxGenerationSpan,
      locked_anchor_member: anchorMember
        ? {
            id: anchorMember.id,
            full_name: anchorMember.full_name,
            generation: anchorMember.generation,
          }
        : null,
      allowed_root_branch_ids: ctx.managedBranchIds,
      active_grant: ctx.subtreeGrant
        ? {
            id: ctx.subtreeGrant.id,
            scope: ctx.subtreeGrant.scope,
            quota: ctx.subtreeGrant.quota,
            used_count: ctx.subtreeGrant.used_count,
            default_source_id: ctx.subtreeGrant.default_source_id,
          }
        : null,
      multi_cluster_grant: ctx.multiClusterGrant
        ? {
            id: ctx.multiClusterGrant.id,
            scope: ctx.multiClusterGrant.scope,
            quota: ctx.multiClusterGrant.quota,
            used_count: ctx.multiClusterGrant.used_count,
            default_source_id: ctx.multiClusterGrant.default_source_id,
          }
        : null,
      verified_clusters: formattedClusters,
    };
  }

  // MODE 5: MULTI_CLUSTER_UN_EP (MX / Ban biên soạn có grant UNANCHORED_5L quota > 1 hoặc NULL)
  if (
    ctx.multiClusterGrant &&
    (ctx.multiClusterGrant.quota === null || ctx.multiClusterGrant.quota > 1)
  ) {
    return {
      ok: true,
      mode: 'MULTI_CLUSTER_UN_EP',
      bypass_gate1: false,
      drawing_direction: 'CLUSTER_5L',
      locked_anchor_member: null,
      allowed_root_branch_ids: [],
      active_grant: {
        id: ctx.multiClusterGrant.id,
        scope: ctx.multiClusterGrant.scope,
        quota: ctx.multiClusterGrant.quota,
        used_count: ctx.multiClusterGrant.used_count,
        default_source_id: ctx.multiClusterGrant.default_source_id,
      },
      verified_clusters: formattedClusters,
    };
  }

  // MODE 1: NEW_EU_EP_LOCKED (New EU đã duyệt RP/OP kèm EP1/EP2, khóa cứng Đời 0)
  if (ctx.approvedEpMember) {
    return {
      ok: true,
      mode: 'NEW_EU_EP_LOCKED',
      bypass_gate1: false,
      drawing_direction: 'TOP_DOWN_ONLY',
      locked_anchor_member: {
        id: ctx.approvedEpMember.id,
        full_name: ctx.approvedEpMember.full_name,
        generation: ctx.approvedEpMember.generation,
      },
      allowed_root_branch_ids: ctx.approvedEpMember.branch_id ? [ctx.approvedEpMember.branch_id] : [],
      active_grant: null,
      verified_clusters: formattedClusters,
    };
  }

  // MODE 3: EEU_ANCHORED (Thành viên đã có hồ sơ CHINH_THUC trên Cây Chính, không qua UN_EP)
  if (ctx.isApprovedMember && ctx.member?.status === 'CHINH_THUC' && !ctx.multiClusterGrant) {
    return {
      ok: true,
      mode: 'EEU_ANCHORED',
      bypass_gate1: false,
      drawing_direction: 'TOP_DOWN_ONLY',
      locked_anchor_member: {
        id: ctx.member.id,
        full_name: ctx.member.full_name,
        generation: ctx.member.generation,
      },
      allowed_root_branch_ids: ctx.member.branch_id ? [ctx.member.branch_id] : [],
      active_grant: null,
      verified_clusters: formattedClusters,
    };
  }

  // MODE 2: NEW_EU_UN_EP (EU chưa rõ điểm nối, mặc định quota = 1 cụm dự bị)
  return {
    ok: true,
    mode: 'NEW_EU_UN_EP',
    bypass_gate1: false,
    drawing_direction: 'CLUSTER_5L',
    locked_anchor_member: null,
    allowed_root_branch_ids: [],
    active_grant: ctx.multiClusterGrant
      ? {
          id: ctx.multiClusterGrant.id,
          scope: ctx.multiClusterGrant.scope,
          quota: ctx.multiClusterGrant.quota ?? 1,
          used_count: ctx.multiClusterGrant.used_count,
          default_source_id: ctx.multiClusterGrant.default_source_id,
        }
      : {
          id: null,
          scope: 'UNANCHORED_5L',
          quota: 1,
          used_count: verifiedClusters.length,
          default_source_id: null,
        },
    verified_clusters: formattedClusters,
  };
}

/**
 * ----------------------------------------------------------------------------
 * HÀM KIỂM SOÁT BYPASS GATE 1 (LƯU-01): canBypassGate1ForBranch
 * Mục đích  : Trưởng chi chỉ được bỏ qua Cửa 1 khi nộp phiếu ANCHORED_SUBTREE
 *             cho đúng branch_id của mình hoặc chi con đệ quy.
 * ----------------------------------------------------------------------------
 * @param {string} tenantId
 * @param {string} userId
 * @param {string} targetBranchId
 * @param {object} [tx=prisma]
 * @returns {Promise<boolean>}
 */
async function canBypassGate1ForBranch(tenantId, userId, targetBranchId, tx = prisma) {
  const ctx = await resolveAuthorityContext(tenantId, userId, tx);
  if (ctx.isClanLeader) return true;
  if (!ctx.isBranchLeader || !targetBranchId) return false;
  return ctx.managedBranchIds.includes(targetBranchId);
}

/**
 * ----------------------------------------------------------------------------
 * HÀM KẾ THỪA QUYỀN KHI QUA ĐỜI (LỖ-01 & XÁC-01): resolveEffectiveOwner
 * Mục đích  : Giữ bất biến members.created_by_member_id làm dấu vết lịch sử,
 *             nhưng tự động chuyển quyền quản trị nhánh/cụm dự bị sang
 *             TRUONG_CHI đương nhiệm (hoặc TRUONG_HO) nếu người tạo đã qua đời
 *             (members.is_alive === false) hoặc tài khoản user bị khóa/xóa.
 * ----------------------------------------------------------------------------
 * @param {string} targetMemberId
 * @param {string} tenantId
 * @param {object} [tx=prisma]
 * @returns {Promise<object|null>}
 */
async function resolveEffectiveOwner(targetMemberId, tenantId, tx = prisma) {
  const target = await tx.members.findFirst({
    where: { id: targetMemberId, tenant_id: tenantId, deleted_at: null },
    select: {
      id: true,
      branch_id: true,
      created_by_member_id: true,
      created_by_member: {
        select: {
          id: true,
          is_alive: true,
          deleted_at: true,
          user_member_links: {
            where: { tenant_id: tenantId, status: 'DA_DUYET', deleted_at: null },
            include: {
              user: { select: { id: true, status: true, deleted_at: true } },
            },
          },
        },
      },
    },
  });

  if (!target) return null;

  const creator = target.created_by_member;
  const activeCreatorLink = creator?.user_member_links?.find(
    (l) => l.user && !l.user.deleted_at && !['BI_KHOA', 'BI_CAM'].includes(l.user.status)
  );

  // Nếu người tạo còn sống và tài khoản còn hoạt động -> giữ nguyên chủ sở hữu gốc
  if (creator && creator.is_alive !== false && !creator.deleted_at && activeCreatorLink) {
    return {
      isFallback: false,
      effectiveMemberId: creator.id,
      effectiveUserId: activeCreatorLink.user.id,
      reason: 'ORIGINAL_CREATOR_ACTIVE',
    };
  }

  // Fallback 1: Tìm TRUONG_CHI / TRUONG_NGANH / TRUONG_BRANCH đương nhiệm của branch_id
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (target.branch_id) {
    const branchOfficer = await tx.member_offices.findFirst({
      where: {
        tenant_id: tenantId,
        branch_id: target.branch_id,
        office: { in: ['TRUONG_CHI', 'TRUONG_NGANH', 'TRUONG_BRANCH'] },
        status: 'HIEU_LUC',
        deleted_at: null,
        valid_from: { lte: today },
        OR: [{ valid_to: null }, { valid_to: { gte: today } }],
      },
      include: {
        member: {
          include: {
            user_member_links: {
              where: { tenant_id: tenantId, status: 'DA_DUYET', deleted_at: null },
              select: { user_id: true },
            },
          },
        },
      },
    });

    if (branchOfficer?.member?.user_member_links?.[0]) {
      return {
        isFallback: true,
        effectiveMemberId: branchOfficer.member_id,
        effectiveUserId: branchOfficer.member.user_member_links[0].user_id,
        reason: 'FALLBACK_TO_BRANCH_HEAD',
      };
    }
  }

  // Fallback 2: Chuyển về TRUONG_HO / TRUONG_TOC đương nhiệm
  const clanHead = await tx.member_offices.findFirst({
    where: {
      tenant_id: tenantId,
      office: { in: ['TRUONG_HO', 'TRUONG_TOC'] },
      status: 'HIEU_LUC',
      deleted_at: null,
      valid_from: { lte: today },
      OR: [{ valid_to: null }, { valid_to: { gte: today } }],
    },
    include: {
      member: {
        include: {
          user_member_links: {
            where: { tenant_id: tenantId, status: 'DA_DUYET', deleted_at: null },
            select: { user_id: true },
          },
        },
      },
    },
  });

  if (clanHead?.member?.user_member_links?.[0]) {
    return {
      isFallback: true,
      effectiveMemberId: clanHead.member_id,
      effectiveUserId: clanHead.member.user_member_links[0].user_id,
      reason: 'FALLBACK_TO_CLAN_HEAD',
    };
  }

  return null;
}

/**
 * ----------------------------------------------------------------------------
 * HÀM DUAL-WRITE CHUYỂN TIẾP: syncLegacyMemberRoleFromOffices
 * Mục đích  : Đồng bộ ngược từ bảng SSOT `member_offices` sang cột legacy
 *             `members.role` trong 7 ngày chuyển tiếp Zero-Downtime.
 * ----------------------------------------------------------------------------
 * @param {string} tenantId
 * @param {string} memberId
 * @param {object} [tx=prisma]
 * @returns {Promise<void>}
 */
async function syncLegacyMemberRoleFromOffices(tenantId, memberId, tx = prisma) {
  if (process.env.DISABLE_MEMBER_ROLE_DUAL_WRITE === 'true') return;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const offices = await tx.member_offices.findMany({
    where: {
      tenant_id: tenantId,
      member_id: memberId,
      status: 'HIEU_LUC',
      deleted_at: null,
      valid_from: { lte: today },
      OR: [{ valid_to: null }, { valid_to: { gte: today } }],
    },
    select: { office: true },
  });

  const priority = ['TRUONG_HO', 'TRUONG_TOC', 'TRUONG_NGANH', 'TRUONG_CHI'];
  const activeSet = new Set(offices.map((o) => o.office));
  const highestLegacyRole = priority.find((code) => activeSet.has(code)) || 'THANH_VIEN';

  await tx.members.update({
    where: { id: memberId },
    data: { role: highestLegacyRole },
  });
}

module.exports = {
  CLAN_WIDE_LEADERS,
  BRANCH_LEADERS,
  expandBranchSubtrees,
  resolveAuthorityContext,
  buildMemberSearchScopeWhere,
  canEditMemberRecord,
  resolveMfoSeedContext,
  canBypassGate1ForBranch,
  resolveEffectiveOwner,
  syncLegacyMemberRoleFromOffices,
};
