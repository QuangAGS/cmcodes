/**
 * CHANGELOGS:
 * - 2026-12-29 (Phase 2 patch, CODE-GAP-09): Bổ sung entryCondition Fail-Closed (HTTP 422) cho RETURN_FOR_REVISION Cửa 2 (bắt buộc lý do hoặc bút phê review_scs) và SUBMIT lại từ NEEDS_REVISION (bắt buộc requester_item_replies) (Tuân thủ QX Q1-Q4).
 */
const { readPersistedMfoFlowId } = require('../mfo.payload.js');
/**
 * PATH       : Backend/src/modules/mfo/definitions/mfoResultProcess.definition.js
 * DATETIME   : 2026-12-01T23:20:00+07:00
 * VERSION    : 3.4.0-UNIFIED-E2E-V2.1
 * DESCRIPTION:
 * - Bước 2: Tinh giản payload khi update proposals ở Gate 2 (không duplicate các trường snapshot nặng thừa).
 * - Chuẩn hóa và làm gọn audit log cho sideEffect APPROVED.
 * - Bổ sung timing log chi tiết [SRPF_APPROVED_BREAKDOWN] để xác định chính xác độ trễ từng phần trong transaction.
 * - Bảo toàn 100% ma trận chuyển dịch trạng thái, context guards, entry conditions và logic ghi sổ executeGate2DbMutation.
 *
 * CHANGE LOG:
 * - 2026-11-02T08:30:00+07:00 | 3.2.0 | Tinh giản payload proposals.update, chuẩn hóa audit và gắn timing log APPROVED.
 * - 2026-10-30T17:55:00+07:00 | 3.1.0 | Tích hợp audit.create vào các sideEffects của MFO_RESULT trên bảng proposals.
 * - 2026-10-26T10:37:00+07:00 | 3.0.2 | Thêm: xoá hạn ngay trong ghi sổ. Bỏ: chỉ xoá ở bước sau. Giữ: trạng thái đã duyệt. Lý do: hạn còn sau khi ghi sổ.
 * - 2026-10-22T10:59:00+07:00 | 3.0.1 | Thêm: trả sửa ghi NEEDS_REVISION và hạ result_submitted. Bỏ: header thứ hai. Giữ: ghi sổ chỉ lúc APPROVED. Lý do: hai header làm mất dấu vết.
 */
'use strict';

const { audit } = require('../../../lib/prisma.js');
const { SRPF_STATES } = require('../../../shared/frameworks/srpf/constants/states');
const { SRPF_ACTIONS } = require('../../../shared/frameworks/srpf/constants/actions');
const { srpfError, SRPF_ERROR_CODES } = require('../../../shared/frameworks/srpf/errors/srpfCreateError');
const { executeGate2DbMutation } = require('../mfo.gate2');
const { evaluateConcretizationCompleteness } = require('../mfo.smp.js');

const { recordSubmission, recordReview } = require('../mfo.history.js');

const PROCESS_TYPE = 'MFO_RESULT';

const mfoResultProcessDefinition = Object.freeze({
  processType: PROCESS_TYPE,
  targetTicketTypes: ['MFO_REVIEW', 'BRANCH_REVIEW'],

  /**
   * Custom Instance Resolver giúp SRPF Executor định vị đúng row trong DB proposals
   * <2026-10-12T09:25:00+07:00> Bỏ MFO_RESULT khỏi in. Enum proposal_ticket_type không có giá trị này.
   */
  async resolveInstance(tx, instanceId) {
    const row = await tx.proposals.findFirst({
      where: {
        id: instanceId,
        ticket_type: { in: ['MFO_REVIEW', 'BRANCH_REVIEW'] },
        deleted_at: null,
      },
    });
    if (!row) return null;
    return {
      ...row,
      currentState: row.status,
      _storage: 'proposals',
    };
  },

  // 1. MA TRẬN CHUYỂN DỊCH TRẠNG THÁI CỔNG 2
  transitions: {
    [SRPF_STATES.APPROVED]: {
      [SRPF_ACTIONS.SUBMIT]: SRPF_STATES.UNDER_REVIEW,
      [SRPF_ACTIONS.SAVE_DRAFT]: SRPF_STATES.APPROVED,
    },
    [SRPF_STATES.UNDER_REVIEW]: {
      [SRPF_ACTIONS.RETURN_FOR_REVISION]: SRPF_STATES.NEEDS_REVISION,
      [SRPF_ACTIONS.APPROVE]: SRPF_STATES.APPROVED,
      [SRPF_ACTIONS.REJECT]: SRPF_STATES.REJECTED,
    },
    [SRPF_STATES.NEEDS_REVISION]: {
      [SRPF_ACTIONS.SAVE_DRAFT]: SRPF_STATES.NEEDS_REVISION,
      [SRPF_ACTIONS.SUBMIT]: SRPF_STATES.UNDER_REVIEW,
      [SRPF_ACTIONS.REJECT]: SRPF_STATES.REJECTED,
    },
  },

  // 2. PHÂN QUYỀN VAI TRÒ
  contextGuards: {
    [SRPF_ACTIONS.SAVE_DRAFT]: ['MWL', 'FOUNDER', 'USER'],
    [SRPF_ACTIONS.SUBMIT]: ['MWL', 'FOUNDER', 'USER'],
    [SRPF_ACTIONS.RETURN_FOR_REVISION]: ['CLAN_ADMIN', 'SYSTEM_ADMIN'],
    [SRPF_ACTIONS.APPROVE]: ['CLAN_ADMIN', 'SYSTEM_ADMIN'],
    [SRPF_ACTIONS.REJECT]: ['CLAN_ADMIN', 'SYSTEM_ADMIN'],
  },

  // 3. ĐIỀU KIỆN ĐẦU VÀO
  async entryCondition({ action, payload = {}, instance }) {
    const currentPayload = instance.payload || {};
    
    if (!currentPayload.plan_ok) {
      throw srpfError(
        SRPF_ERROR_CODES.ENTRY_CONDITION_FAILED,
        'Khung 5L chưa được phê duyệt (chưa có plan_ok). Không thể thao tác Tờ khai Nghiệm thu!',
        { statusCode: 400 }
      );
    }
    if (action === SRPF_ACTIONS.SUBMIT || action === SRPF_ACTIONS.APPROVE) {
      const completeness = evaluateConcretizationCompleteness(currentPayload);
      if (!completeness.isComplete) {
        throw srpfError(
          SRPF_ERROR_CODES.ENTRY_CONDITION_FAILED,
          `Còn ${completeness.missingKeys.length} nút khung chưa đủ thông tin định danh (INV-05).`,
          { statusCode: 422, details: { missingKeys: completeness.missingKeys } }
        );
      }
    }

    if (action === SRPF_ACTIONS.RETURN_FOR_REVISION) {
      const reasonText = String(payload.reason || payload.note || '').trim();
      const reviewScs = Array.isArray(payload.review_scs) ? payload.review_scs : [];
      const hasScsAnnotation = reviewScs.some(
        (it) =>
          it &&
          (String(it.admin_note || it.note || '').trim().length > 0 ||
            (it.decision && String(it.decision).toUpperCase() !== 'ACCEPT'))
      );
      if (!reasonText && !hasScsAnnotation) {
        throw srpfError(
          SRPF_ERROR_CODES.ENTRY_CONDITION_FAILED,
          'Trả lại Tờ khai Cửa 2 để chỉnh sửa bắt buộc phải có lý do hoặc bút phê theo từng mục (review_scs)!',
          { statusCode: 422, code: 'REVISION_REASON_REQUIRED' }
        );
      }
    }

    if (action === SRPF_ACTIONS.SUBMIT && String(instance?.status || '').toUpperCase() === 'NEEDS_REVISION') {
      const hist = Array.isArray(currentPayload.submission_history) ? currentPayload.submission_history : [];
      const lastReview = [...hist]
        .reverse()
        .find((h) => Array.isArray(h?.review_scs) && h.review_scs.length > 0);
      const flaggedItems = (lastReview?.review_scs || []).filter(
        (it) =>
          it &&
          it.item_id &&
          (String(it.decision || '').toUpperCase() !== 'ACCEPT' || String(it.admin_note || '').trim().length > 0)
      );
      if (flaggedItems.length > 0) {
        const replies =
          payload.requester_item_replies && typeof payload.requester_item_replies === 'object'
            ? payload.requester_item_replies
            : {};
        const missingItemIds = flaggedItems
          .map((it) => String(it.item_id))
          .filter((itemId) => !String(replies[itemId] || '').trim());
        if (missingItemIds.length > 0) {
          throw srpfError(
            SRPF_ERROR_CODES.ENTRY_CONDITION_FAILED,
            `Nộp lại Tờ khai Cửa 2 bắt buộc giải trình từng mục đã bị bút phê (thiếu: ${missingItemIds.join(', ')})`,
            { statusCode: 422, code: 'REQUESTER_ITEM_REPLIES_REQUIRED', details: { missingItemIds } }
          );
        }
      }
    }

    if (action === SRPF_ACTIONS.APPROVE) {
      const lotMode = String(currentPayload.lot_mode || 'ANCHORED').toUpperCase();
      const isUnanchored5LFlow = lotMode === 'UNANCHORED' && readPersistedMfoFlowId(currentPayload) === 'UNANCHORED_5L';
      if (lotMode === 'UNANCHORED' && !isUnanchored5LFlow) {
        const incoming = arguments[0]?.payload || {};
        const resolvedAnchorId = incoming.resolved_anchor_member_id || incoming.resolvedAnchorMemberId || null;
        const proposedAnchorId = currentPayload.proposed_anchor_member_id || null;
        const overrideNote = String(incoming.anchor_override_note || incoming.anchorOverrideNote || '').trim();
        if (!resolvedAnchorId) {
          throw srpfError(
            SRPF_ERROR_CODES.ENTRY_CONDITION_FAILED,
            'Lô UNANCHORED bắt buộc chọn điểm neo chính thức (resolvedAnchorMemberId) ở Cửa 2.',
            { statusCode: 400 }
          );
        }
        if (proposedAnchorId && String(proposedAnchorId) !== String(resolvedAnchorId) && overrideNote.length < 15) {
          throw srpfError(
            SRPF_ERROR_CODES.ENTRY_CONDITION_FAILED,
            'Điểm neo chính thức khác đề xuất Cửa 1 bắt buộc có giải trình tối thiểu 15 ký tự (INV-07).',
            { statusCode: 400 }
          );
        }
      }
    }
  },

  // 4. SIDE EFFECTS
  sideEffects: {
    [SRPF_STATES.UNDER_REVIEW]: async (instance, tx, actorWithPayload) => {
      const currentPayload = instance.payload || {};
      const actorId = actorWithPayload.actor_id || actorWithPayload.user_id || actorWithPayload.id || null;
      const tenantId = instance.tenant_id;
      const correlationId = instance.correlation_id || null;

      const updatedPayload = {
        ...currentPayload,
        ...(actorWithPayload._payload || {}),
        plan_ok: true,
        result_submitted: true,
        result_ok: false,
      };

      /**
       * <2026-10-13T15:24:00+07:00>
       * Mục đích: Ghi snapshot bất biến của lần trình trước persist, cùng transaction SRPF.
       */
      updatedPayload.submission_history = recordSubmission(
        { ...updatedPayload, submission_history: currentPayload.submission_history },
        'RESULT',
        actorWithPayload
      );

      const updated = await tx.proposals.update({
        where: { id: instance.id },
        data: {
          status: 'UNDER_REVIEW',
          payload: updatedPayload,
          updated_at: new Date(),
          changed_by: actorId,
        },
      });

      // <2026-10-30T17:55:00+07:00> Audit Cửa 2: Nộp Tờ khai Nghiệm thu
      if (audit && typeof audit.create === 'function') {
        await audit.create(tx, {
          tableName: 'proposals',
          recordId: instance.id,
          action: 'CAP_NHAT',
          tenantId,
          changedBy: actorId,
          correlationId,
          oldData: {
            status: instance.status,
            result_submitted: currentPayload.result_submitted || false,
          },
          newData: {
            status: 'UNDER_REVIEW',
            result_submitted: true,
          },
          changeReason: `Người dùng trình Tờ khai Nghiệm thu (Gate 2) cho hồ sơ #${instance.id}`,
        });
      }
    },

    [SRPF_STATES.APPROVED]: async (instance, tx, actorWithPayload) => {
      const tStart = Date.now();
      const currentPayload = instance.payload || {};
      const actorId = actorWithPayload.actor_id || actorWithPayload.user_id || actorWithPayload.id || null;
      const tenantId = instance.tenant_id;
      const correlationId = instance.correlation_id || null;

      // 4.1. Thực hiện Dual-write và Cycle Check trong mfo.gate2.js
      const t0 = Date.now();
      const incomingPayload = actorWithPayload._payload || {};
      const mutation = await executeGate2DbMutation(tx, {
        tenantId: instance.tenant_id,
        actorId,
        proposal: instance,
        reviewBody: incomingPayload,
      });
      const mutation_ms = Date.now() - t0;

      // 4.2. Chuẩn bị payload cập nhật (Tinh giản - loại trừ các trường thừa từ incoming _payload)
      const t1 = Date.now();
      
      const updatedPayload = {
        ...currentPayload,
        admin_note: incomingPayload.admin_note || incomingPayload.note || currentPayload.admin_note || null,
        plan_ok: true,
        result_submitted: true,
        result_ok: true,
        result_approved_at: new Date().toISOString(),
        resolved_anchor_member_id: mutation.resolved_anchor_member_id || currentPayload.origin_member_id || null,
        anchor_relation_type: incomingPayload.anchor_relation_type || incomingPayload.anchorRelationType || null,
        anchor_override_note: incomingPayload.anchor_override_note || incomingPayload.anchorOverrideNote || null,
        same_person_attribute_diff: mutation.same_person_attribute_diff || null,
        created_member_ids: mutation.created_member_ids || [],
        created_marriage_ids: mutation.created_marriage_ids || [],
      };

      /**
       * Ghi nhận lịch sử xét duyệt vào submission_history
       */
      updatedPayload.submission_history = recordReview(
        { ...updatedPayload, submission_history: currentPayload.submission_history },
        'RESULT',
        'APPROVED',
        actorWithPayload,
        incomingPayload
      );
      const prepare_payload_ms = Date.now() - t1;

      // 4.3. Cập nhật trạng thái proposals sang APPROVED và xóa hạn
      const t2 = Date.now();
      const updated = await tx.proposals.update({
        where: { id: instance.id },
        data: {
          status: 'APPROVED',
          payload: updatedPayload,
          hold_member_ids: [],
          expires_at: null,
          admin_note: updatedPayload.admin_note || null,
          updated_at: new Date(),
          changed_by: actorId,
        },
      });
      const proposal_update_ms = Date.now() - t2;

      // 4.4. Audit Cửa 2: Phê duyệt nghiệm thu và chốt Sổ thật
      const t3 = Date.now();
      if (audit && typeof audit.create === 'function') {
        await audit.create(tx, {
          tableName: 'proposals',
          recordId: instance.id,
          action: 'CAP_NHAT',
          tenantId,
          changedBy: actorId,
          correlationId,
          oldData: {
            status: instance.status,
            result_ok: currentPayload.result_ok || false,
          },
          newData: {
            status: 'APPROVED',
            result_ok: true,
            created_members_count: (mutation.created_member_ids || []).length,
            created_marriages_count: (mutation.created_marriage_ids || []).length,
          },
          changeReason: `Admin nghiệm thu và chốt Sổ thật (Gate 2) cho hồ sơ #${instance.id}`,
        });
      }
      const audit_create_ms = Date.now() - t3;

      const total_approved_ms = Date.now() - tStart;

      // In timing breakdown trực tiếp cho sideEffect APPROVED
      console.info('[SRPF_APPROVED_BREAKDOWN]', {
        ticketId: instance.id,
        tenantId,
        timings: {
          mutation_ms,
          prepare_payload_ms,
          proposal_update_ms,
          audit_create_ms,
          total_approved_ms,
        },
      });
    },

    /**
     * <2026-10-13T15:24:00+07:00>
     * Mục đích: Chỉ ghi review lịch sử khi trả sửa; không sửa flags, matrix hoặc nghiệp vụ lát 3/5.
     */
    [SRPF_STATES.NEEDS_REVISION]: async (instance, tx, actorWithPayload) => {
      const incoming = actorWithPayload._payload || {};
      const currentPayload = instance.payload || {};
      const actorId = actorWithPayload.actor_id || actorWithPayload.user_id || actorWithPayload.id || null;
      const tenantId = instance.tenant_id;
      const correlationId = instance.correlation_id || null;

      const note = incoming.revision_request || incoming.reason || incoming.admin_note || null;
      const updatedPayload = {
        ...currentPayload,
        ...incoming,
        // <2026-10-22T10:59:00+07:00> Mục đích: Trả sửa thì mở lại tờ khai. Lý do: còn result_submitted thì vẫn hiện chờ duyệt.
        plan_ok: true,
        result_submitted: false,
        result_ok: false,
      };

      updatedPayload.submission_history = recordReview(
        { ...updatedPayload, submission_history: currentPayload.submission_history },
        'RESULT',
        'NEEDS_REVISION',
        actorWithPayload,
        incoming
      );

      const updated = await tx.proposals.update({
        where: { id: instance.id },
        data: {
          status: 'NEEDS_REVISION',
          payload: updatedPayload,
          admin_note: note,
          updated_at: new Date(),
          changed_by: actorId,
        },
      });

      // <2026-10-30T17:55:00+07:00> Audit Cửa 2: Admin trả về sửa Tờ khai
      if (audit && typeof audit.create === 'function') {
        await audit.create(tx, {
          tableName: 'proposals',
          recordId: instance.id,
          action: 'CAP_NHAT',
          tenantId,
          changedBy: actorId,
          correlationId,
          oldData: {
            status: instance.status,
            result_submitted: currentPayload.result_submitted,
          },
          newData: {
            status: 'NEEDS_REVISION',
            result_submitted: false,
            admin_note: note,
          },
          changeReason: `Admin trả về yêu cầu chỉnh sửa Tờ khai (Gate 2) cho hồ sơ #${instance.id}`,
        });
      }
    },

    [SRPF_STATES.REJECTED]: async (instance, tx, actorWithPayload) => {
      const incoming = actorWithPayload._payload || {};
      const currentPayload = instance.payload || {};
      const actorId = actorWithPayload.actor_id || actorWithPayload.user_id || actorWithPayload.id || null;
      const tenantId = instance.tenant_id;
      const correlationId = instance.correlation_id || null;

      const reason = incoming.reason || incoming.admin_note || incoming.revision_request || null;
      const updatedPayload = {
        ...currentPayload,
        ...incoming,
        plan_ok: true,
        result_ok: false,
        reject_reason: reason,
      };

      /**
       * <2026-10-13T15:24:00+07:00>
       * Mục đích: Ghi ý kiến cho lần trình tương ứng trước persist, cùng transaction SRPF.
       */
      updatedPayload.submission_history = recordReview(
        { ...updatedPayload, submission_history: currentPayload.submission_history },
        'RESULT',
        'REJECTED',
        actorWithPayload,
        actorWithPayload._payload || {}
      );

      const updated = await tx.proposals.update({
        where: { id: instance.id },
        data: {
          status: 'REJECTED',
          payload: updatedPayload,
          hold_member_ids: [],
          expires_at: null,
          admin_note: reason,
          deleted_at: null,
          updated_at: new Date(),
          changed_by: actorId,
        },
      });

      // <2026-10-30T17:55:00+07:00> Audit Cửa 2: Admin bác bỏ Tờ khai
      if (audit && typeof audit.create === 'function') {
        await audit.create(tx, {
          tableName: 'proposals',
          recordId: instance.id,
          action: 'CAP_NHAT',
          tenantId,
          changedBy: actorId,
          correlationId,
          oldData: {
            status: instance.status,
          },
          newData: {
            status: 'REJECTED',
            reject_reason: reason,
          },
          changeReason: `Admin bác bỏ vĩnh viễn Tờ khai (Gate 2) cho hồ sơ #${instance.id}`,
        });
      }
    },
  },
});

module.exports = mfoResultProcessDefinition;
