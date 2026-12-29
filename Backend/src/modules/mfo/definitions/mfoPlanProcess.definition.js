/**
 * PATH       : backend/src/modules/mfo/definitions/mfoPlanProcess.definition.js
 * DATETIME   : 2026-12-01T23:05:00+07:00
 * VERSION    : 3.4.0-UNIFIED-E2E-V2.1
 * DESCRIPTION:
 * - [PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.1 Lát 2]:
 *   + Bổ sung nhánh Auto-Pass Gate 1 (`mode = 'AUTO_PASS_CLAN_SETUP'`, `plan_ok = true`,
 *     `status = 'UNDER_REVIEW'`) dành riêng cho `lot_mode === 'CLAN_SETUP'` ngay khi
 *     trình (`SUBMIT`), chuyển thẳng sang hàng đợi Cửa 2 mà không bắt Trưởng họ tự duyệt mình.
 *   + Bắt buộc chạy đầy đủ `assertEarlyNoCycleWithProposedAnchor` (Early DFS Cycle Check)
 *     và kiểm tra giới hạn độ sâu `total_depth <= 5` trước khi cho phép Auto-Pass Gate 1.
 * - Khắc phục triệt để lỗi phình to JSONB (Double-Nested Bloat).
 * - Bảo toàn 100% ma trận chuyển dịch trạng thái, context guards, entry conditions và submission_history.
 *
 * CHANGE LOG:
 * - 2026-12-29 (Phase 2 patch, CODE-GAP-09): Bổ sung entryCondition Fail-Closed (HTTP 422) cho RETURN_FOR_REVISION (bắt buộc lý do hoặc bút phê review_scs) và SUBMIT lại từ NEEDS_REVISION (bắt buộc requester_item_replies cho từng mục review_scs bị yêu cầu sửa) (Tuân thủ QX Q1-Q4).
 * - 2026-12-29 (Phase 1 patch, CODE-GAP-12 & CODE-GAP-15): Ghi BPL tường minh qua mfoWriteBpl trong nhánh CLAN_SETUP auto-pass Cửa 1 và mở quyền START_REVIEW cho ELDER/BRANCH_HEAD/TRUONG_* (Tuân thủ QX Q1-Q4).
 * - 2026-11-02 (3.3.1): WP-U5L review fix plan def.
 * - 2026-12-01 (3.4.0): Auto-Pass Gate 1 cho CLAN_SETUP kèm Early Cycle Check & depth <= 5 (Lát 2).
 */

'use strict';

const { audit } = require('../../../lib/prisma.js');
const { mfoWriteBpl } = require('../mfo.ledger.js');
const { expiresAtFor } = require('../mfo.ttl.js');
const { SRPF_STATES } = require('../../../shared/frameworks/srpf/constants/states');
const { SRPF_ACTIONS } = require('../../../shared/frameworks/srpf/constants/actions');
const { srpfError, SRPF_ERROR_CODES } = require('../../../shared/frameworks/srpf/errors/srpfCreateError');

const { recordSubmission, recordReview } = require('../mfo.history.js');
const { evaluateConcretizationCompleteness } = require('../mfo.smp.js');
const { assertEarlyNoCycleWithProposedAnchor } = require('../../genealogy/topology.guard.js');

const PROCESS_TYPE = 'MFO_PLAN';

/**
 * Kiểm tra độ sâu cây khai báo không vượt quá 5 đời liên tục (depth 0..4 => total_depth <= 5).
 */
function assertMaxFiveGenerations(payload = {}) {
  const lines = Array.isArray(payload.lines) ? payload.lines : [];
  for (const l of lines) {
    const lineNum = Number(l?.line);
    if (Number.isFinite(lineNum) && (lineNum < 0 || lineNum > 4)) {
      throw srpfError(
        SRPF_ERROR_CODES.ENTRY_CONDITION_FAILED,
        `Lô MFO vượt quá giới hạn 5 đời liên tục (line=${lineNum}).`,
        { statusCode: 422 }
      );
    }
  }
  const draftChildren = Array.isArray(payload.canvas_delta?.draft_children)
    ? payload.canvas_delta.draft_children
    : [];
  for (const ch of draftChildren) {
    const d = Number(ch?.depth);
    if (Number.isFinite(d) && (d < 0 || d > 4)) {
      throw srpfError(
        SRPF_ERROR_CODES.ENTRY_CONDITION_FAILED,
        `Nút con vượt quá giới hạn cửa sổ 5 đời (depth=${d}).`,
        { statusCode: 422 }
      );
    }
  }
}

const mfoPlanProcessDefinition = Object.freeze({
  processType: PROCESS_TYPE,
  targetTicketTypes: ['MFO_REVIEW', 'BRANCH_REVIEW'],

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

  // 1. MA TRẬN CHUYỂN DỊCH TRẠNG THÁI GATE 1 (MFO_PLAN)
  transitions: {
    [SRPF_STATES.DRAFT]: {
      [SRPF_ACTIONS.SAVE_DRAFT]: SRPF_STATES.DRAFT,
      [SRPF_ACTIONS.SUBMIT]: 'PENDING',
      [SRPF_ACTIONS.CANCEL]: SRPF_STATES.CANCELLED,
    },
    [SRPF_STATES.PENDING]: {
      [SRPF_ACTIONS.START_REVIEW]: SRPF_STATES.UNDER_REVIEW,
      [SRPF_ACTIONS.RETURN_FOR_REVISION]: SRPF_STATES.NEEDS_REVISION,
      [SRPF_ACTIONS.APPROVE]: SRPF_STATES.APPROVED,
      [SRPF_ACTIONS.REJECT]: SRPF_STATES.REJECTED,
      [SRPF_ACTIONS.WITHDRAW]: SRPF_STATES.CANCELLED,
    },
    [SRPF_STATES.UNDER_REVIEW]: {
      [SRPF_ACTIONS.RETURN_FOR_REVISION]: SRPF_STATES.NEEDS_REVISION,
      [SRPF_ACTIONS.APPROVE]: SRPF_STATES.APPROVED,
      [SRPF_ACTIONS.REJECT]: SRPF_STATES.REJECTED,
    },
    [SRPF_STATES.NEEDS_REVISION]: {
      [SRPF_ACTIONS.SAVE_DRAFT]: SRPF_STATES.NEEDS_REVISION,
      [SRPF_ACTIONS.SUBMIT]: 'PENDING',
      [SRPF_ACTIONS.WITHDRAW]: SRPF_STATES.CANCELLED,
    },
  },

  // 2. CONTEXT GUARDS
  contextGuards: {
    [SRPF_ACTIONS.SAVE_DRAFT]: ['MWL', 'FOUNDER', 'USER', 'CLAN_ADMIN', 'SYSTEM_ADMIN'],
    [SRPF_ACTIONS.SUBMIT]: ['MWL', 'FOUNDER', 'USER', 'CLAN_ADMIN', 'SYSTEM_ADMIN'],
    [SRPF_ACTIONS.START_REVIEW]: ['CLAN_ADMIN', 'SYSTEM_ADMIN', 'ELDER', 'BRANCH_HEAD', 'TRUONG_HO', 'TRUONG_TOC', 'TRUONG_NGANH', 'TRUONG_CHI'],
    [SRPF_ACTIONS.RETURN_FOR_REVISION]: ['CLAN_ADMIN', 'SYSTEM_ADMIN', 'ELDER', 'BRANCH_HEAD', 'TRUONG_HO', 'TRUONG_TOC', 'TRUONG_NGANH', 'TRUONG_CHI'],
    [SRPF_ACTIONS.APPROVE]: ['CLAN_ADMIN', 'SYSTEM_ADMIN', 'ELDER', 'BRANCH_HEAD', 'TRUONG_HO', 'TRUONG_TOC', 'TRUONG_NGANH', 'TRUONG_CHI'],
    [SRPF_ACTIONS.REJECT]: ['CLAN_ADMIN', 'SYSTEM_ADMIN', 'ELDER', 'BRANCH_HEAD', 'TRUONG_HO', 'TRUONG_TOC', 'TRUONG_NGANH', 'TRUONG_CHI'],
    [SRPF_ACTIONS.WITHDRAW]: ['MWL', 'FOUNDER', 'USER'],
    [SRPF_ACTIONS.CANCEL]: ['MWL', 'FOUNDER', 'USER', 'CLAN_ADMIN', 'SYSTEM_ADMIN'],
  },

  // 3. ĐIỀU KIỆN ĐẦU VÀO
  async entryCondition({ action, payload, instance }) {
    if (action === SRPF_ACTIONS.SUBMIT) {
      const lotMode = String(payload.lot_mode || instance?.payload?.lot_mode || 'ANCHORED').toUpperCase();
      if (lotMode === 'ANCHORED' && !payload.target_member_id && !instance?.target_id) {
        throw srpfError(
          SRPF_ERROR_CODES.ENTRY_CONDITION_FAILED,
          'Thiếu thông tin Thành viên mốc M (target_member_id) khi trình Khung ANCHORED!',
          { statusCode: 400 }
        );
      }
      assertMaxFiveGenerations({
        ...(instance?.payload || {}),
        ...(payload || {}),
      });
    }

    if (action === SRPF_ACTIONS.SUBMIT && String(instance?.status || '').toUpperCase() === 'NEEDS_REVISION') {
      const hist = Array.isArray(instance?.payload?.submission_history)
        ? instance.payload.submission_history
        : [];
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
            `Nộp lại Khung 5L bắt buộc giải trình từng mục đã bị bút phê (thiếu: ${missingItemIds.join(', ')})`,
            { statusCode: 422, code: 'REQUESTER_ITEM_REPLIES_REQUIRED', details: { missingItemIds } }
          );
        }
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
          'Trả lại Khung 5L để chỉnh sửa bắt buộc phải có lý do hoặc bút phê theo từng mục (review_scs)!',
          { statusCode: 422, code: 'REVISION_REASON_REQUIRED' }
        );
      }
    }

    if (action === SRPF_ACTIONS.APPROVE) {
      const grantedGen = Number(payload.granted_generation);
      if (!Number.isInteger(grantedGen) || grantedGen < 1) {
        throw srpfError(
          SRPF_ERROR_CODES.ENTRY_CONDITION_FAILED,
          'Phê duyệt Khung 5L bắt buộc phải chốt Đời tuyệt đối gia tộc (granted_generation >= 1)!',
          { statusCode: 422 }
        );
      }
    }
  },

  // 4. SIDE EFFECTS CẬP NHẬT TRẠNG THÁI VÀ PAYLOAD VÀO CSDL
  sideEffects: {
    [SRPF_STATES.PENDING]: async (instance, tx, actorWithPayload) => {
      const incomingPayload = actorWithPayload._payload || {};
      const currentPayload = instance.payload || {};
      const actorId = actorWithPayload.id || actorWithPayload.userId || null;
      const tenantId = instance.tenant_id;
      const correlationId = instance.correlation_id || null;

      const { prepared_payload, ...cleanIncoming } = incomingPayload;
      const nowIso = new Date().toISOString();

      const mergedPreSubmit = {
        ...currentPayload,
        ...cleanIncoming,
      };
      const lotMode = String(mergedPreSubmit.lot_mode || 'ANCHORED').toUpperCase();
      const isClanSetup = lotMode === 'CLAN_SETUP';

      // [UNIFIED-E2E-V2.1 Lát 2] Nhánh Auto-Pass Gate 1 dành riêng cho CLAN_SETUP:
      // Vẫn bắt buộc chạy Early Cycle Check (DFS) & depth <= 5 trước khi đặt plan_ok = true -> Cửa 2.
      if (isClanSetup) {
        assertMaxFiveGenerations(mergedPreSubmit);
        const completeness = evaluateConcretizationCompleteness(mergedPreSubmit);
        const anchorToCheck =
          mergedPreSubmit.proposed_anchor_member_id ||
          mergedPreSubmit.origin_member_id ||
          mergedPreSubmit.target_member_id ||
          instance.target_id ||
          null;

        if (anchorToCheck || completeness.reusedExistingMembers.length > 0) {
          await assertEarlyNoCycleWithProposedAnchor(tx, {
            tenantId,
            anchorMemberId: anchorToCheck,
            reusedExistingMemberIds: completeness.reusedExistingMembers.map(
              (r) => r.existingMemberId
            ),
          });
        }

        const autoPassPayload = {
          ...mergedPreSubmit,
          kind: 'PLAN',
          lot_mode: 'CLAN_SETUP',
          plan_ok: true,
          auto_pass_gate1: true,
          gate1_mode: 'AUTO_PASS_CLAN_SETUP',
          granted_generation: Number(mergedPreSubmit.granted_generation) || 1,
          granted_at: nowIso,
          result_submitted: true,
          result_submitted_at: nowIso,
          result_ok: false,
          submitted_at: nowIso,
        };
        delete autoPassPayload.prepared_payload;

        autoPassPayload.submission_history = recordSubmission(
          { ...autoPassPayload, submission_history: currentPayload.submission_history },
          'PLAN',
          actorWithPayload
        );
        autoPassPayload.submission_history = recordReview(
          autoPassPayload,
          'PLAN',
          'APPROVED',
          { id: actorId, role: 'SYSTEM_AUTO_PASS', _auto: true },
          { mode: 'AUTO_PASS_CLAN_SETUP', granted_generation: autoPassPayload.granted_generation }
        );
        autoPassPayload.submission_history = recordSubmission(
          autoPassPayload,
          'RESULT',
          { id: actorId, role: 'CLAN_ADMIN', _auto: true }
        );

        await tx.proposals.update({
          where: { id: instance.id },
          data: {
            status: 'UNDER_REVIEW',
            payload: autoPassPayload,
            hold_member_ids: instance.hold_member_ids || [],
            expires_at: null,
            target_id:
              autoPassPayload.origin_member_id ||
              autoPassPayload.target_member_id ||
              instance.target_id,
            updated_at: new Date(),
            changed_by: actorId,
          },
        });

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
              plan_ok: currentPayload.plan_ok || false,
            },
            newData: {
              status: 'UNDER_REVIEW',
              plan_ok: true,
              gate1_mode: 'AUTO_PASS_CLAN_SETUP',
              submitted_at: nowIso,
            },
            changeReason: `Trình khung CLAN_SETUP & Auto-Pass Cửa 1 sang Cửa 2 cho hồ sơ #${instance.id}`,
          });
        }

        // [CODE-GAP-12] Ghi Business Process Ledger tường minh trong transaction cho nhánh CLAN_SETUP auto-pass Cửa 1
        await mfoWriteBpl(tx, {
          processType: 'MFO_PLAN_APPROVE',
          user: actorWithPayload,
          ticket: {
            ...instance,
            status: 'UNDER_REVIEW',
          },
          payload: {
            action: 'AUTO_PASS_CLAN_SETUP',
            gate1_mode: 'AUTO_PASS_CLAN_SETUP',
            lot_mode: 'CLAN_SETUP',
            granted_generation: autoPassPayload.granted_generation,
            from_status: instance.status,
            to_status: 'UNDER_REVIEW',
            target_member_id:
              autoPassPayload.origin_member_id ||
              autoPassPayload.target_member_id ||
              instance.target_id ||
              null,
          },
        });
        return;
      }

      const updatedPayload = {
        ...mergedPreSubmit,
        kind: 'PLAN',
        plan_ok: false,
        result_submitted: false,
        result_ok: false,
        submitted_at: nowIso,
      };
      delete updatedPayload.prepared_payload;

      updatedPayload.submission_history = recordSubmission(
        { ...updatedPayload, submission_history: currentPayload.submission_history },
        'PLAN',
        actorWithPayload
      );

      await tx.proposals.update({
        where: { id: instance.id },
        data: {
          status: 'PENDING',
          payload: updatedPayload,
          hold_member_ids: instance.hold_member_ids || [],
          expires_at: expiresAtFor('PENDING', new Date()),
          target_id: updatedPayload.origin_member_id || updatedPayload.target_member_id || instance.target_id,
          updated_at: new Date(),
          changed_by: actorId,
        },
      });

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
            plan_ok: currentPayload.plan_ok,
          },
          newData: {
            status: 'PENDING',
            plan_ok: false,
            submitted_at: updatedPayload.submitted_at,
          },
          changeReason: `Người dùng trình Khung 5L (Gate 1) cho hồ sơ #${instance.id}`,
        });
      }
    },

    [SRPF_STATES.NEEDS_REVISION]: async (instance, tx, actorWithPayload) => {
      const incomingPayload = actorWithPayload._payload || {};
      const currentPayload = instance.payload || {};
      const actorId = actorWithPayload.id || actorWithPayload.userId || null;
      const tenantId = instance.tenant_id;
      const correlationId = instance.correlation_id || null;

      const { prepared_payload, ...cleanIncoming } = incomingPayload;

      const updatedPayload = {
        ...currentPayload,
        ...cleanIncoming,
        plan_ok: false,
        admin_note: cleanIncoming.revision_request || cleanIncoming.reason || currentPayload.admin_note || null,
      };

      updatedPayload.submission_history = recordReview(
        { ...updatedPayload, submission_history: currentPayload.submission_history },
        'PLAN',
        'NEEDS_REVISION',
        actorWithPayload,
        cleanIncoming
      );

      await tx.proposals.update({
        where: { id: instance.id },
        data: {
          status: 'NEEDS_REVISION',
          payload: updatedPayload,
          expires_at: expiresAtFor('NEEDS_REVISION', new Date()),
          admin_note: updatedPayload.admin_note,
          updated_at: new Date(),
          changed_by: actorId,
        },
      });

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
            admin_note: currentPayload.admin_note || null,
          },
          newData: {
            status: 'NEEDS_REVISION',
            admin_note: updatedPayload.admin_note,
          },
          changeReason: `Admin yêu cầu sửa Khung 5L (Gate 1) cho hồ sơ #${instance.id}`,
        });
      }
    },

    [SRPF_STATES.APPROVED]: async (instance, tx, actorWithPayload) => {
      const tStart = Date.now();
      const incomingPayload = actorWithPayload._payload || {};
      const currentPayload = instance.payload || {};
      const actorId = actorWithPayload.id || actorWithPayload.userId || null;
      const tenantId = instance.tenant_id;
      const correlationId = instance.correlation_id || null;

      const t0 = Date.now();
      const grantedGen = Number(incomingPayload.granted_generation || currentPayload.granted_generation);
      const grantedBranch = incomingPayload.granted_branch_id !== undefined
        ? incomingPayload.granted_branch_id
        : (currentPayload.granted_branch_id || null);

      const proposedAnchorMemberId =
        incomingPayload.proposed_anchor_member_id ||
        incomingPayload.proposedAnchorMemberId ||
        currentPayload.proposed_anchor_member_id ||
        null;

      const completeness = evaluateConcretizationCompleteness(currentPayload);
      const shouldAutoAdvanceToGate2 = completeness.isComplete && completeness.totalNodes > 0;

      const anchorToCheck = proposedAnchorMemberId || currentPayload.origin_member_id || instance.target_id || null;
      if (anchorToCheck) {
        await assertEarlyNoCycleWithProposedAnchor(tx, {
          tenantId,
          anchorMemberId: anchorToCheck,
          reusedExistingMemberIds: completeness.reusedExistingMembers.map((r) => r.existingMemberId),
        });
      }

      const nowIso = new Date().toISOString();
      const updatedPayload = {
        ...currentPayload,
        kind: 'PLAN',
        plan_ok: true,
        result_submitted: shouldAutoAdvanceToGate2,
        result_ok: false,
        adaptive_auto_advanced: shouldAutoAdvanceToGate2,
        ...(shouldAutoAdvanceToGate2 ? { result_submitted_at: nowIso } : {}),
        reused_existing_members: completeness.reusedExistingMembers,
        proposed_anchor_member_id: proposedAnchorMemberId,
        granted_generation: grantedGen,
        granted_branch_id: grantedBranch,
        approver_note: incomingPayload.note || incomingPayload.admin_note || currentPayload.approver_note || null,
        admin_review: incomingPayload.admin_review || currentPayload.admin_review || null,
        review_scs: incomingPayload.review_scs || currentPayload.review_scs || null,
        granted_at: nowIso,
      };

      delete updatedPayload.prepared_payload;

      updatedPayload.submission_history = recordReview(
        { ...updatedPayload, submission_history: currentPayload.submission_history },
        'PLAN',
        'APPROVED',
        actorWithPayload,
        incomingPayload
      );
      if (shouldAutoAdvanceToGate2) {
        updatedPayload.submission_history = recordSubmission(
          updatedPayload,
          'RESULT',
          { id: instance.requester_user_id, role: 'MWL', _auto: true }
        );
      }
      const prepare_ms = Date.now() - t0;

      const nextProposalStatus = shouldAutoAdvanceToGate2 ? 'UNDER_REVIEW' : 'APPROVED';
      const t1 = Date.now();
      await tx.proposals.update({
        where: { id: instance.id },
        data: {
          status: nextProposalStatus,
          payload: updatedPayload,
          expires_at: shouldAutoAdvanceToGate2 ? null : expiresAtFor('APPROVED', new Date()),
          admin_note: incomingPayload.note || currentPayload.admin_note || null,
          updated_at: new Date(),
          changed_by: actorId,
        },
      });
      const update_proposal_ms = Date.now() - t1;

      const t2 = Date.now();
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
            plan_ok: currentPayload.plan_ok || false,
            granted_generation: currentPayload.granted_generation || null,
          },
          newData: {
            status: nextProposalStatus,
            plan_ok: true,
            granted_generation: updatedPayload.granted_generation,
            granted_branch_id: updatedPayload.granted_branch_id || null,
          },
          changeReason: `Admin phê duyệt Khung 5L (Gate 1), chốt đời ${updatedPayload.granted_generation} cho hồ sơ #${instance.id}`,
        });
      }
      const audit_ms = Date.now() - t2;

      console.info('[SRPF_PLAN_APPROVED_BREAKDOWN]', {
        ticketId: instance.id,
        tenantId,
        timings: {
          prepare_ms,
          update_proposal_ms,
          audit_ms,
          total_ms: Date.now() - tStart,
        },
      });
    },

    [SRPF_STATES.REJECTED]: async (instance, tx, actorWithPayload) => {
      const incomingPayload = actorWithPayload._payload || {};
      const currentPayload = instance.payload || {};
      const actorId = actorWithPayload.id || actorWithPayload.userId || null;
      const tenantId = instance.tenant_id;
      const correlationId = instance.correlation_id || null;

      const { prepared_payload, ...cleanIncoming } = incomingPayload;

      const updatedPayload = {
        ...currentPayload,
        ...cleanIncoming,
        plan_ok: false,
        result_ok: false,
        reject_reason: cleanIncoming.reason || cleanIncoming.admin_note || null,
      };

      delete updatedPayload.prepared_payload;

      updatedPayload.submission_history = recordReview(
        { ...updatedPayload, submission_history: currentPayload.submission_history },
        'PLAN',
        'REJECTED',
        actorWithPayload,
        cleanIncoming
      );

      await tx.proposals.update({
        where: { id: instance.id },
        data: {
          status: 'REJECTED',
          payload: updatedPayload,
          hold_member_ids: [],
          expires_at: null,
          admin_note: updatedPayload.reject_reason,
          updated_at: new Date(),
          changed_by: actorId,
        },
      });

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
            reject_reason: updatedPayload.reject_reason,
          },
          changeReason: `Admin bác bỏ vĩnh viễn Khung 5L (Gate 1) cho hồ sơ #${instance.id}`,
        });
      }
    },
  },
});

module.exports = mfoPlanProcessDefinition;
