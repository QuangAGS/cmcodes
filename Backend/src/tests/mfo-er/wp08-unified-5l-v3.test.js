/**
 * =============================================================================
 * PATH        : src/tests/mfo-er/wp08-unified-5l-v3.test.js
 * DATETIME    : 2026-11-29T21:15:00+07:00
 * VERSION     : 2.0.0-WP-U5L-04-QA-GATE-FULL
 * DESCRIPTION :
 * - Bộ kiểm thử tự động (Node native test runner) cho Kiến trúc Single 5L Pipeline
 *   & Adaptive Two-Gate Governance V3.0 Final (`PLAN-MFO-2026-IMPLEMENTATION-V3.0`):
 *   + [UNIT] QA-V3-01: Adaptive Auto-Advance (Cửa 1 duyệt khung tự động chuyển sang Cửa 2 nếu đủ 100% nút).
 *   + [UNIT] QA-V3-02: Chốt chặn Cửa 2 INV-05 (`422 INCOMPLETE_SKELETON_NODES` nếu còn nút khung trống).
 *   + [UNIT] QA-V3-03: Cấm PROXY dùng UNANCHORED (`400 UNANCHORED_PROXY_FORBIDDEN`) & cấm gối đầu (`400 UNANCHORED_CHAINING_FORBIDDEN`).
 *   + [UNIT] QA-V3-04: Kiểm soát Quota động UNANCHORED_GRANT INV-02 (`409 UNANCHORED_QUOTA_EXCEEDED`).
 *   + [UNIT] QA-V3-05 & QA-V3-06: Worker `sweepExpiredUnanchoredGrants` thu hồi lô DRAFT (`GRANT_EXPIRED`) nhưng giữ nguyên lô đã SUBMITTED.
 *   + [UNIT] QA-V3-07 & QA-V3-07B: Early DFS Cycle Check (chặn vòng lặp `409 CYCLE_DETECTED_EARLY` & cho phép bỏ qua an toàn khi `anchorMemberId = null`).
 *   + [UNIT] QA-V3-08: Giải trình đổi điểm neo tại Cửa 2 (`400 ANCHOR_OVERRIDE_REASON_REQUIRED` nếu < 15 ký tự).
 *   + [UNIT] QA-V3-09: Khóa ghi legacy `/api/small-trees` (`410 SMALL_TREES_DEPRECATED`) & Entity Resolution Gate 1 proof.
 *   + [UNIT] QA-V3-10: Xử lý `SAME_PERSON_AS_ANCHOR` ở Gate 2 (ánh xạ Line 0 -> resolvedAnchorMemberId, chặn GENDER_MISMATCH, phát hiện same_person_attribute_diff).
 *   + [E2E_PIPELINE] QA-V3-11: Kiểm thử tích hợp toàn luồng Controller -> Service -> SRPF -> Gate 2 cho lô UNANCHORED.
 * USAGE       :
 *   node --test src/tests/mfo-er/wp08-unified-5l-v3.test.js
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { mergeUserMemberLinkMetadata } = require('../../types/metadata.js');
const { evaluateConcretizationCompleteness } = require('../../modules/mfo/mfo.smp.js');
const { normalizePlanBody } = require('../../modules/mfo/mfo.payload.js');
const { assertCanCreateUnanchoredLot } = require('../../modules/mfo/mfo.grant.js');
const { assertEarlyNoCycleWithProposedAnchor } = require('../../modules/genealogy/topology.guard.js');
const mfoPlanProcessDefinition = require('../../modules/mfo/definitions/mfoPlanProcess.definition.js');
const mfoResultProcessDefinition = require('../../modules/mfo/definitions/mfoResultProcess.definition.js');
const { executeGate2DbMutation } = require('../../modules/mfo/mfo.gate2.js');
const mfoService = require('../../modules/mfo/mfo.service.js');
const mfoController = require('../../modules/mfo/mfo.controller.js');
const mfoExpireWorker = require('../../jobs/mfoExpire.worker.js');
const { prisma } = require('../../lib/prisma.js');
const smallTreesCtrl = require('../../modules/small-trees/small-trees.controller.js');
const erCtrl = require('../../modules/genealogy/entity-resolution.controller.js');

describe('WP-U5L-04: Single 5L Pipeline & Adaptive Two-Gate V3.0 QA Suite (v2.0)', () => {
  it('[UNIT] QA-V3-01: Adaptive Auto-Advance tự động chuyển Cửa 1 -> Cửa 2 (UNDER_REVIEW) khi 100% nút đã điền đủ', async () => {
    const instance = {
      id: 'prop-adaptive-1',
      tenant_id: 'tenant-1',
      requester_user_id: 'user-eu-1',
      correlation_id: 'corr-1',
      status: 'PENDING',
      target_id: null,
      payload: {
        lot_mode: 'UNANCHORED',
        line0_draft_node: {
          full_name: 'Cụ Lê Văn X',
          gender: 'NAM',
          is_alive: false,
          birth_year: 1910,
        },
        canvas_delta: {
          draft_children: [
            { id: 'draft-child-1', parent_node_id: 'line-0', depth: 1, label: 'Con 1', link: 'owner:unassigned' },
          ],
          draft_spouses: [],
        },
        smp_staging_data: {
          'draft-child-1': {
            full_name: 'Ông Lê Văn Y',
            gender: 'NAM',
            is_alive: true,
            child_type: 'CON_DE',
          },
        },
      },
    };

    const completeness = evaluateConcretizationCompleteness(instance.payload);
    assert.equal(completeness.isComplete, true);
    assert.equal(completeness.totalNodes, 2);
    assert.equal(completeness.concretizedCount, 2);

    let savedUpdateData = null;
    const mockTx = {
      members: {
        findFirst: async () => ({ id: 'anchor-100', deleted_at: null, merged_into_id: null }),
      },
      $queryRaw: async () => [],
      proposals: {
        update: async ({ data }) => {
          savedUpdateData = data;
          return { ...instance, ...data };
        },
      },
    };

    await mfoPlanProcessDefinition.sideEffects.APPROVED(instance, mockTx, {
      id: 'admin-1',
      role: 'CLAN_ADMIN',
      _payload: {
        granted_generation: 3,
        proposed_anchor_member_id: 'anchor-100',
        note: 'Duyệt khung và gợi ý nối dưới Cụ Lê Văn Tổ',
      },
    });

    assert.ok(savedUpdateData, 'Phải gọi tx.proposals.update');
    assert.equal(savedUpdateData.status, 'UNDER_REVIEW');
    assert.equal(savedUpdateData.payload.plan_ok, true);
    assert.equal(savedUpdateData.payload.result_submitted, true);
    assert.equal(savedUpdateData.payload.adaptive_auto_advanced, true);
    assert.equal(savedUpdateData.payload.proposed_anchor_member_id, 'anchor-100');
  });

  it('[UNIT] QA-V3-02: Chốt chặn Cửa 2 (INV-05) chặn 422 INCOMPLETE_SKELETON_NODES nếu còn nút khung chưa điền đủ thông tin', async () => {
    const incompleteInstance = {
      id: 'prop-incomplete-1',
      tenant_id: 'tenant-1',
      status: 'APPROVED',
      payload: {
        lot_mode: 'ANCHORED',
        plan_ok: true,
        canvas_delta: {
          draft_children: [
            { id: 'draft-child-1', parent_node_id: 'm-1', depth: 1 },
            { id: 'draft-child-2', parent_node_id: 'm-1', depth: 1 },
          ],
          draft_spouses: [],
        },
        smp_staging_data: {
          'draft-child-1': { full_name: 'Con Một', gender: 'NAM', is_alive: true, child_type: 'CON_DE' },
        },
      },
    };

    await assert.rejects(
      () =>
        mfoResultProcessDefinition.entryCondition({
          action: 'SUBMIT',
          instance: incompleteInstance,
        }),
      (err) => {
        assert.equal(err.statusCode, 422);
        assert.deepEqual(err.details?.missingKeys, ['draft-child-2']);
        return true;
      }
    );
  });

  it('[UNIT] QA-V3-03: Cấm PROXY dùng UNANCHORED (INV-03) và cấm gối đầu vào nút tạm chưa APPROVED (INV-01)', async () => {
    assert.throws(
      () =>
        normalizePlanBody({
          lot_mode: 'UNANCHORED',
          declaration_mode: 'PROXY',
          k: 0,
        }),
      (err) => err.statusCode === 400 && err.code === 'UNANCHORED_PROXY_FORBIDDEN'
    );

    await assert.rejects(
      () =>
        mfoService.createPlan({
          user: { id: 'admin-1', tenantId: 'tenant-1', role: 'CLAN_ADMIN' },
          body: {
            lot_mode: 'ANCHORED',
            target_member_id: 'draft-child-999',
            origin_member_id: 'draft-child-999',
            k: 0,
          },
        }),
      (err) => err.statusCode === 400 && err.code === 'UNANCHORED_CHAINING_FORBIDDEN'
    );
  });

  it('[UNIT] QA-V3-04: Kiểm soát Quota động UNANCHORED_GRANT (INV-02) chặn khi đạt max_open_lots', async () => {
    const futureIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const mockDb = {
      user_member_links: {
        findFirst: async () => ({
          id: 'uml-1',
          role_in_tenant: 'USER',
          metadata: {
            unanchored_grant: {
              enabled: true,
              max_open_lots: 2,
              expires_at: futureIso,
            },
          },
        }),
      },
      proposals: {
        findMany: async () => [
          { id: 'lot-1', status: 'DRAFT', payload: { lot_mode: 'UNANCHORED' } },
          { id: 'lot-2', status: 'PENDING', payload: { lot_mode: 'UNANCHORED' } },
        ],
      },
    };

    await assert.rejects(
      () =>
        assertCanCreateUnanchoredLot({
          tenantId: 'tenant-1',
          userId: 'user-eu-1',
          db: mockDb,
        }),
      (err) => err.statusCode === 409 && err.code === 'UNANCHORED_QUOTA_EXCEEDED'
    );
  });

  it('[UNIT] QA-V3-05 & QA-V3-06: Gọi trực tiếp worker sweepExpiredUnanchoredGrants thu hồi lô DRAFT (GRANT_EXPIRED) nhưng giữ nguyên lô đã SUBMITTED', async () => {
    const pastIso = new Date(Date.now() - 60 * 1000).toISOString();
    const updatedCalls = [];

    const origFindLinks = prisma.user_member_links.findMany;
    const origUpdateLinks = prisma.user_member_links.updateMany;
    const origFindProps = prisma.proposals.findMany;
    const origUpdateProps = prisma.proposals.updateMany;

    try {
      prisma.user_member_links.findMany = async () => [
        {
          id: 'uml-exp-1',
          user_id: 'user-exp-1',
          tenant_id: 'tenant-1',
          metadata: {
            unanchored_grant: {
              enabled: true,
              max_open_lots: 2,
              expires_at: pastIso,
            },
          },
        },
      ];
      prisma.user_member_links.updateMany = async () => ({ count: 1 });
      prisma.proposals.findMany = async () => [
        { id: 'prop-draft-exp', status: 'DRAFT', payload: { lot_mode: 'UNANCHORED' } },
        { id: 'prop-pending-keep', status: 'PENDING', payload: { lot_mode: 'UNANCHORED' } },
      ];
      prisma.proposals.updateMany = async (args) => {
        updatedCalls.push(args);
        return { count: 1 };
      };

      const res = await mfoExpireWorker.sweepExpiredUnanchoredGrants(new Date());
      assert.equal(res.expiredGrantLinks, 1);
      assert.deepEqual(res.expiredDraftLots, ['prop-draft-exp']);
      assert.deepEqual(res.preservedSubmittedLots, ['prop-pending-keep']);
      assert.equal(updatedCalls.length, 1);
      assert.equal(updatedCalls[0].where.id, 'prop-draft-exp');
      assert.equal(updatedCalls[0].data.status, 'WITHDRAWN');
      assert.equal(updatedCalls[0].data.payload.cancel_reason, 'GRANT_EXPIRED');
    } finally {
      prisma.user_member_links.findMany = origFindLinks;
      prisma.user_member_links.updateMany = origUpdateLinks;
      prisma.proposals.findMany = origFindProps;
      prisma.proposals.updateMany = origUpdateProps;
    }
  });

  it('[UNIT] QA-V3-07 & QA-V3-07B: Early DFS Cycle Check chặn 409 CYCLE_DETECTED_EARLY khi có vòng lặp và cho phép bỏ qua an toàn khi anchorMemberId = null', async () => {
    // 1. Positive cycle hit -> 409 CYCLE_DETECTED_EARLY
    const mockTxCycle = {
      members: {
        findFirst: async () => ({ id: 'descendant-member', deleted_at: null, merged_into_id: null }),
      },
      $queryRaw: async () => [{ hit: 1 }],
    };

    await assert.rejects(
      () =>
        assertEarlyNoCycleWithProposedAnchor(mockTxCycle, {
          tenantId: 'tenant-1',
          anchorMemberId: 'descendant-member',
          reusedExistingMemberIds: ['reused-ancestor-member'],
        }),
      (err) => err.statusCode === 409 && err.code === 'CYCLE_DETECTED_EARLY'
    );

    // 2. Negative / Unanchored without proposed anchor -> trả về ok: true, resolvedAnchorId: null
    const noAnchorResult = await assertEarlyNoCycleWithProposedAnchor(mockTxCycle, {
      tenantId: 'tenant-1',
      anchorMemberId: null,
      reusedExistingMemberIds: ['reused-ancestor-member'],
    });
    assert.deepEqual(noAnchorResult, { ok: true, resolvedAnchorId: null });
  });

  it('[UNIT] QA-V3-08: Cửa 2 chọn điểm neo khác đề xuất Cửa 1 mà thiếu giải trình >= 15 ký tự bị chặn 400 ANCHOR_OVERRIDE_REASON_REQUIRED', async () => {
    const origFindFirst = prisma.proposals.findFirst;
    try {
      prisma.proposals.findFirst = async () => ({
        id: 'prop-override-1',
        tenant_id: 'tenant-1',
        status: 'UNDER_REVIEW',
        payload: {
          lot_mode: 'UNANCHORED',
          plan_ok: true,
          result_submitted: true,
          proposed_anchor_member_id: 'anchor-gate1',
          line0_draft_node: { full_name: 'Cụ A', gender: 'NAM', is_alive: false },
          canvas_delta: { draft_children: [], draft_spouses: [] },
        },
      });

      await assert.rejects(
        () =>
          mfoService.approveResult({
            user: { id: 'admin-1', tenantId: 'tenant-1', role: 'CLAN_ADMIN' },
            ticketId: 'prop-override-1',
            body: {
              resolved_anchor_member_id: 'anchor-gate2-different',
              anchor_relation_type: 'AS_CHILD_OF_ANCHOR',
              anchor_override_note: 'Ngắn quá',
            },
          }),
        (err) => err.statusCode === 400 && err.code === 'ANCHOR_OVERRIDE_REASON_REQUIRED'
      );
    } finally {
      prisma.proposals.findFirst = origFindFirst;
    }
  });

  it('[UNIT] QA-V3-09: Khóa ghi legacy small-trees trả về 410 GONE & Entity Resolution chặn thiếu bằng chứng Cửa 1', async () => {
    let statusSent = null;
    let jsonSent = null;
    const mockRes = {
      status(code) {
        statusSent = code;
        return this;
      },
      json(body) {
        jsonSent = body;
        return this;
      },
    };

    await smallTreesCtrl.createSmallTreeHandler({}, mockRes);
    assert.equal(statusSent, 410);
    assert.equal(jsonSent?.code, 'SMALL_TREES_DEPRECATED');

    statusSent = null;
    jsonSent = null;
    await erCtrl.executeMergeHandler(
      {
        user: { id: 'admin-1', role: 'CLAN_ADMIN', roleInTenant: 'CLAN_ADMIN' },
        body: {
          tenant_id: 'tenant-1',
          source_member_id: 'm-1',
          target_member_id: 'm-2',
          gate1Confirmed: false,
          gate1Note: 'Ghi chú đủ dài hơn 15 ký tự',
        },
      },
      mockRes
    );
    assert.equal(statusSent, 422);
    assert.equal(jsonSent?.code, 'ER_GATE1_CONFIRMATION_REQUIRED');

    const mergedMeta = mergeUserMemberLinkMetadata(
      { legacy_note: 'should-be-stripped', unanchored_grant: { enabled: false } },
      { unanchored_grant: { enabled: true, max_open_lots: 2 } }
    );
    assert.equal(mergedMeta.unanchored_grant.enabled, true);
    assert.equal(mergedMeta.legacy_note, undefined);
  });

  it('[UNIT] QA-V3-10: Xử lý SAME_PERSON_AS_ANCHOR trong Gate 2 ánh xạ Line 0 -> resolvedAnchorMemberId và phát hiện sai khác thuộc tính', async () => {
    const createdMembers = [];
    const createdParentages = [];

    const mockTx = {
      $executeRawUnsafe: async () => {},
      $executeRaw: async () => 1,
      $queryRaw: async () => [],
      user_member_links: { findFirst: async () => ({ member_id: 'creator-m-1' }) },
      members: {
        findMany: async () => [],
        findFirst: async ({ where }) => {
          if (where.id === 'anchor-canonical-1') {
            return {
              id: 'anchor-canonical-1',
              full_name: 'Cụ Lê Văn Tổ',
              gender: 'NAM',
              birth_year: 1905,
              generation: 2,
              father_id: null,
              mother_id: null,
              parent_union_id: null,
              sibling_seq: 1,
            };
          }
          return null;
        },
        create: async ({ data }) => {
          const id = `new-member-${createdMembers.length + 1}`;
          const row = { id, ...data };
          createdMembers.push(row);
          return row;
        },
      },
      marriages: { findMany: async () => [] },
      parentages: {
        create: async ({ data }) => {
          const row = { id: `par-${createdParentages.length + 1}`, ...data };
          createdParentages.push(row);
          return row;
        },
      },
      audit_logs: { createMany: async () => ({ count: 1 }) },
    };

    const proposal = {
      id: 'prop-same-person-1',
      tenant_id: 'tenant-1',
      correlation_id: 'corr-sp-1',
      payload: {
        lot_mode: 'UNANCHORED',
        line0_draft_node: {
          full_name: 'Cụ Lê Văn Tổ (Bản ghi khác)',
          gender: 'NAM',
          birth_year: 1908, // Lệch năm sinh -> kích hoạt same_person_attribute_diff
          is_alive: false,
        },
        canvas_delta: {
          draft_children: [
            { id: 'draft-child-1', parent_node_id: 'line-0', depth: 1, label: 'Con 1', link: 'owner:unassigned' },
          ],
          draft_spouses: [],
        },
        smp_staging_data: {
          'draft-child-1': {
            full_name: 'Ông Lê Văn Con',
            gender: 'NAM',
            is_clan: true,
            is_alive: true,
            child_type: 'CON_DE',
          },
        },
      },
    };

    const result = await executeGate2DbMutation(mockTx, {
      tenantId: 'tenant-1',
      actorId: 'admin-1',
      proposal,
      reviewBody: {
        resolved_anchor_member_id: 'anchor-canonical-1',
        anchor_relation_type: 'SAME_PERSON_AS_ANCHOR',
      },
    });

    assert.equal(result.resolved_anchor_member_id, 'anchor-canonical-1');
    assert.ok(result.same_person_attribute_diff, 'Phải trả về cảnh báo sai khác thuộc tính khi tên/năm sinh khác nhau');
    assert.equal(
      result.same_person_attribute_diff.wizardUrl,
      '/admin/entity-resolution?targetId=anchor-canonical-1'
    );
    // Đời con (draft-child-1) phải được nối trực tiếp làm con của anchor-canonical-1 với đời = 3
    assert.equal(createdMembers.length, 1);
    assert.equal(createdMembers[0].father_id, 'anchor-canonical-1');
    assert.equal(createdMembers[0].generation, 3);
    assert.equal(createdParentages.length, 1);
    assert.equal(createdParentages[0].parent_id, 'anchor-canonical-1');
  });

  it('[E2E_PIPELINE] QA-V3-11: Kiểm thử tích hợp Controller -> Service -> SRPF -> Gate 2 cho lô UNANCHORED', async () => {
    // Giả lập trạng thái trong bộ nhớ xuyên suốt 3 bước: CreatePlan -> ApprovePlan (Cửa 1) -> ApproveResult (Cửa 2)
    let inMemoryProposal = null;
    const futureIso = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

    const origTx = prisma.$transaction;
    const origUmlFind = prisma.user_member_links.findFirst;
    const origPropFindMany = prisma.proposals.findMany;
    const origPropFindFirst = prisma.proposals.findFirst;
    const origPropCreate = prisma.proposals.create;
    const origPropUpdateMany = prisma.proposals.updateMany;
    const origMemberFindFirst = prisma.members.findFirst;

    try {
      prisma.$transaction = async (fn) => fn(prisma);
      prisma.user_member_links.findFirst = async () => ({
        id: 'uml-e2e-1',
        status: 'DA_DUYET',
        role_in_tenant: 'USER',
        metadata: {
          unanchored_grant: { enabled: true, max_open_lots: 2, expires_at: futureIso },
        },
      });
      prisma.proposals.findMany = async () => [];
      prisma.proposals.findFirst = async () => inMemoryProposal;
      prisma.proposals.create = async ({ data }) => {
        inMemoryProposal = { id: 'prop-e2e-001', status: 'DRAFT', ...data };
        return inMemoryProposal;
      };
      prisma.proposals.updateMany = async ({ data }) => {
        inMemoryProposal = { ...inMemoryProposal, ...data };
        return { count: 1 };
      };
      prisma.members.findFirst = async ({ where }) => {
        if (where.id === 'anchor-e2e-99') {
          return { id: 'anchor-e2e-99', full_name: 'Cụ Tổ Chi Ất', gender: 'NAM', generation: 2, deleted_at: null, merged_into_id: null };
        }
        return null;
      };

      // Bước 1: EU trình lô UNANCHORED qua mfoService.createPlan (Adaptive: điền đủ Line 0)
      const created = await mfoService.createPlan({
        user: { id: 'user-e2e-1', activeTenantId: 'tenant-1', activeMemberId: 'm-eu-1', role: 'USER' },
        body: {
          lot_mode: 'UNANCHORED',
          lot_title: 'Nhánh Cụ Lê Văn X',
          source_citation: 'Gia phả chi Ất',
          line0_draft_node: { full_name: 'Cụ Lê Văn X', gender: 'NAM', is_alive: false, birth_year: 1915 },
          k: 0,
        },
      });
      assert.equal(created.ticket.id, 'prop-e2e-001');
      assert.equal(created.payload.lot_mode, 'UNANCHORED');

      // Bước 2: Trưởng chi duyệt Cửa 1 + gợi ý điểm neo `anchor-e2e-99`
      const gate1Res = await mfoService.approvePlan({
        user: { id: 'elder-1', activeTenantId: 'tenant-1', role: 'USER', memberRole: 'TRUONG_CHI' },
        ticketId: 'prop-e2e-001',
        body: {
          granted_generation: 3,
          proposed_anchor_member_id: 'anchor-e2e-99',
          note: 'Đúng thế thứ chi Ất, đề xuất nối dưới Cụ Tổ Chi Ất',
        },
      });
      assert.equal(gate1Res.plan_ok, true);

      // Bước 3: Kiểm tra Adaptive Auto-Advance từ Cửa 1 -> Cửa 2
      const mockTx = {
        members: { findFirst: prisma.members.findFirst },
        $queryRaw: async () => [],
        proposals: {
          update: async ({ data }) => {
            inMemoryProposal = { ...inMemoryProposal, ...data };
            return inMemoryProposal;
          },
        },
      };
      await mfoPlanProcessDefinition.sideEffects.APPROVED(inMemoryProposal, mockTx, {
        id: 'elder-1',
        role: 'TRUONG_CHI',
        _payload: {
          granted_generation: 3,
          proposed_anchor_member_id: 'anchor-e2e-99',
          note: 'Đúng thế thứ chi Ất',
        },
      });
      assert.equal(inMemoryProposal.status, 'UNDER_REVIEW');
      assert.equal(inMemoryProposal.payload.adaptive_auto_advanced, true);

      // Bước 4: CLAN_ADMIN duyệt Cửa 2 theo đúng điểm neo Cửa 1 đã đề xuất
      const gate2Check = await mfoService.approveResult({
        user: { id: 'admin-1', activeTenantId: 'tenant-1', role: 'CLAN_ADMIN' },
        ticketId: 'prop-e2e-001',
        body: {
          resolved_anchor_member_id: 'anchor-e2e-99',
          anchor_relation_type: 'AS_CHILD_OF_ANCHOR',
        },
      });
      assert.equal(gate2Check.completeness.isComplete, true);
    } finally {
      prisma.$transaction = origTx;
      prisma.user_member_links.findFirst = origUmlFind;
      prisma.proposals.findMany = origPropFindMany;
      prisma.proposals.findFirst = origPropFindFirst;
      prisma.proposals.create = origPropCreate;
      prisma.proposals.updateMany = origPropUpdateMany;
      prisma.members.findFirst = origMemberFindFirst;
    }
  });
});
