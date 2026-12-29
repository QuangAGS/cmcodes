/**
 * ============================================================================
 * PATH        : gia-pha-backend/src/modules/mfo/provisional-tree.gate.service.js
 * DATETIME    : 2026-12-05T23:00:00+07:00
 * VERSION     : 1.0.0-WAVE5-L3
 * DESCRIPTION : Quản trị Hai Cửa Thích Ứng cho Kho Cụm Dự Bị (provisional_trees):
 *               - Cửa 1 (verifyProvisionalTreeGate1): Thẩm định tư liệu cụm &
 *                 lưu kho VERIFIED_CLUSTER (không đẩy sang Cửa 2).
 *               - Gắn điểm neo (attachAnchorToProvisionalTree): Chốt Solid Box,
 *                 kiểm tra DAG không chu trình & đẩy sang READY_FOR_GATE2.
 *               - Cửa 2 (commitProvisionalTreeGate2): Giao dịch nguyên tử ACID
 *                 với pg_advisory_xact_lock, Maker != Checker (LƯU-02), ghi sổ
 *                 members + marriages (spouse_order 1-N) + parentages +
 *                 citations (Source Tier), lưu vết merged_at trên nodes &
 *                 kích hoạt GENERATION_RECOMPUTE.
 * SSOT        : PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.3 (Mục 5.1, 5.2, 5.3, 7) |
 *               FTDI-PRACTICAL-SPEC-1.0.5 (Mục 4.3, 5.2, 6.3)
 * CHANGELOGS  :
 *   - [v1.0.3-WAVE5-QX] (2026-12-05): Chuyển sang prisma.withTransaction({ tenantId, correlationId }) chuẩn src/lib/prisma.js (Tuân thủ Q1-Q4).
 *   - [v1.0.2-WAVE5-QX] (2026-12-05): Chuẩn hóa (prisma.raw || prisma).$transaction
 *     tương thích Prisma Client Extensions trong src/lib/prisma.js (Tuân thủ Q1-Q4).
 *   - [v1.0.0-WAVE5-L3] (2026-12-05): Khởi tạo mới trong Wave 5.3 (Lát 3).
 * ============================================================================
 */

const crypto = require('crypto');
const prisma = require('../../lib/prisma');
const { createError } = require('../../shared/errors/createError');
const {
  resolveAuthorityContext,
  resolveEffectiveOwner,
} = require('../governance');
const {
  validateNoCircularClusterHint,
} = require('./provisional-tree.service');

const SOURCE_TIER_WEIGHT = {
  CLAN_CANONICAL_BOOK: 1,
  BRANCH_HEAD_ATTESTED: 2,
  DELEGATED_INFORMANT: 3,
  SELF_REPORTED: 4,
};

/**
 * ----------------------------------------------------------------------------
 * HÀM CỬA 1: verifyProvisionalTreeGate1
 * Mục đích : Trưởng chi / Ban biên soạn / Trưởng họ xác nhận tính xác thực
 *            của cụm dự bị và lưu kho VERIFIED_CLUSTER (không làm phiền Cửa 2).
 * ----------------------------------------------------------------------------
 */
async function verifyProvisionalTreeGate1(
  tenantId,
  reviewerUserId,
  treeId,
  payload = {},
  correlationId = crypto.randomUUID()
) {
  const ctx = await resolveAuthorityContext(tenantId, reviewerUserId);
  if (!ctx.isClanLeader && !ctx.isBranchLeader && !ctx.isCompiler) {
    throw createError('ERR_AUTH_FORBIDDEN', 'Chỉ Trưởng chi, Ban biên soạn hoặc Trưởng họ mới có quyền duyệt Cửa 1.');
  }

  return prisma.withTransaction({ tenantId, correlationId }, async (tx) => {
    const tree = await tx.provisional_trees.findFirst({
      where: { id: treeId, tenant_id: tenantId, deleted_at: null },
      include: { nodes: true },
    });

    if (!tree) {
      throw createError('ERR_COMMON_NOT_FOUND', 'Không tìm thấy cụm phả hệ dự bị.');
    }

    if (!['SUBMITTED_GATE1', 'DRAFT'].includes(tree.status)) {
      throw createError('ERR_VALIDATION_FAILED', `Cụm đang ở trạng thái ${tree.status}, không thể duyệt Cửa 1.`);
    }

    if (!tree.nodes || tree.nodes.length === 0) {
      throw createError('ERR_VALIDATION_FAILED', 'Cụm dự bị chưa có thành viên nào.');
    }

    // Kiểm tra lại Anti-Circular Hint trên toàn bộ các nút có gợi ý chéo cụm
    const targetTreeIds = new Set();
    for (const n of tree.nodes) {
      if (n.hint_provisional_node_id) {
        const targetNode = await tx.provisional_tree_nodes.findFirst({
          where: { id: n.hint_provisional_node_id, tenant_id: tenantId },
          select: { tree_id: true },
        });
        if (targetNode?.tree_id) targetTreeIds.add(targetNode.tree_id);
      }
    }
    for (const targetTreeId of targetTreeIds) {
      await validateNoCircularClusterHint(tx, tenantId, tree.id, targetTreeId);
    }

    const {
      proposed_anchor_member_id = null,
      proposed_anchor_relation = null,
      review_note = null,
    } = payload || {};

    if (proposed_anchor_member_id) {
      const anchorExists = await tx.members.findFirst({
        where: { id: proposed_anchor_member_id, tenant_id: tenantId, deleted_at: null },
        select: { id: true },
      });
      if (!anchorExists) {
        throw createError('ERR_COMMON_NOT_FOUND', 'Không tìm thấy điểm neo giả thuyết (proposed_anchor_member_id) trên Cây Chính.');
      }
    }

    const updated = await tx.provisional_trees.update({
      where: { id: treeId },
      data: {
        status: 'VERIFIED_CLUSTER',
        proposed_anchor_member_id: proposed_anchor_member_id || tree.proposed_anchor_member_id,
        proposed_anchor_relation: proposed_anchor_relation || tree.proposed_anchor_relation,
        reviewed_by: reviewerUserId,
        reviewed_at: new Date(),
        review_note: review_note || tree.review_note,
      },
    });

    await tx.audit_logs.create({
      data: {
        table_name: 'provisional_trees',
        record_id: updated.id,
        action: 'CAP_NHAT',
        tenant_id: tenantId,
        old_data: { status: tree.status },
        new_data: {
          status: 'VERIFIED_CLUSTER',
          proposed_anchor_member_id: updated.proposed_anchor_member_id,
        },
        change_reason: review_note || `Cửa 1 xác nhận lưu kho cụm dự bị ${tree.code} (VERIFIED_CLUSTER)`,
        changed_by: reviewerUserId,
        correlation_id: correlationId,
      },
    });

    return updated;
  });
}

/**
 * ----------------------------------------------------------------------------
 * HÀM GẮN ĐIỂM NEO CHÍNH THỨC: attachAnchorToProvisionalTree
 * Mục đích : Gắn resolved_anchor_member_id (Solid Box) khi đã xác định được
 *            mắt xích nối lên Cây Chính, kiểm tra DAG không chu trình và chuyển
 *            cụm sang READY_FOR_GATE2. Hỗ trợ kế thừa khi người tạo qua đời.
 * ----------------------------------------------------------------------------
 */
async function attachAnchorToProvisionalTree(
  tenantId,
  actorUserId,
  treeId,
  payload = {},
  correlationId = crypto.randomUUID()
) {
  const { resolved_anchor_member_id, target_branch_id = null, note = null } = payload || {};
  if (!resolved_anchor_member_id) {
    throw createError('ERR_VALIDATION_FAILED', 'Bắt buộc phải cung cấp resolved_anchor_member_id (Solid Box) để đẩy lên Cửa 2.');
  }

  return prisma.withTransaction({ tenantId, correlationId }, async (tx) => {
    const tree = await tx.provisional_trees.findFirst({
      where: { id: treeId, tenant_id: tenantId, deleted_at: null },
      include: { nodes: true },
    });
    if (!tree) {
      throw createError('ERR_COMMON_NOT_FOUND', 'Không tìm thấy cụm phả hệ dự bị.');
    }

    if (!['VERIFIED_CLUSTER', 'SUBMITTED_GATE1', 'DRAFT'].includes(tree.status)) {
      throw createError('ERR_VALIDATION_FAILED', `Cụm ở trạng thái ${tree.status} không thể gắn điểm neo mới.`);
    }

    // Kiểm tra quyền thao tác (bao gồm kế thừa khi người tạo qua đời is_alive === false)
    const ctx = await resolveAuthorityContext(tenantId, actorUserId, tx);
    let canAttach = ctx.isClanLeader || ctx.isBranchLeader || ctx.isCompiler || tree.created_by_user_id === actorUserId;
    if (!canAttach && tree.created_by_member_id) {
      const effective = await resolveEffectiveOwner(tree.created_by_member_id, tenantId, tx);
      if (effective?.effectiveUserId === actorUserId) canAttach = true;
    }
    if (!canAttach) {
      throw createError('ERR_AUTH_FORBIDDEN', 'Bạn không có quyền gắn điểm neo hợp nhất cho cụm dự bị này.');
    }

    // Kiểm tra điểm neo Solid Box tồn tại trên Cây Chính
    const anchorMember = await tx.members.findFirst({
      where: { id: resolved_anchor_member_id, tenant_id: tenantId, deleted_at: null },
      select: { id: true, branch_id: true, generation: true, status: true },
    });
    if (!anchorMember) {
      throw createError('ERR_COMMON_NOT_FOUND', 'Không tìm thấy thành viên điểm neo (Solid Box) trên Cây Chính.');
    }

    // Kiểm tra lại DAG không chu trình trước khi promote READY_FOR_GATE2
    for (const n of tree.nodes) {
      if (n.hint_provisional_node_id) {
        const targetNode = await tx.provisional_tree_nodes.findFirst({
          where: { id: n.hint_provisional_node_id, tenant_id: tenantId },
          select: { tree_id: true },
        });
        if (targetNode?.tree_id) {
          await validateNoCircularClusterHint(tx, tenantId, tree.id, targetNode.tree_id);
        }
      }
    }

    const updated = await tx.provisional_trees.update({
      where: { id: treeId },
      data: {
        status: 'READY_FOR_GATE2',
        resolved_anchor_member_id,
        merged_into_branch_id: target_branch_id || anchorMember.branch_id || null,
        review_note: note ? `${tree.review_note ? tree.review_note + ' | ' : ''}${note}` : tree.review_note,
      },
    });

    await tx.audit_logs.create({
      data: {
        table_name: 'provisional_trees',
        record_id: updated.id,
        action: 'CAP_NHAT',
        tenant_id: tenantId,
        old_data: { status: tree.status, resolved_anchor_member_id: tree.resolved_anchor_member_id },
        new_data: { status: 'READY_FOR_GATE2', resolved_anchor_member_id },
        change_reason: note || `Chốt Solid Box cho cụm ${tree.code} và chuyển sang READY_FOR_GATE2`,
        changed_by: actorUserId,
        correlation_id: correlationId,
      },
    });

    return updated;
  });
}

/**
 * ----------------------------------------------------------------------------
 * HÀM CỬA 2 (ACID TRANSACTION): commitProvisionalTreeGate2
 * Mục đích : Trưởng họ duyệt cuối & ghi sổ cụm dự bị vào Cây Chính:
 *   1. pg_advisory_xact_lock chống race condition theo tenant.
 *   2. Kiểm tra Maker != Checker (LƯU-02).
 *   3. Tạo members (created_by_member_id), marriages (spouse_order 1-N).
 *   4. Tự động tạo Citation (MFO_TICKET::<id>) & ghi parentages + evidence_links
 *      kèm phân xử Source Tier (SelectionPolicy).
 *   5. Giữ nguyên provisional_tree_nodes làm dấu vết audit, ghi materialized_member_id
 *      và merged_at, cập nhật status = MERGED, tăng used_count grant & tính lại đời.
 * ----------------------------------------------------------------------------
 */
async function commitProvisionalTreeGate2(
  tenantId,
  approverUserId,
  treeId,
  payload = {},
  correlationId = crypto.randomUUID()
) {
  const approverCtx = await resolveAuthorityContext(tenantId, approverUserId);
  if (!approverCtx.isClanLeader) {
    throw createError('ERR_AUTH_FORBIDDEN', 'Chỉ Trưởng họ / Trưởng tộc mới có thẩm quyền phê duyệt Cửa 2.');
  }

  const { review_note = '' } = payload || {};

  return prisma.withTransaction({ tenantId, correlationId }, async (tx) => {
    // Khóa tuần tự theo tenant để bảo toàn bất biến đồ thị phả hệ
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'topology:' + tenantId}))`;

    const tree = await tx.provisional_trees.findFirst({
      where: { id: treeId, tenant_id: tenantId, deleted_at: null },
      include: {
        nodes: { orderBy: [{ relative_generation: 'asc' }, { spouse_order: 'asc' }] },
        source: true,
        grant: true,
      },
    });

    if (!tree) {
      throw createError('ERR_COMMON_NOT_FOUND', 'Không tìm thấy cụm phả hệ dự bị.');
    }

    if (tree.status !== 'READY_FOR_GATE2') {
      throw createError('ERR_VALIDATION_FAILED', `Cụm phải ở trạng thái READY_FOR_GATE2 trước khi ghi sổ Cửa 2 (hiện tại: ${tree.status}).`);
    }

    if (!tree.resolved_anchor_member_id) {
      throw createError('ERR_VALIDATION_FAILED', 'Chặn ghi sổ Cửa 2: Thiếu điểm neo chính thức (resolved_anchor_member_id).');
    }

    // LƯU-02: Kiểm tra Maker != Checker
    let selfApproved = false;
    if (tree.created_by_user_id === approverUserId) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const gate2Officers = await tx.member_offices.findMany({
        where: {
          tenant_id: tenantId,
          office: { in: ['TRUONG_HO', 'TRUONG_TOC'] },
          status: 'HIEU_LUC',
          deleted_at: null,
          valid_from: { lte: today },
          OR: [{ valid_to: null }, { valid_to: { gte: today } }],
        },
        select: { member_id: true },
        distinct: ['member_id'],
      });

      if (gate2Officers.length > 1) {
        const err = createError(
          'ERR_AUTH_FORBIDDEN',
          'Vi phạm nguyên tắc Maker != Checker: Người lập cụm không được tự duyệt Cửa 2 khi dòng họ có nhiều hơn 1 Trưởng họ/Trưởng tộc.'
        );
        err.status = 403;
        err.code = 'MAKER_CHECKER_VIOLATION';
        throw err;
      }

      if (String(review_note || '').trim().length < 15) {
        throw createError(
          'ERR_VALIDATION_FAILED',
          'Dòng họ hiện chỉ có 1 người giữ quyền Cửa 2: Bắt buộc nhập ghi chú thẩm định (review_note) tối thiểu 15 ký tự để tự duyệt.'
        );
      }
      selfApproved = true;
    }

    const anchorMember = await tx.members.findFirst({
      where: { id: tree.resolved_anchor_member_id, tenant_id: tenantId, deleted_at: null },
      select: { id: true, branch_id: true, generation: true },
    });
    if (!anchorMember) {
      throw createError('ERR_COMMON_NOT_FOUND', 'Không tìm thấy điểm neo chính thức trên Cây Chính.');
    }

    const targetBranchId = tree.merged_into_branch_id || anchorMember.branch_id || null;
    const baseAnchorGen = Number(anchorMember.generation ?? 1);

    // 1. Xác định Source & Source Tier của người nộp
    let sourceId = tree.source_id || tree.grant?.default_source_id || null;
    let sourceType = tree.source?.source_type || 'SELF_REPORTED';

    if (!sourceId) {
      const submitterCtx = await resolveAuthorityContext(tenantId, tree.created_by_user_id, tx);
      sourceType = submitterCtx.isBranchLeader ? 'BRANCH_HEAD_ATTESTED' : 'SELF_REPORTED';
      const fallbackSource = await tx.sources.create({
        data: {
          tenant_id: tenantId,
          title: `Khai báo cụm dự bị ${tree.code} - ${tree.title}`.slice(0, 500),
          source_type: sourceType,
          created_by: tree.created_by_user_id,
        },
      });
      sourceId = fallbackSource.id;
    }

    // 2. Tạo Citation cho đợt hợp nhất Cửa 2
    const citation = await tx.citations.create({
      data: {
        tenant_id: tenantId,
        source_id: sourceId,
        locator: `MFO_TICKET::${tree.id}`,
        note: `Hợp nhất cụm dự bị ${tree.code}: ${tree.title}`,
      },
    });

    // 3. Tạo bản ghi members mới (chưa gắn quan hệ trước) & lưu map nodeId -> memberId
    const nodeToMemberId = new Map();
    const now = new Date();

    // Tách nhóm: nút huyết thống (không có spouse_of_node_id) và nút hôn phối (có spouse_of_node_id)
    const lineageNodes = tree.nodes.filter((n) => !n.spouse_of_node_id);
    const spouseNodes = tree.nodes.filter((n) => Boolean(n.spouse_of_node_id));

    for (const node of [...lineageNodes, ...spouseNodes]) {
      const computedGen = baseAnchorGen + 1 + Number(node.relative_generation ?? 0);
      const createdMember = await tx.members.create({
        data: {
          tenant_id: tenantId,
          branch_id: targetBranchId,
          full_name: node.full_name,
          alias: node.alias,
          gender: node.gender,
          is_alive: node.is_alive,
          generation: computedGen,
          child_type: ({ BIOLOGICAL: 'CON_DE', ADOPTIVE: 'CON_NUOI', FOSTER: 'CON_DO_DAU', STEPCHILD: 'CON_RIENG', OTHER: 'KHAC' }[node.child_type] || node.child_type || 'CON_DE'),
          birth_year: node.birth_year,
          death_year: node.death_year,
          note: node.note,
          status: 'CHINH_THUC',
          created_by: tree.created_by_user_id,
          created_by_member_id: tree.created_by_member_id || null,
          changed_by: approverUserId,
        },
      });

      nodeToMemberId.set(node.id, createdMember.id);

      // Cập nhật dấu vết bất biến trên provisional_tree_nodes (LÀM-02)
      await tx.provisional_tree_nodes.update({
        where: { id: node.id },
        data: {
          materialized_member_id: createdMember.id,
          merged_at: now,
        },
      });
    }

    // 4. Tạo quan hệ hôn nhân (marriages) hỗ trợ đa hôn 1-N theo spouse_order (LÀM-01)
    for (const sNode of spouseNodes) {
      const partnerMemberId = nodeToMemberId.get(sNode.spouse_of_node_id);
      const spouseMemberId = nodeToMemberId.get(sNode.id);
      if (!partnerMemberId || !spouseMemberId) continue;

      const isSpouseWife = sNode.gender === 'NU';
      await tx.marriages.create({
        data: {
          tenant_id: tenantId,
          husband_id: isSpouseWife ? partnerMemberId : spouseMemberId,
          wife_id: isSpouseWife ? spouseMemberId : partnerMemberId,
          husband_marriage_order: isSpouseWife ? Number(sNode.spouse_order || 1) : 1,
          wife_marriage_order: isSpouseWife ? 1 : Number(sNode.spouse_order || 1),
          status: 'DANG_KET_HON',
          changed_by: approverUserId,
        },
      });
    }

    // 5. Ghi sổ quan hệ cha/mẹ - con vào parentages + evidence_links kèm phân xử Source Tier
    const incomingTier = SOURCE_TIER_WEIGHT[sourceType] || 4;
    let createdParentagesCount = 0;

    for (const lNode of lineageNodes) {
      const childMemberId = nodeToMemberId.get(lNode.id);
      // Nếu parent_node_id == null -> nút gốc cụm (Đời 0) nối trực tiếp vào resolved_anchor_member_id
      const parentMemberId = lNode.parent_node_id
        ? nodeToMemberId.get(lNode.parent_node_id)
        : anchorMember.id;

      if (!parentMemberId || !childMemberId || parentMemberId === childMemberId) continue;

      const relType =
        (lNode.child_type === 'CON_NUOI' || lNode.child_type === 'ADOPTIVE')
          ? 'ADOPTIVE'
          : (lNode.child_type === 'CON_RIENG' || lNode.child_type === 'STEPCHILD')
          ? 'STEPCHILD'
          : 'BIOLOGICAL';

      // Kiểm tra xung đột với quan hệ đã chọn trên Cây Chính (SelectionPolicy Source Tier)
      const existingAccepted = await tx.parentages.findMany({
        where: {
          tenant_id: tenantId,
          child_id: childMemberId,
          review_status: 'ACCEPTED',
          is_selected_for_lineage: true,
          deleted_at: null,
        },
        include: {
          primaryCitation: { include: { sources: true } },
        },
      });

      let isSelectedForLineage = true;
      let reviewStatus = 'ACCEPTED';

      if (existingAccepted.length > 0) {
        const highestExistingTier = Math.min(
          ...existingAccepted.map((p) => SOURCE_TIER_WEIGHT[p.primaryCitation?.sources?.source_type] || 4)
        );

        if (incomingTier < highestExistingTier) {
          // Nguồn mới có Tier cao hơn -> hạ cờ các quan hệ cũ, chọn quan hệ mới
          await tx.parentages.updateMany({
            where: { id: { in: existingAccepted.map((p) => p.id) } },
            data: { is_selected_for_lineage: false },
          });
          isSelectedForLineage = true;
        } else if (incomingTier > highestExistingTier) {
          // Nguồn cũ tin cậy hơn -> lưu lịch sử nhưng không chiếu lên Cây Chính
          isSelectedForLineage = false;
        } else {
          // Đồng hạng Tier mà khác cha/mẹ -> gắn DISPUTED để Hội đồng gia tộc phân xử
          const sameParent = existingAccepted.some((p) => p.parent_id === parentMemberId);
          if (!sameParent) {
            isSelectedForLineage = false;
            reviewStatus = 'DISPUTED';
          }
        }
      }

      const parentage = await tx.parentages.create({
        data: {
          tenant_id: tenantId,
          parent_id: parentMemberId,
          child_id: childMemberId,
          relationship_type: relType,
          review_status: reviewStatus,
          is_selected_for_lineage: isSelectedForLineage,
          primary_citation_id: citation.id,
          changed_by: approverUserId,
          note: `Hợp nhất từ cụm dự bị ${tree.code}`,
        },
      });

      // Đồng bộ cột legacy father_id / mother_id nếu được chọn làm dòng chính
      if (isSelectedForLineage && reviewStatus === 'ACCEPTED') {
        const parentInfo = await tx.members.findFirst({
          where: { id: parentMemberId },
          select: { gender: true },
        });
        await tx.members.update({
          where: { id: childMemberId },
          data: parentInfo?.gender === 'NU' ? { mother_id: parentMemberId } : { father_id: parentMemberId },
        });
      }

      await tx.evidence_links.create({
        data: {
          tenant_id: tenantId,
          citation_id: citation.id,
          target_type: 'parentage',
          target_id: parentage.id,
          relation_role: 'supports',
        },
      });

      createdParentagesCount++;
    }

    // 6. Chuyển trạng thái cụm dự bị -> MERGED & tăng used_count trên Grant (nếu có)
    const mergedTree = await tx.provisional_trees.update({
      where: { id: treeId },
      data: {
        status: 'MERGED',
        merged_into_branch_id: targetBranchId,
        merged_at: now,
        merged_by: approverUserId,
        review_note: review_note ? `${tree.review_note ? tree.review_note + ' | ' : ''}${review_note}` : tree.review_note,
      },
    });

    if (tree.grant_id) {
      await tx.profile_edit_grants.update({
        where: { id: tree.grant_id },
        data: { used_count: { increment: 1 } },
      });
    }

    await tx.audit_logs.create({
      data: {
        table_name: 'provisional_trees',
        record_id: mergedTree.id,
        action: 'CAP_NHAT',
        tenant_id: tenantId,
        old_data: { status: 'READY_FOR_GATE2' },
        new_data: {
          status: 'MERGED',
          self_approved: selfApproved,
          materialized_members_count: nodeToMemberId.size,
          created_parentages_count: createdParentagesCount,
          citation_id: citation.id,
        },
        change_reason: review_note || `Cửa 2 phê duyệt và hợp nhất cụm dự bị ${tree.code} vào Cây Chính`,
        changed_by: approverUserId,
        correlation_id: correlationId,
      },
    });

    return {
      tree: mergedTree,
      citation_id: citation.id,
      source_tier: incomingTier,
      self_approved: selfApproved,
      materialized_members_count: nodeToMemberId.size,
      created_parentages_count: createdParentagesCount,
    };
  });
}

module.exports = {
  SOURCE_TIER_WEIGHT,
  verifyProvisionalTreeGate1,
  attachAnchorToProvisionalTree,
  commitProvisionalTreeGate2,
};
