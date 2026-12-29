/**
 * ============================================================================
 * PATH        : gia-pha-backend/src/modules/mfo/provisional-tree.service.js
 * DATETIME    : 2026-12-05T23:12:00+07:00
 * VERSION     : 1.0.0-WAVE5-L2
 * CHANGELOGS  :
 *   - 2026-12-29 (Phase 2 patch, CODE-GAP-16): Bổ sung vòng sửa NEEDS_REVISION cho provisional_trees (hàm returnProvisionalTreeForRevision Fail-Closed và cho phép nộp lại Cửa 1 từ NEEDS_REVISION) (Tuân thủ QX Q1-Q4).
 * DESCRIPTION : Dịch vụ quản lý Kho Cụm Phả hệ Dự bị (provisional_trees &
 *               provisional_tree_nodes) cho chế độ UN_EP & MULTI_CLUSTER_UN_EP.
 *               Bao gồm: CRUD cụm & nodes, hỗ trợ đa hôn 1-N (spouse_order),
 *               Anti-Circular Hint (BỔ-02), tìm kiếm đối chiếu đa nguồn, và
 *               kế thừa quyền khi người lập cụm qua đời (is_alive = false).
 * SSOT        : PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.3 (Mục 4, 5.1, 5.2, 7) |
 *               PLAN-MFO-2026-UNIFIED-E2E-IMPL-V2.3-FINAL (Mục 3.2, Lát 2)
 * CHANGELOGS  :
 *   - [v1.0.5-WAVE5-QX] (2026-12-05): Tách bạch định mức cụm dự bị từ authCtx.multiClusterGrant (UNANCHORED_5L) độc lập với SUBTREE_EXPAND (Tuân thủ Q1-Q4).
 *   - [v1.0.3-WAVE5-QX] (2026-12-05): Chuyển sang prisma.withTransaction({ tenantId, actorId }) chuẩn src/lib/prisma.js (Tuân thủ Q1-Q4).
 *   - [v1.0.2-WAVE5-QX] (2026-12-05): Chuẩn hóa (prisma.raw || prisma).$transaction
 *     tương thích Prisma Client Extensions trong src/lib/prisma.js (Tuân thủ Q1-Q4).
 *   - [v1.0.0-WAVE5-L2] (2026-12-05): Khởi tạo mới trong Wave 5.2 (Lát 2).
 * ============================================================================
 */

const crypto = require('crypto');
const prisma = require('../../lib/prisma');
const { createError } = require('../../shared/errors/createError');
const {
  resolveAuthorityContext,
  resolveMfoSeedContext,
  buildMemberSearchScopeWhere,
  resolveEffectiveOwner,
} = require('../governance');

function generateClusterCode() {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `CLU-${year}-${rand}`;
}

async function validateNoCircularClusterHint(tx, tenantId, sourceTreeId, targetTreeId) {
  if (!sourceTreeId || !targetTreeId) return;
  if (sourceTreeId === targetTreeId) {
    const err = createError(
      'ERR_VALIDATION_FAILED',
      'Gợi ý nối cụm dự bị không được trỏ tới chính cụm hiện tại (INVALID_CROSS_CLUSTER_HINT).'
    );
    err.status = 400;
    err.code = 'INVALID_CROSS_CLUSTER_HINT';
    throw err;
  }

  const visitedTrees = new Set([targetTreeId]);
  const queue = [targetTreeId];

  while (queue.length > 0) {
    const currTreeId = queue.shift();
    const outgoingNodes = await tx.provisional_tree_nodes.findMany({
      where: {
        tenant_id: tenantId,
        tree_id: currTreeId,
        hint_provisional_node_id: { not: null },
      },
      select: {
        hintProvisionalNode: {
          select: { tree_id: true },
        },
      },
    });

    for (const n of outgoingNodes) {
      const nextTreeId = n.hintProvisionalNode?.tree_id;
      if (!nextTreeId) continue;
      if (nextTreeId === sourceTreeId) {
        const err = createError(
          'ERR_VALIDATION_FAILED',
          'Phát hiện vòng lặp gợi ý giữa các cụm dự bị (CIRCULAR_CLUSTER_HINT).'
        );
        err.status = 400;
        err.code = 'CIRCULAR_CLUSTER_HINT';
        throw err;
      }
      if (!visitedTrees.has(nextTreeId)) {
        visitedTrees.add(nextTreeId);
        queue.push(nextTreeId);
      }
    }
  }
}

async function assertCanManageProvisionalTree(tx, tenantId, userId, tree) {
  const ctx = await resolveAuthorityContext(tenantId, userId, tx);
  if (ctx.isClanLeader || ctx.isCompiler || ctx.isBranchLeader) {
    return { allowed: true, ctx, isFallback: false };
  }

  if (tree.created_by_user_id === userId) {
    return { allowed: true, ctx, isFallback: false };
  }

  if (tree.created_by_member_id) {
    const effective = await resolveEffectiveOwner(tree.created_by_member_id, tenantId, tx);
    if (effective?.effectiveUserId === userId) {
      return { allowed: true, ctx, isFallback: true };
    }
  }

  throw createError('ERR_AUTH_FORBIDDEN', 'Bạn không có quyền thao tác trên cụm phả hệ dự bị này.');
}

async function createProvisionalTree(tenantId, userId, payload, correlationId = crypto.randomUUID()) {
  const seedCtx = await resolveMfoSeedContext(tenantId, userId);
  const authCtx = await resolveAuthorityContext(tenantId, userId);

  const { title, description = null } = payload || {};
  if (!title || !String(title).trim()) {
    throw createError('ERR_VALIDATION_FAILED', 'Tên cụm phả hệ dự bị (title) là bắt buộc.');
  }

  if (!authCtx.isClanLeader && !authCtx.isBranchLeader && !authCtx.isCompiler) {
    const existingCount = await prisma.provisional_trees.count({
      where: {
        tenant_id: tenantId,
        created_by_user_id: userId,
        status: { notIn: ['REJECTED'] },
        deleted_at: null,
      },
    });

    const maxQuota = authCtx.multiClusterGrant ? authCtx.multiClusterGrant.quota : 1;
    if (maxQuota !== null && existingCount >= maxQuota) {
      throw createError(
        'ERR_VALIDATION_FAILED',
        `Bạn đã đạt giới hạn tối đa ${maxQuota} cụm phả hệ dự bị được cấp phép.`
      );
    }
  }

  const grantId = authCtx.multiClusterGrant?.id || seedCtx.active_grant?.id || null;
  const sourceId = authCtx.multiClusterGrant?.default_source_id || seedCtx.active_grant?.default_source_id || null;

  return prisma.withTransaction({ tenantId, actorId: userId }, async (tx) => {
    const created = await tx.provisional_trees.create({
      data: {
        tenant_id: tenantId,
        code: generateClusterCode(),
        title: String(title).trim(),
        description,
        created_by_user_id: userId,
        created_by_member_id: authCtx.memberId || null,
        grant_id: grantId,
        source_id: sourceId,
        status: 'DRAFT',
      },
    });

    await tx.audit_logs.create({
      data: {
        table_name: 'provisional_trees',
        record_id: created.id,
        action: 'THEM_MOI',
        tenant_id: tenantId,
        new_data: created,
        change_reason: `Khởi tạo cụm phả hệ dự bị ${created.code}`,
        changed_by: userId,
        correlation_id: correlationId,
      },
    });

    return created;
  });
}

async function listProvisionalTrees(tenantId, userId, filters = {}) {
  return prisma.withTransaction({ tenantId, actorId: userId }, async (tx) => {
    const ctx = await resolveAuthorityContext(tenantId, userId, tx);
    const where = {
      tenant_id: tenantId,
      deleted_at: null,
    };

    if (filters.status) {
      where.status = filters.status;
    }

    if (!ctx.isClanLeader && !ctx.isBranchLeader && !ctx.isCompiler) {
      where.created_by_user_id = userId;
    }

    return tx.provisional_trees.findMany({
      where,
      include: {
        createdByUser: { select: { id: true, name: true } },
        createdByMember: { select: { id: true, full_name: true, is_alive: true } },
        source: { select: { id: true, title: true, source_type: true } },
        proposedAnchor: { select: { id: true, full_name: true, generation: true } },
        resolvedAnchor: { select: { id: true, full_name: true, generation: true } },
        _count: { select: { nodes: true } },
      },
      orderBy: { created_at: 'desc' },
    });
  });
}

async function getProvisionalTreeById(tenantId, userId, treeId) {
  const tree = await prisma.provisional_trees.findFirst({
    where: { id: treeId, tenant_id: tenantId, deleted_at: null },
    include: {
      createdByUser: { select: { id: true, name: true } },
      createdByMember: { select: { id: true, full_name: true, is_alive: true } },
      source: { select: { id: true, title: true, source_type: true } },
      proposedAnchor: { select: { id: true, full_name: true, generation: true } },
      resolvedAnchor: { select: { id: true, full_name: true, generation: true } },
      nodes: {
        orderBy: [{ relative_generation: 'asc' }, { spouse_order: 'asc' }],
        include: {
          hintMainMember: { select: { id: true, full_name: true, generation: true } },
          hintProvisionalNode: {
            select: {
              id: true,
              full_name: true,
              tree_id: true,
              tree: { select: { id: true, code: true, title: true, status: true } },
            },
          },
        },
      },
    },
  });

  if (!tree) {
    throw createError('ERR_COMMON_NOT_FOUND', 'Không tìm thấy cụm phả hệ dự bị.');
  }

  await assertCanManageProvisionalTree(prisma, tenantId, userId, tree);
  return tree;
}

async function upsertProvisionalTreeNodes(tenantId, userId, treeId, nodesPayload = []) {
  if (!Array.isArray(nodesPayload) || nodesPayload.length === 0) {
    throw createError('ERR_VALIDATION_FAILED', 'Danh sách thành viên trong cụm (nodes) không được rỗng.');
  }

  return prisma.withTransaction({ tenantId, actorId: userId }, async (tx) => {
    const tree = await tx.provisional_trees.findFirst({
      where: { id: treeId, tenant_id: tenantId, deleted_at: null },
    });
    if (!tree) {
      throw createError('ERR_COMMON_NOT_FOUND', 'Không tìm thấy cụm phả hệ dự bị.');
    }

    await assertCanManageProvisionalTree(tx, tenantId, userId, tree);

    if (['MERGED', 'READY_FOR_GATE2'].includes(tree.status)) {
      throw createError('ERR_VALIDATION_FAILED', `Không thể chỉnh sửa cụm đang ở trạng thái ${tree.status}.`);
    }

    const spouseCounters = new Map();
    const checkedTargetTrees = new Set();

    for (const raw of nodesPayload) {
      const relGen = Number(raw.relative_generation ?? 0);
      if (relGen < 0 || relGen > 4) {
        throw createError('ERR_VALIDATION_FAILED', 'Mỗi cụm dự bị chỉ được phép tối đa 5 đời (relative_generation từ 0 đến 4).');
      }

      if (!raw.full_name || !raw.gender) {
        throw createError('ERR_VALIDATION_FAILED', 'Mỗi nút trong cụm bắt buộc có full_name và gender.');
      }

      if (raw.hint_provisional_node_id) {
        const targetHintNode = await tx.provisional_tree_nodes.findFirst({
          where: { id: raw.hint_provisional_node_id, tenant_id: tenantId },
          include: { tree: { select: { id: true, status: true } } },
        });

        if (!targetHintNode || targetHintNode.tree_id === treeId || targetHintNode.tree?.status !== 'VERIFIED_CLUSTER') {
          const err = createError(
            'ERR_VALIDATION_FAILED',
            'Gợi ý đối chiếu phải trỏ tới một nút thuộc cụm dự bị khác đã được Cửa 1 xác nhận (VERIFIED_CLUSTER).'
          );
          err.status = 400;
          err.code = 'INVALID_CROSS_CLUSTER_HINT';
          throw err;
        }

        if (!checkedTargetTrees.has(targetHintNode.tree_id)) {
          await validateNoCircularClusterHint(tx, tenantId, treeId, targetHintNode.tree_id);
          checkedTargetTrees.add(targetHintNode.tree_id);
        }
      }
    }

    await tx.provisional_tree_nodes.deleteMany({
      where: { tenant_id: tenantId, tree_id: treeId },
    });

    const createdNodes = [];
    for (const raw of nodesPayload) {
      let computedSpouseOrder = raw.spouse_order ? Number(raw.spouse_order) : null;
      if (raw.spouse_of_node_id) {
        const currentCount = (spouseCounters.get(raw.spouse_of_node_id) || 0) + 1;
        spouseCounters.set(raw.spouse_of_node_id, currentCount);
        if (!computedSpouseOrder) computedSpouseOrder = currentCount;
      }

      const node = await tx.provisional_tree_nodes.create({
        data: {
          ...(raw.id ? { id: raw.id } : {}),
          tenant_id: tenantId,
          tree_id: treeId,
          full_name: String(raw.full_name).trim(),
          alias: raw.alias || null,
          gender: raw.gender,
          relative_generation: Number(raw.relative_generation ?? 0),
          birth_year: raw.birth_year ? Number(raw.birth_year) : null,
          death_year: raw.death_year ? Number(raw.death_year) : null,
          is_alive: raw.is_alive !== undefined ? Boolean(raw.is_alive) : true,
          note: raw.note || null,
          parent_node_id: raw.parent_node_id || null,
          spouse_of_node_id: raw.spouse_of_node_id || null,
          spouse_order: raw.spouse_of_node_id ? (computedSpouseOrder || 1) : 1,
          child_type: raw.child_type || 'BIOLOGICAL',
          hint_main_member_id: raw.hint_main_member_id || null,
          hint_provisional_node_id: raw.hint_provisional_node_id || null,
        },
      });
      createdNodes.push(node);
    }

    return createdNodes;
  });
}

async function submitProvisionalTreeGate1(tenantId, userId, treeId, correlationId = crypto.randomUUID()) {
  return prisma.withTransaction({ tenantId, actorId: userId }, async (tx) => {
    const tree = await tx.provisional_trees.findFirst({
      where: { id: treeId, tenant_id: tenantId, deleted_at: null },
      include: { _count: { select: { nodes: true } } },
    });

    if (!tree) {
      throw createError('ERR_COMMON_NOT_FOUND', 'Không tìm thấy cụm phả hệ dự bị.');
    }

    await assertCanManageProvisionalTree(tx, tenantId, userId, tree);

    if (!['DRAFT', 'REJECTED', 'NEEDS_REVISION'].includes(tree.status)) {
      throw createError('ERR_VALIDATION_FAILED', `Cụm ở trạng thái ${tree.status} không thể nộp lại Cửa 1.`);
    }

    if (tree._count.nodes === 0) {
      throw createError('ERR_VALIDATION_FAILED', 'Cụm dự bị phải có ít nhất 1 thành viên trước khi nộp thẩm định.');
    }

    const updated = await tx.provisional_trees.update({
      where: { id: treeId },
      data: { status: 'SUBMITTED_GATE1' },
    });

    await tx.audit_logs.create({
      data: {
        table_name: 'provisional_trees',
        record_id: updated.id,
        action: 'CAP_NHAT',
        tenant_id: tenantId,
        old_data: { status: tree.status },
        new_data: { status: 'SUBMITTED_GATE1' },
        change_reason: `Nộp cụm dự bị ${tree.code} lên Cửa 1 thẩm định`,
        changed_by: userId,
        correlation_id: correlationId,
      },
    });

    return updated;
  });
}

async function searchReferencesForCluster(tenantId, userId, query = '', excludeTreeId = null) {
  const q = String(query || '').trim();
  if (!q) return { main_members: [], provisional_nodes: [] };

  const memberScopeWhere = await buildMemberSearchScopeWhere(tenantId, userId);

  const [mainMembers, provisionalNodes] = await Promise.all([
    prisma.members.findMany({
      where: {
        ...memberScopeWhere,
        full_name: { contains: q, mode: 'insensitive' },
      },
      select: {
        id: true,
        full_name: true,
        alias: true,
        gender: true,
        generation: true,
        birth_year: true,
        death_year: true,
        branch_id: true,
      },
      take: 20,
    }),
    prisma.provisional_tree_nodes.findMany({
      where: {
        tenant_id: tenantId,
        ...(excludeTreeId ? { tree_id: { not: excludeTreeId } } : {}),
        full_name: { contains: q, mode: 'insensitive' },
        tree: {
          status: 'VERIFIED_CLUSTER',
          deleted_at: null,
        },
      },
      select: {
        id: true,
        tree_id: true,
        full_name: true,
        alias: true,
        gender: true,
        relative_generation: true,
        birth_year: true,
        death_year: true,
        tree: {
          select: { id: true, code: true, title: true },
        },
      },
      take: 20,
    }),
  ]);

  return {
    main_members: mainMembers,
    provisional_nodes: provisionalNodes,
  };
}

async function returnProvisionalTreeForRevision(
  tenantId,
  userId,
  treeId,
  { reason = '', note = '' } = {},
  correlationId = crypto.randomUUID()
) {
  const finalNote = String(reason || note || '').trim();
  if (!finalNote) {
    throw createError(
      'ERR_VALIDATION_FAILED',
      'Trả lại cụm phả hệ dự bị để chỉnh sửa bắt buộc phải có lý do / bút phê cụ thể.',
      422
    );
  }

  return prisma.withTransaction({ tenantId, actorId: userId }, async (tx) => {
    const tree = await tx.provisional_trees.findFirst({
      where: { id: treeId, tenant_id: tenantId, deleted_at: null },
    });

    if (!tree) {
      throw createError('ERR_COMMON_NOT_FOUND', 'Không tìm thấy cụm phả hệ dự bị.');
    }

    if (!['SUBMITTED_GATE1', 'VERIFIED_CLUSTER'].includes(tree.status)) {
      throw createError(
        'ERR_VALIDATION_FAILED',
        `Cụm ở trạng thái ${tree.status} không thể chuyển sang NEEDS_REVISION.`,
        422
      );
    }

    const updated = await tx.provisional_trees.update({
      where: { id: treeId },
      data: {
        status: 'NEEDS_REVISION',
        reviewed_by: userId,
        reviewed_at: new Date(),
        review_note: finalNote,
      },
    });

    await tx.audit_logs.create({
      data: {
        table_name: 'provisional_trees',
        record_id: updated.id,
        action: 'CAP_NHAT',
        tenant_id: tenantId,
        old_data: { status: tree.status, review_note: tree.review_note || null },
        new_data: { status: 'NEEDS_REVISION', review_note: finalNote },
        change_reason: `Trả lại cụm dự bị ${tree.code} để chỉnh sửa: ${finalNote}`,
        changed_by: userId,
        correlation_id: correlationId,
      },
    });

    return updated;
  });
}

module.exports = {
  generateClusterCode,
  validateNoCircularClusterHint,
  assertCanManageProvisionalTree,
  createProvisionalTree,
  listProvisionalTrees,
  getProvisionalTreeById,
  upsertProvisionalTreeNodes,
  submitProvisionalTreeGate1,
  returnProvisionalTreeForRevision,
  searchReferencesForCluster,
};
