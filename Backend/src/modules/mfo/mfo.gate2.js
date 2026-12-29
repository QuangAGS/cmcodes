/**
 * PATH       : src/modules/mfo/mfo.gate2.js
 * DATETIME   : 2026-11-25T13:47:00+07:00
 * VERSION    : 1.9.2-WP-U5L-ESLINT-FIX
 * DESCRIPTION:
 * - Giữ tối ưu load_cache_ms & dual_write_new_children_ms + bảo vệ OP/RP.
 * - Gán created_by_member_id đầy đủ cho members/spouses tạo mới khi có thông tin actorMemberId.
 * - Xử lý SUPERSEDED an toàn trong cùng 1 transaction khi gán lại con sẵn có (assigned_children),
 *   tránh lỗi unique uq_parentage_assertion.
 * CHANGe LOGS:
 *   - 1.8.0: Cập nhật logic xử lý SUPERSEDED an toàn khi gán lại con sẵn có.
 *   - 2026-12-26T23:45:00+07:00: [AMEND-MFO-2026-02-NOP-HANDOFF-GATE-Frozen V1.2] Gate 2 đọc lại mfo_flow_id đã lưu bền vững (không suy diễn lại); UNANCHORED + UNANCHORED_5L không bắt buộc resolvedAnchorMemberId; Root Line 0 father_id/mother_id = null, generation = granted_generation, status = CHINH_THUC; thiếu granted_generation -> GRANTED_GENERATION_REQUIRED (SSOT). Giữ nguyên logic cũ cho các lô khác (Tuân thủ QX Q1-Q4).
 */
'use strict';

const { audit } = require('../../lib/prisma.js');
const { acquireTopologyLock, assertNoCycle } = require('../genealogy/topology.guard.js');
const { readPersistedMfoFlowId } = require('./mfo.payload.js');
const ONBOARDING_CODES = require('../../shared/errors/codes/onboarding.codes');

function fail(message, statusCode, code) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  err.isOperational = true;
  throw err;
}

function layerOf(payload) {
  const root = payload && typeof payload === 'object' ? payload : {};
  const layer = root.business_layer && typeof root.business_layer === 'object' ? root.business_layer : root;
  return {
    staging: layer.smp_staging_data || root.smp_staging_data || {},
    delta: layer.canvas_delta || root.canvas_delta || {},
  };
}

function ownerIdOf(ownerNodeId, memberMap) {
  if (!ownerNodeId) return null;
  if (ownerNodeId === 'line-0' || ownerNodeId === 'line0') return memberMap.get(ownerNodeId) || null;
  if (String(ownerNodeId).startsWith('draft-child-')) return memberMap.get(ownerNodeId) || null;
  if (String(ownerNodeId).startsWith('st:')) {
    const parts = String(ownerNodeId).split(':');
    return parts[2] || parts[1] || null;
  }
  return ownerNodeId;
}

function requireClan(smp, who) {
  if (smp.is_clan !== true && smp.is_clan !== false) {
    fail(`Chưa khẳng định nội tộc cho ${who}.`, 422, 'MFO_CLAN_UNCONFIRMED');
  }
  return smp.is_clan === true;
}

function generationAfter(parent) {
  if (!parent || parent.generation == null) {
    fail('Người đời trên chưa có đời trên sổ.', 422, 'MFO_GENERATION_REQUIRED');
  }
  return Number(parent.generation) + 1;
}

function refuseIfOnBook(members, { fullName, fatherId, motherId }) {
  if (!fullName || (!fatherId && !motherId)) return;
  const hit = members.some((m) => {
    if (m.full_name !== fullName) return false;
    if (fatherId && m.father_id !== fatherId) return false;
    if (motherId && m.mother_id !== motherId) return false;
    return true;
  });
  if (hit) fail('Người này đã có trên sổ với cùng cha mẹ.', 409, 'MFO_ALREADY_ON_BOOK');
}

function mapChildTypeToParentageType(childType) {
  switch (childType) {
    case 'ADOPTIVE':
    case 'CON_NUOI':
      return 'ADOPTIVE';
    case 'FOSTER':
    case 'CON_DO_DAU':
      return 'FOSTER';
    case 'STEPCHILD':
    case 'CON_RIENG':
      return 'STEPCHILD';
    case 'OTHER':
    case 'KHAC':
      return 'OTHER';
    case 'BIOLOGICAL':
    case 'CON_DE':
    default:
      return 'BIOLOGICAL';
  }
}

function mapParentageTypeToLegacyChildType(val) {
  switch (val) {
    case 'ADOPTIVE': return 'CON_NUOI';
    case 'FOSTER': return 'CON_DO_DAU';
    case 'STEPCHILD': return 'CON_RIENG';
    case 'OTHER': return 'KHAC';
    case 'BIOLOGICAL': return 'CON_DE';
    default: return val || 'CON_DE';
  }
}

async function resolveActorMemberId(tx, { tenantId, actorId, proposal }) {
  if (proposal && proposal.created_by_member_id) {
    return proposal.created_by_member_id;
  }
  if (proposal && proposal.payload && proposal.payload.created_by_member_id) {
    return proposal.payload.created_by_member_id;
  }
  if (!actorId) return null;

  if (typeof tx.user_member_links?.findFirst === 'function') {
    const link = await tx.user_member_links.findFirst({
      where: {
        tenant_id: tenantId,
        user_id: actorId,
        deleted_at: null,
      },
      orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
      select: { member_id: true },
    });
    if (link?.member_id) return link.member_id;
  }

  if (typeof tx.users?.findUnique === 'function') {
    const userRow = await tx.users.findUnique({
      where: { id: actorId },
      select: { member_id: true },
    });
    // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1 fallback khi user_member_links chưa có bản ghi
    if (userRow?.member_id) return userRow.member_id;
  }

  return null;
}

async function supersedeChildEdgesSafely(tx, {
  tenantId,
  childId,
  keepParentIds,
  actorId,
  ticketId,
  correlationId,
  auditQueue,
}) {
  const keepSet = new Set((keepParentIds || []).filter(Boolean));
  const oldActiveParentages = await tx.parentages.findMany({
    where: {
      tenant_id: tenantId,
      child_id: childId,
      review_status: 'ACCEPTED',
      deleted_at: null,
    },
    select: { id: true, parent_id: true, relationship_type: true, union_id: true, is_selected_for_lineage: true },
  });

  const targets = oldActiveParentages.filter((p) => !keepSet.has(p.parent_id));
  for (const oldP of targets) {
    const existingSuperseded = await tx.parentages.findFirst({
      where: {
        tenant_id: tenantId,
        parent_id: oldP.parent_id,
        child_id: childId,
        relationship_type: oldP.relationship_type,
        review_status: 'SUPERSEDED',
      },
      select: { id: true },
    });

    if (existingSuperseded) {
      await tx.parentages.update({
        where: { id: oldP.id },
        data: {
          is_selected_for_lineage: false,
          deleted_at: new Date(),
          changed_by: actorId,
          note: `Hạ cờ cạnh cũ; bản ghi SUPERSEDED đã có qua MFO Gate 2 (Ticket #${ticketId})`,
        },
      });
    } else {
      await tx.parentages.update({
        where: { id: oldP.id },
        data: {
          review_status: 'SUPERSEDED',
          is_selected_for_lineage: false,
          changed_by: actorId,
          note: `Chuyển SUPERSEDED khi gán con vào hôn phối mới qua MFO Gate 2 (Ticket #${ticketId})`,
        },
      });
    }

    auditQueue.push({
      tableName: 'parentages',
      recordId: oldP.id,
      action: 'CAP_NHAT',
      tenantId,
      changedBy: actorId,
      correlationId,
      oldData: {
        id: oldP.id,
        parent_id: oldP.parent_id,
        review_status: 'ACCEPTED',
        is_selected_for_lineage: oldP.is_selected_for_lineage,
      },
      newData: {
        id: oldP.id,
        parent_id: oldP.parent_id,
        review_status: existingSuperseded ? 'ACCEPTED' : 'SUPERSEDED',
        is_selected_for_lineage: false,
      },
      changeReason: `Hạ cờ/SUPERSEDED nhánh cũ khi gán con qua MFO Gate 2 (Ticket #${ticketId})`,
    });
  }
}

async function upsertParentageFast(tx, {
  tenantId,
  parentId,
  childId,
  relationshipType,
  unionId,
  actorId,
  ticketId,
  correlationId,
  isNewChild = false,
  relativeLevel = null,
  auditQueue,
}) {
  if (!parentId || !childId || parentId === childId) return null;

  if (!isNewChild) {
    const existing = await tx.parentages.findFirst({
      where: {
        tenant_id: tenantId,
        parent_id: parentId,
        child_id: childId,
        relationship_type: relationshipType,
        review_status: 'ACCEPTED',
        deleted_at: null,
      },
      select: { id: true, union_id: true, is_selected_for_lineage: true, metadata: true },
    });

    if (existing) {
      const nextMetadata = {
        ...(existing.metadata && typeof existing.metadata === 'object' ? existing.metadata : {}),
        ...(relativeLevel != null ? { relative_level: Number(relativeLevel) } : {}),
      };
      const updated = await tx.parentages.update({
        where: { id: existing.id },
        data: {
          union_id: unionId || null,
          is_selected_for_lineage: true,
          metadata: nextMetadata,
          changed_by: actorId,
          deleted_at: null,
          note: `Cập nhật từ SRPF Gate 2 (Ticket: ${ticketId || 'N/A'})`,
        },
      });

      auditQueue.push({
        tableName: 'parentages',
        recordId: updated.id,
        action: 'CAP_NHAT',
        tenantId,
        changedBy: actorId,
        correlationId,
        oldData: { id: existing.id, union_id: existing.union_id, is_selected_for_lineage: existing.is_selected_for_lineage },
        newData: { id: updated.id, union_id: updated.union_id, is_selected_for_lineage: true, metadata: nextMetadata },
        changeReason: `Cập nhật quan hệ phụ mẫu qua duyệt MFO Gate 2 (Ticket #${ticketId})`,
      });

      return updated;
    }
  }

  const createdMetadata = relativeLevel != null ? { relative_level: Number(relativeLevel) } : {};
  const created = await tx.parentages.create({
    data: {
      tenant_id: tenantId,
      parent_id: parentId,
      child_id: childId,
      relationship_type: relationshipType,
      union_id: unionId || null,
      review_status: 'ACCEPTED',
      is_selected_for_lineage: true,
      metadata: createdMetadata,
      note: `Ghi nhận từ SRPF Gate 2 (Ticket: ${ticketId || 'N/A'})`,
      changed_by: actorId,
    },
  });

  auditQueue.push({
    tableName: 'parentages',
    recordId: created.id,
    action: 'THEM_MOI',
    tenantId,
    changedBy: actorId,
    correlationId,
    oldData: null,
    newData: {
      id: created.id,
      parent_id: created.parent_id,
      child_id: created.child_id,
      relationship_type: created.relationship_type,
      union_id: created.union_id,
      is_selected_for_lineage: true,
      metadata: createdMetadata,
    },
    changeReason: `Tạo quan hệ phụ mẫu mới qua duyệt MFO Gate 2 (Ticket #${ticketId})`,
  });

  return created;
}

async function executeGate2DbMutation(tx, { tenantId, actorId, proposal, reviewBody = {} }) {
  const tStart = Date.now();
  const timings = {};

  const correlationId = proposal && proposal.correlation_id ? proposal.correlation_id : null;
  const ticketId = proposal && proposal.id ? proposal.id : null;
  const auditQueue = [];
  const pendingEdges = [];

  const t0 = Date.now();
  await acquireTopologyLock(tx, tenantId);
  timings.lock_ms = Date.now() - t0;

  const creatorMemberId = await resolveActorMemberId(tx, { tenantId, actorId, proposal });

  const { staging, delta } = layerOf(proposal.payload);
  const children = (Array.isArray(delta.draft_children) ? delta.draft_children : [])
    .slice()
    .sort((a, b) => Number(a.depth || 0) - Number(b.depth || 0));
  const spouses = Array.isArray(delta.draft_spouses) ? delta.draft_spouses : [];
  const assigned = Array.isArray(delta.assigned_children) ? delta.assigned_children : [];

  for (const child of children) {
    const smp = staging[child.id] || {};
    if (!String(smp.full_name || '').trim()) fail('Con nháp chưa có hồ sơ.', 422, 'MFO_STAGING_INCOMPLETE');
  }
  for (const spouse of spouses) {
    const smp = staging[spouse.union_id] || {};
    if (!String(smp.full_name || smp.partner_full_name || '').trim()) {
      fail('Hôn phối nháp chưa có hồ sơ.', 422, 'MFO_STAGING_INCOMPLETE');
    }
  }

  const t1 = Date.now();
  const targetMemberIds = new Set();
  const targetUnionIds = new Set();

  for (const c of children) {
    const pid = ownerIdOf(c.parent_node_id, new Map());
    if (pid && !pid.startsWith('draft-child-')) targetMemberIds.add(pid);
    if (c.parent_member_id) targetMemberIds.add(c.parent_member_id);
    if (c.spouse_member_id) targetMemberIds.add(c.spouse_member_id);
    const link = String(c.link || '');
    if (link.startsWith('union:')) {
      const uKey = link.split(':')[1];
      if (uKey && !uKey.startsWith('union-draft-')) targetUnionIds.add(uKey);
    }
  }

  for (const s of spouses) {
    const oid = ownerIdOf(s.owner_node_id, new Map());
    if (oid && !oid.startsWith('draft-child-')) targetMemberIds.add(oid);
    if (s.union_id && !s.union_id.startsWith('union-draft-')) targetUnionIds.add(s.union_id);
  }

  for (const a of assigned) {
    if (a.member_id) targetMemberIds.add(a.member_id);
    if (a.union_id && !a.union_id.startsWith('union-draft-')) targetUnionIds.add(a.union_id);
  }

  const memberIdList = Array.from(targetMemberIds);
  const unionIdList = Array.from(targetUnionIds);

  const [existingMembers, existingMarriages] = await Promise.all([
    tx.members.findMany({
      where: {
        tenant_id: tenantId,
        deleted_at: null,
        ...(memberIdList.length > 0 ? { id: { in: memberIdList } } : {}),
      },
      select: { id: true, full_name: true, gender: true, generation: true, father_id: true, mother_id: true, parent_union_id: true, sibling_seq: true },
    }),
    tx.marriages.findMany({
      where: {
        tenant_id: tenantId,
        deleted_at: null,
        ...(unionIdList.length > 0 ? { id: { in: unionIdList } } : {}),
      },
      select: { id: true, husband_id: true, wife_id: true },
    }),
  ]);
  timings.load_cache_ms = Date.now() - t1;

  const memberCache = new Map(existingMembers.map((m) => [m.id, m]));
  const marriageCache = new Map(existingMarriages.map((m) => [m.id, m]));

  const memberMap = new Map();
  const marriageMap = new Map();

  // [AMEND-MFO-2026-01 V3.2 - WP02-T04] Xử lý Line 0 cho lô UNANCHORED / CLAN_SETUP
  const rootPayload = proposal.payload && typeof proposal.payload === 'object' ? proposal.payload : {};
  const lotMode = String(rootPayload.lot_mode || 'ANCHORED').toUpperCase();
  const resolvedAnchorMemberId =
    reviewBody.resolved_anchor_member_id ||
    reviewBody.resolvedAnchorMemberId ||
    rootPayload.origin_member_id ||
    proposal.target_id ||
    null;
  const anchorRelationType = String(
    reviewBody.anchor_relation_type || reviewBody.anchorRelationType || 'AS_CHILD_OF_ANCHOR'
  ).toUpperCase();

  // [AMEND-MFO-2026-02 V1.2] Gate 2 đọc lại mfo_flow_id đã lưu bền vững lúc handoff, KHÔNG suy diễn lại.
  const persistedMfoFlowId = readPersistedMfoFlowId(rootPayload);
  const isUnanchored5LFlow = lotMode === 'UNANCHORED' && persistedMfoFlowId === 'UNANCHORED_5L';
  console.info('[GATE2_DEBUG]', { ticketId, lotMode, persistedMfoFlowId, isUnanchored5LFlow, payloadGen: rootPayload.granted_generation, reviewGen: reviewBody.granted_generation });

  let samePersonAttributeDiff = null;
  if (isUnanchored5LFlow) {
    // ANC-0 / UNANCHORED_5L: KHÔNG bắt buộc resolvedAnchorMemberId. Root Line 0 đứng độc lập
    // (father_id/mother_id = null), generation = granted_generation, status = CHINH_THUC.
    // Việc gắn vào Cây Chính là thủ công bởi CLAN_ADMIN sau này (không auto-anchor).
    const grantedRaw = rootPayload.granted_generation;
    const grantedGen = grantedRaw == null || grantedRaw === '' ? NaN : Number(grantedRaw);
    if (!Number.isInteger(grantedGen) || grantedGen < 1) {
      fail(
        'Cụm 5L chưa gắn neo (ANC-0 / UNANCHORED_5L) bắt buộc có granted_generation (>= 1) khi duyệt Cửa 2.',
        422,
        ONBOARDING_CODES.GRANTED_GENERATION_REQUIRED
      );
    }
    const line0Smp = rootPayload.line0_draft_node || staging['line-0'] || staging.line0 || {};
    const createdRoot = await tx.members.create({
      data: {
        tenant_id: tenantId,
        full_name: String(line0Smp.full_name || 'Thành viên gốc').trim(),
        alias: line0Smp.alias || null,
        gender: line0Smp.gender || 'NAM',
        generation: grantedGen,
        is_clan: true,
        branch_id: rootPayload.granted_branch_id || null,
        status: 'CHINH_THUC',
        is_alive: line0Smp.is_alive !== false,
        birth_day: line0Smp.birth_day || null,
        birth_month: line0Smp.birth_month || null,
        birth_year: line0Smp.birth_year || null,
        is_birth_lunar: Boolean(line0Smp.is_birth_lunar),
        birth_note: line0Smp.birth_note || null,
        death_day: line0Smp.death_day || null,
        death_month: line0Smp.death_month || null,
        death_year: line0Smp.death_year || null,
        is_death_lunar: Boolean(line0Smp.is_death_lunar),
        death_note: line0Smp.death_note || null,
        father_id: null,
        mother_id: null,
        note: line0Smp.note || null,
        created_by: actorId || null,
        created_by_member_id: creatorMemberId || null,
        changed_by: actorId,
      },
    });
    memberMap.set('line-0', createdRoot.id);
    memberMap.set('line0', createdRoot.id);
    memberCache.set(createdRoot.id, createdRoot);
    auditQueue.push({
      tableName: 'members',
      recordId: createdRoot.id,
      action: 'THEM_MOI',
      tenantId,
      changedBy: actorId,
      correlationId,
      oldData: null,
      newData: {
        id: createdRoot.id,
        full_name: createdRoot.full_name,
        generation: createdRoot.generation,
        father_id: null,
        mother_id: null,
        status: 'CHINH_THUC',
        lot_mode: lotMode,
        mfo_flow_id: persistedMfoFlowId,
      },
      changeReason: `Tạo nút gốc Line 0 chưa gắn neo (UNANCHORED_5L) từ lô ${lotMode} (Ticket #${ticketId})`,
    });
  } else if (lotMode === 'UNANCHORED' || lotMode === 'CLAN_SETUP') {
    const line0Smp = rootPayload.line0_draft_node || staging['line-0'] || staging.line0 || {};
    if (lotMode === 'UNANCHORED' && !resolvedAnchorMemberId) {
      fail('Lô UNANCHORED bắt buộc có resolvedAnchorMemberId khi duyệt Cửa 2.', 400, 'ANCHOR_MEMBER_REQUIRED');
    }

    if (lotMode === 'UNANCHORED' && anchorRelationType === 'SAME_PERSON_AS_ANCHOR') {
      // Nút đỉnh Line 0 trùng chính người neo trên Cây Chính -> ánh xạ trực tiếp Line 0 về resolvedAnchorMemberId
      const anchorMember = await tx.members.findFirst({
        where: { id: resolvedAnchorMemberId, tenant_id: tenantId, deleted_at: null },
        select: { id: true, full_name: true, gender: true, birth_year: true, generation: true, father_id: true, mother_id: true, parent_union_id: true, sibling_seq: true },
      });
      if (!anchorMember) {
        fail('Không tìm thấy thành viên điểm neo chính thức trên Cây Chính.', 404, 'MFO_ANCHOR_NOT_FOUND');
      }
      if (line0Smp.gender && anchorMember.gender && String(line0Smp.gender) !== String(anchorMember.gender)) {
        fail('Giới tính của nút Line 0 không khớp với người neo trên Cây Chính (SAME_PERSON_AS_ANCHOR).', 422, 'GENDER_MISMATCH');
      }
      const hasNameDiff = line0Smp.full_name && String(line0Smp.full_name).trim() !== String(anchorMember.full_name || '').trim();
      const hasBirthDiff = line0Smp.birth_year && anchorMember.birth_year && Number(line0Smp.birth_year) !== Number(anchorMember.birth_year);
      if (hasNameDiff || hasBirthDiff) {
        samePersonAttributeDiff = {
          anchorMemberId: anchorMember.id,
          canonicalName: anchorMember.full_name,
          draftName: line0Smp.full_name || null,
          canonicalBirthYear: anchorMember.birth_year || null,
          draftBirthYear: line0Smp.birth_year || null,
          wizardUrl: `/admin/entity-resolution?targetId=${anchorMember.id}`,
        };
      }
      memberMap.set('line-0', anchorMember.id);
      memberMap.set('line0', anchorMember.id);
      memberCache.set(anchorMember.id, anchorMember);
    } else {
      // Tạo mới nút Line 0 trên Cây Chính và nối quan hệ với resolvedAnchorMemberId (nếu có)
      let anchorMember = null;
      if (resolvedAnchorMemberId) {
        anchorMember = await tx.members.findFirst({
          where: { id: resolvedAnchorMemberId, tenant_id: tenantId, deleted_at: null },
          select: { id: true, full_name: true, gender: true, generation: true, father_id: true, mother_id: true, parent_union_id: true },
        });
        if (!anchorMember) {
          fail('Không tìm thấy thành viên điểm neo chính thức trên Cây Chính.', 404, 'MFO_ANCHOR_NOT_FOUND');
        }
        memberCache.set(anchorMember.id, anchorMember);
      }

      const rawGrantedGen = rootPayload.granted_generation;
      if (rawGrantedGen == null || !Number.isInteger(Number(rawGrantedGen)) || Number(rawGrantedGen) < 1) {
        if (!anchorMember) {
          fail('Thiếu đời tuyệt đối (granted_generation >= 1) cho lô chưa neo.', 422, 'GRANTED_GENERATION_REQUIRED');
        }
      }
      const grantedGen = rawGrantedGen != null && Number(rawGrantedGen) >= 1 ? Number(rawGrantedGen) : null;
      let line0Gen = grantedGen;
      let line0FatherId = null;
      let line0MotherId = null;

      if (anchorMember) {
        if (anchorRelationType === 'AS_CHILD_OF_ANCHOR') {
          line0Gen = anchorMember.generation != null ? Number(anchorMember.generation) + 1 : grantedGen;
          if (anchorMember.gender === 'NU') line0MotherId = anchorMember.id;
          else line0FatherId = anchorMember.id;
        } else if (anchorRelationType === 'AS_SIBLING_OF_ANCHOR') {
          line0Gen = anchorMember.generation != null ? Number(anchorMember.generation) : grantedGen;
          line0FatherId = anchorMember.father_id || null;
          line0MotherId = anchorMember.mother_id || null;
        } else if (anchorRelationType === 'AS_SPOUSE_OF_ANCHOR') {
          line0Gen = anchorMember.generation != null ? Number(anchorMember.generation) : grantedGen;
        }
      }

      const createdLine0 = await tx.members.create({
        data: {
          tenant_id: tenantId,
          full_name: String(line0Smp.full_name || 'Thành viên gốc').trim(),
          alias: line0Smp.alias || null,
          gender: line0Smp.gender || 'NAM',
          generation: line0Gen,
          is_clan: anchorRelationType !== 'AS_SPOUSE_OF_ANCHOR',
          branch_id: rootPayload.granted_branch_id || null,
          status: 'CHINH_THUC',
          is_alive: line0Smp.is_alive !== false,
          birth_day: line0Smp.birth_day || null,
          birth_month: line0Smp.birth_month || null,
          birth_year: line0Smp.birth_year || null,
          is_birth_lunar: Boolean(line0Smp.is_birth_lunar),
          birth_note: line0Smp.birth_note || null,
          death_day: line0Smp.death_day || null,
          death_month: line0Smp.death_month || null,
          death_year: line0Smp.death_year || null,
          is_death_lunar: Boolean(line0Smp.is_death_lunar),
          death_note: line0Smp.death_note || null,
          father_id: line0FatherId,
          mother_id: line0MotherId,
          note: line0Smp.note || null,
          created_by: actorId || null,
          created_by_member_id: creatorMemberId || null,
          changed_by: actorId,
        },
      });

      memberMap.set('line-0', createdLine0.id);
      memberMap.set('line0', createdLine0.id);
      memberCache.set(createdLine0.id, createdLine0);

      auditQueue.push({
        tableName: 'members',
        recordId: createdLine0.id,
        action: 'THEM_MOI',
        tenantId,
        changedBy: actorId,
        correlationId,
        oldData: null,
        newData: {
          id: createdLine0.id,
          full_name: createdLine0.full_name,
          generation: createdLine0.generation,
          lot_mode: lotMode,
          anchor_relation_type: anchorRelationType,
        },
        changeReason: `Tạo nút đỉnh Line 0 từ lô ${lotMode} (Ticket #${ticketId})`,
      });

      // Tạo cạnh phụ mẫu hoặc hôn phối nối Line 0 vào anchorMember
      if (anchorMember && anchorRelationType === 'AS_CHILD_OF_ANCHOR') {
        await assertNoCycle(tx, { tenantId, parentId: anchorMember.id, childId: createdLine0.id, pendingEdges, isNewChild: true });
        await upsertParentageFast(tx, {
          tenantId,
          parentId: anchorMember.id,
          childId: createdLine0.id,
          relationshipType: 'BIOLOGICAL',
          unionId: null,
          actorId,
          ticketId,
          correlationId,
          isNewChild: true,
          relativeLevel: 0,
          auditQueue,
        });
        pendingEdges.push({ parentId: anchorMember.id, childId: createdLine0.id });
      } else if (anchorMember && anchorRelationType === 'AS_SIBLING_OF_ANCHOR') {
        for (const pId of [anchorMember.father_id, anchorMember.mother_id].filter(Boolean)) {
          await assertNoCycle(tx, { tenantId, parentId: pId, childId: createdLine0.id, pendingEdges, isNewChild: true });
          await upsertParentageFast(tx, {
            tenantId,
            parentId: pId,
            childId: createdLine0.id,
            relationshipType: 'BIOLOGICAL',
            unionId: anchorMember.parent_union_id || null,
            actorId,
            ticketId,
            correlationId,
            isNewChild: true,
            relativeLevel: 0,
            auditQueue,
          });
          pendingEdges.push({ parentId: pId, childId: createdLine0.id });
        }
      } else if (anchorMember && anchorRelationType === 'AS_SPOUSE_OF_ANCHOR') {
        const anchorIsMale = anchorMember.gender !== 'NU';
        const anchorMarriage = await tx.marriages.create({
          data: {
            tenant_id: tenantId,
            husband_id: anchorIsMale ? anchorMember.id : createdLine0.id,
            wife_id: anchorIsMale ? createdLine0.id : anchorMember.id,
            status: 'DANG_KET_HON',
            changed_by: actorId,
          },
        });
        marriageCache.set(anchorMarriage.id, anchorMarriage);
      }
    }
  }

  const createMarriageIfReady = async (spouse) => {
    if (marriageMap.has(spouse.union_id)) return marriageCache.get(marriageMap.get(spouse.union_id));
    const ownerId = ownerIdOf(spouse.owner_node_id, memberMap);
    const spouseId = memberMap.get('spouse:' + spouse.union_id);
    if (!ownerId || !spouseId) return null;

    const owner = memberCache.get(ownerId);
    const ownerMale = (owner && owner.gender) !== 'NU';
    const marriage = await tx.marriages.create({
      data: {
        tenant_id: tenantId,
        husband_id: ownerMale ? ownerId : spouseId,
        wife_id: ownerMale ? spouseId : ownerId,
        husband_marriage_order: ownerMale ? Number(spouse.owner_marriage_order || 1) : 1,
        wife_marriage_order: ownerMale ? 1 : Number(spouse.owner_marriage_order || 1),
        status: 'DANG_KET_HON',
        changed_by: actorId,
      },
    });
    marriageMap.set(spouse.union_id, marriage.id);
    marriageCache.set(marriage.id, marriage);

    auditQueue.push({
      tableName: 'marriages',
      recordId: marriage.id,
      action: 'THEM_MOI',
      tenantId,
      changedBy: actorId,
      correlationId,
      oldData: null,
      newData: {
        id: marriage.id,
        husband_id: marriage.husband_id,
        wife_id: marriage.wife_id,
        status: marriage.status,
      },
      changeReason: `Ghi nhận hôn nhân từ duyệt MFO Gate 2 (Ticket #${ticketId})`,
    });

    return marriage;
  };

  const t2 = Date.now();
  for (const spouse of spouses) {
    const smp = staging[spouse.union_id] || {};
    const spouseCreatorMemberId = smp.created_by_member_id || creatorMemberId || null;
    const created = await tx.members.create({
      data: {
        tenant_id: tenantId,
        full_name: smp.full_name || smp.partner_full_name,
        alias: smp.alias || null,
        gender: smp.gender || smp.partner_gender || 'NU',
        is_clan: requireClan(smp, 'người hôn phối'),
        branch_id: smp.branch_id || null,
        status: 'CHINH_THUC',
        is_alive: smp.is_alive !== false,
        birth_day: smp.birth_day || null,
        birth_month: smp.birth_month || null,
        birth_year: smp.birth_year || smp.partner_birth_year || null,
        is_birth_lunar: Boolean(smp.is_birth_lunar),
        birth_note: smp.birth_note || null,
        death_day: smp.death_day || null,
        death_month: smp.death_month || null,
        death_year: smp.death_year || null,
        is_death_lunar: Boolean(smp.is_death_lunar),
        death_note: smp.death_note || null,
        note: smp.note || null,
        created_by: actorId || null,
        created_by_member_id: spouseCreatorMemberId,
        changed_by: actorId,
      },
    });
    memberMap.set('spouse:' + spouse.union_id, created.id);
    memberCache.set(created.id, created);

    auditQueue.push({
      tableName: 'members',
      recordId: created.id,
      action: 'THEM_MOI',
      tenantId,
      changedBy: actorId,
      correlationId,
      oldData: null,
      newData: {
        id: created.id,
        full_name: created.full_name,
        gender: created.gender,
        is_clan: created.is_clan,
        status: created.status,
        created_by_member_id: created.created_by_member_id,
      },
      changeReason: `Tạo phối ngẫu mới từ duyệt MFO Gate 2 (Ticket #${ticketId})`,
    });
  }

  for (const spouse of spouses) {
    await createMarriageIfReady(spouse);
  }
  timings.create_nodes_marriages_ms = Date.now() - t2;

  const t3 = Date.now();
  for (const child of children) {
    const smp = staging[child.id] || {};
    let parentId = ownerIdOf(child.parent_node_id, memberMap);
    if (isUnanchored5LFlow && (!parentId || !memberCache.has(parentId) || memberCache.get(parentId)?.generation == null)) {
      const line0Id = memberMap.get('line-0') || memberMap.get('line0');
      if (line0Id && memberCache.get(line0Id)?.generation != null) {
        parentId = line0Id;
      }
    }
    if (!parentId) fail('Thiếu người đời trên để tính đời.', 422, 'MFO_GENERATION_REQUIRED');
    const parent = memberCache.get(parentId);
    const generation = isUnanchored5LFlow && (!parent || parent.generation == null)
      ? (() => { const base = Number(rootPayload.granted_generation ?? reviewBody.granted_generation ?? reviewBody.generation); if (!Number.isInteger(base) || base < 1) fail('Thiếu đời tuyệt đối (granted_generation >= 1) để tính đời con.', 422, 'GRANTED_GENERATION_REQUIRED'); return base + Number(child.depth || 1); })()
      : generationAfter(parent);

    const link = String(child.link || '');
    const unionKey = link.startsWith('union:') ? link.split(':')[1] : null;

    const ownerId = child.parent_member_id || ownerIdOf(child.parent_node_id, memberMap);
    const spouseId = child.spouse_member_id || (unionKey ? memberMap.get('spouse:' + unionKey) : null);

    let marriage = null;
    if (ownerId && spouseId) {
      marriage = Array.from(marriageCache.values()).find(
        (m) => (m.husband_id === ownerId && m.wife_id === spouseId) || (m.husband_id === spouseId && m.wife_id === ownerId)
      );
    }
    if (!marriage && unionKey && marriageMap.get(unionKey)) {
      marriage = marriageCache.get(marriageMap.get(unionKey));
    }
    if (!marriage && unionKey && !String(unionKey).startsWith('union-draft-')) {
      marriage = marriageCache.get(unionKey);
    }

    const unionId = marriage ? marriage.id : null;
    let fatherId = marriage ? marriage.husband_id : null;
    let motherId = marriage ? marriage.wife_id : null;

    if (!marriage && child.parent_node_id) {
      if (parent && parent.gender === 'NU') motherId = parentId;
      else fatherId = parentId;
    }

    refuseIfOnBook(existingMembers, { fullName: smp.full_name, fatherId, motherId });

    const childType = smp.child_type || 'CON_DE';
    const childCreatorMemberId = smp.created_by_member_id || creatorMemberId || null;

    const created = await tx.members.create({
      data: {
        tenant_id: tenantId,
        full_name: smp.full_name,
        alias: smp.alias || null,
        gender: smp.gender,
        generation,
        is_clan: requireClan(smp, 'người con'),
        branch_id: smp.branch_id || null,
        status: 'CHINH_THUC',
        is_alive: smp.is_alive !== false,
        child_type: mapParentageTypeToLegacyChildType(childType),
        birth_day: smp.birth_day || null,
        birth_month: smp.birth_month || null,
        birth_year: smp.birth_year || null,
        is_birth_lunar: Boolean(smp.is_birth_lunar),
        birth_note: smp.birth_note || null,
        death_day: smp.death_day || null,
        death_month: smp.death_month || null,
        death_year: smp.death_year || null,
        is_death_lunar: Boolean(smp.is_death_lunar),
        death_note: smp.death_note || null,
        sibling_seq: child.sibling_seq != null ? Number(child.sibling_seq) : null,
        parent_union_id: unionId,
        father_id: fatherId,
        mother_id: motherId,
        note: smp.is_anonymous ? '[UM] Khuyết danh tạo bởi MFO 5L' : (smp.note || null),
        created_by: actorId || null,
        created_by_member_id: childCreatorMemberId,
        changed_by: actorId,
      },
    });

    const childId = created.id;
    memberMap.set(child.id, childId);
    memberCache.set(childId, created);

    auditQueue.push({
      tableName: 'members',
      recordId: childId,
      action: 'THEM_MOI',
      tenantId,
      changedBy: actorId,
      correlationId,
      oldData: null,
      newData: {
        id: childId,
        full_name: created.full_name,
        gender: created.gender,
        generation: created.generation,
        is_clan: created.is_clan,
        status: created.status,
        father_id: created.father_id,
        mother_id: created.mother_id,
        parent_union_id: created.parent_union_id,
        child_type: created.child_type,
        created_by_member_id: created.created_by_member_id,
      },
      changeReason: `Tạo thành viên mới từ duyệt MFO Gate 2 (Ticket #${ticketId})`,
    });

    if (!['CON_DAU', 'CON_RE'].includes(childType)) {
      const parentageType = mapChildTypeToParentageType(childType);

      if (fatherId) {
        await assertNoCycle(tx, { tenantId, parentId: fatherId, childId, pendingEdges, isNewChild: true });
        await upsertParentageFast(tx, {
          tenantId,
          parentId: fatherId,
          childId,
          relationshipType: parentageType,
          unionId,
          actorId,
          ticketId,
          correlationId,
          isNewChild: true,
          relativeLevel: child.depth != null ? Number(child.depth) : 1,
          auditQueue,
        });
        pendingEdges.push({ parentId: fatherId, childId });
      }

      if (motherId) {
        await assertNoCycle(tx, { tenantId, parentId: motherId, childId, pendingEdges, isNewChild: true });
        await upsertParentageFast(tx, {
          tenantId,
          parentId: motherId,
          childId,
          relationshipType: parentageType,
          unionId,
          actorId,
          ticketId,
          correlationId,
          isNewChild: true,
          relativeLevel: child.depth != null ? Number(child.depth) : 1,
          auditQueue,
        });
        pendingEdges.push({ parentId: motherId, childId });
      }
    }

    for (const spouse of spouses) {
      if (spouse.owner_node_id === child.id) {
        await createMarriageIfReady(spouse);
      }
    }
  }
  timings.dual_write_new_children_ms = Date.now() - t3;

  const t4 = Date.now();
  for (const row of assigned) {
    const unionId = marriageMap.get(row.union_id) || null;
    if (!row.member_id || !unionId) continue;
    const marriage = marriageCache.get(unionId);
    const fatherId = marriage && marriage.husband_id ? marriage.husband_id : null;
    const motherId = marriage && marriage.wife_id ? marriage.wife_id : null;
    const oldMemberData = memberCache.get(row.member_id);

    await supersedeChildEdgesSafely(tx, {
      tenantId,
      childId: row.member_id,
      keepParentIds: [fatherId, motherId],
      actorId,
      ticketId,
      correlationId,
      auditQueue,
    });

    const updatedMember = await tx.members.update({
      where: { id: row.member_id },
      data: {
        parent_union_id: unionId,
        father_id: fatherId,
        mother_id: motherId,
        sibling_seq: row.sibling_seq != null ? Number(row.sibling_seq) : null,
        changed_by: actorId,
      },
      select: { id: true, child_type: true, father_id: true, mother_id: true, parent_union_id: true, sibling_seq: true },
    });

    auditQueue.push({
      tableName: 'members',
      recordId: row.member_id,
      action: 'CAP_NHAT',
      tenantId,
      changedBy: actorId,
      correlationId,
      oldData: {
        father_id: oldMemberData?.father_id || null,
        mother_id: oldMemberData?.mother_id || null,
        parent_union_id: oldMemberData?.parent_union_id || null,
      },
      newData: {
        father_id: updatedMember.father_id,
        mother_id: updatedMember.mother_id,
        parent_union_id: updatedMember.parent_union_id,
      },
      changeReason: `Cập nhật gắn con sẵn có vào hôn nhân mới qua MFO Gate 2 (Ticket #${ticketId})`,
    });

    const childType = updatedMember.child_type || 'CON_DE';
    if (!['CON_DAU', 'CON_RE'].includes(childType)) {
      const parentageType = mapChildTypeToParentageType(childType);

      if (fatherId) {
        await assertNoCycle(tx, { tenantId, parentId: fatherId, childId: row.member_id, pendingEdges, isNewChild: false });
        await upsertParentageFast(tx, {
          tenantId,
          parentId: fatherId,
          childId: row.member_id,
          relationshipType: parentageType,
          unionId,
          actorId,
          ticketId,
          correlationId,
          isNewChild: false,
          auditQueue,
        });
        pendingEdges.push({ parentId: fatherId, childId: row.member_id });
      }

      if (motherId) {
        await assertNoCycle(tx, { tenantId, parentId: motherId, childId: row.member_id, pendingEdges, isNewChild: false });
        await upsertParentageFast(tx, {
          tenantId,
          parentId: motherId,
          childId: row.member_id,
          relationshipType: parentageType,
          unionId,
          actorId,
          ticketId,
          correlationId,
          isNewChild: false,
          auditQueue,
        });
        pendingEdges.push({ parentId: motherId, childId: row.member_id });
      }
    }
  }
  timings.assigned_children_ms = Date.now() - t4;

  const t5 = Date.now();
  if (auditQueue.length > 0) {
    if (typeof tx.audit_logs?.createMany === 'function') {
      const auditPayload = auditQueue.map((item) => ({
        tenant_id: item.tenantId,
        table_name: item.tableName,
        record_id: item.recordId,
        action: item.action,
        changed_by: item.changedBy || null,
        change_reason: item.changeReason || null,
        old_data: item.oldData || null,
        new_data: item.newData || null,
        correlation_id: item.correlationId || null,
        created_at: new Date(),
      }));

      await tx.audit_logs.createMany({
        data: auditPayload,
      });
    } else if (audit && typeof audit.create === 'function') {
      const CHUNK_SIZE = 25;
      for (let i = 0; i < auditQueue.length; i += CHUNK_SIZE) {
        const chunk = auditQueue.slice(i, i + CHUNK_SIZE);
        await Promise.all(chunk.map((item) => audit.create(tx, item)));
      }
    }
  }
  timings.audit_flush_ms = Date.now() - t5;
  timings.total_gate2_ms = Date.now() - tStart;

  console.info('[PERF_GATE2_BREAKDOWN]', {
    ticketId,
    tenantId,
    timings,
    metrics: {
      newChildrenCount: children.length,
      spousesCount: spouses.length,
      assignedCount: assigned.length,
      auditCount: auditQueue.length,
      edgesChecked: pendingEdges.length,
    },
  });

  return {
    resolved_anchor_member_id: isUnanchored5LFlow ? null : resolvedAnchorMemberId,
    same_person_attribute_diff: samePersonAttributeDiff,
    created_member_ids: Array.from(new Set(memberMap.values())),
    created_marriage_ids: Array.from(marriageMap.values()),
  };
}

module.exports = { executeGate2DbMutation };
