/**
 * PATH       : backend/src/modules/mfo/mfo.controller.js
 * DATETIME   : 2026-12-01T23:20:00+07:00
 * VERSION    : 3.6.0-UNIFIED-E2E-V2.1
 * DESCRIPTION:
 * - Lát 3. Đưa payload service đã dựng sang SRPF, không chỉ vài trường lẻ.
 * - Bổ sung updatePlan phục vụ ghi đè trực tiếp Tờ trình/Nháp theo ticketId.
 * CHANGELOGS:
 * - 2026-12-29 (Phase 1 patch, CODE-GAP-11): Bỏ mặc định âm thầm granted_generation = 1 trong approvePlan; giữ Fail-Closed 422 khi thiếu đời tuyệt đối gia tộc (Tuân thủ QX Q1-Q4).
 * - 2026-12-29 (Phase 0 blocker patch, CODE-GAP-06): getSeedContext, setUnanchoredGrant, getMyUnanchoredGrantStatus ưu tiên JWT activeTenantId (req.user.activeTenantId || req.tenantId); tenant_id từ query/body client không được ghi đè tenant trong JWT (Tuân thủ QX Q1-Q4).
 */

'use strict';

const mfoService = require('./mfo.service');
const mfoGrantService = require('./mfo.grant');
const mfoSeedService = require('./mfo.seed');
const { executeAction } = require('../../shared/frameworks/srpf/engine/ActionExecutor');
const { SRPF_ACTIONS } = require('../../shared/frameworks/srpf/constants/actions');

function sendError(res, error) {
  const status = error.statusCode || error.status || 500;
  console.error('[MFO_CONTROLLER_ERROR]', {
    status,
    code: error.code || 'INTERNAL_ERROR',
    message: error.message,
  });

  const body = {
    status: 'error',
    code: error.code || 'INTERNAL_ERROR',
    message: error.message,
  };
  if (error.k != null) body.k = error.k;
  if (error.ticket_id) body.ticket_id = error.ticket_id;
  if (error.expires_at) body.expires_at = error.expires_at;
  if (error.correlation_id) body.correlation_id = error.correlation_id;
  return res.status(status).json(body);
}

function buildActorContext(req) {
  return {
    user_id: req.user?.id || req.user?.userId || null,
    actor_id: req.user?.id || req.user?.userId || null,
    role: req.user?.roleInTenant || req.user?.role || 'MWL',
    tenant_id: req.user?.activeTenantId || req.user?.tenantId || req.user?.tenant_id || null,
    correlation_id: req.correlationId || req.headers['x-correlation-id'] || null,
  };
}

const mfoController = {
  /**
   * [UNIFIED-E2E-V2.1 Lát 2] Lấy ngữ cảnh hạt giống (GET /api/mfo/plans/seed-context)
   */
  getSeedContext: async (req, res) => {
    try {
      // [CODE-GAP-06] Ưu tiên tenant từ JWT (activeTenantId); query client chỉ dùng khi JWT không có tenant.
      const tenantId =
        req.user?.activeTenantId ||
        req.tenantId ||
        req.user?.tenantId ||
        req.user?.tenant_id ||
        req.query?.tenant_id ||
        req.query?.tenantId;
      const userId = req.user?.userId || req.user?.id;
      const data = await mfoSeedService.getSeedContext({
        tenantId,
        userId,
      });
      res.set('Cache-Control', 'no-store');
      return res.status(200).json(data);
    } catch (error) {
      return sendError(res, error);
    }
  },
  /**
   * 1. Lưu nháp Khung 5L (SAVE_DRAFT - MFO_PLAN)
   */
  saveDraft: async (req, res) => {
    try {
      const data = await mfoService.saveDraft({
        user: req.user,
        body: req.body || {},
        correlationId: req.correlationId,
      });
      res.set('Cache-Control', 'no-store');
      res.status(200).json({ status: 'success', data });
    } catch (error) {
      sendError(res, error);
    }
  },

  /**
   * 1b. Cập nhật đè trực tiếp Tờ trình/Nháp theo ticketId (PUT /api/mfo/plans/:id)
   */
  updatePlan: async (req, res) => {
    try {
      const ticketId = req.params.id;
      if (!ticketId) {
        return res.status(400).json({ status: 'error', message: 'Thiếu ticketId' });
      }

      const data = await mfoService.updatePlan({
        user: req.user,
        ticketId,
        body: req.body || {},
        correlationId: req.correlationId,
      });

      res.set('Cache-Control', 'no-store');
      res.status(200).json({ status: 'success', data });
    } catch (error) {
      sendError(res, error);
    }
  },

  /**
   * 2. Xóa mềm nháp / Tờ trình hợp lệ theo EU Delete Matrix
   */
  deleteDraft: async (req, res) => {
    try {
      const ticketId = req.params.id;
      if (!ticketId) {
        return res.status(400).json({ status: 'error', message: 'Thiếu ticketId' });
      }

      const data = await mfoService.deleteDraft({
        user: req.user,
        ticketId,
      });

      return res.status(200).json({
        status: 'success',
        message: 'Đã xóa tờ trình thành công.',
        data,
      });
    } catch (error) {
      sendError(res, error);
    }
  },

  /**
   * 3. Trình Khung 5L chính thức (SUBMIT - Gate 1 MFO_PLAN -> PENDING)
   */
  createPlan: async (req, res) => {
    try {
      const body = req.body || {};
      const actorContext = buildActorContext(req);
      const ticketIdFromBody = body.ticket_id || body.ticketId;

      // 1. Gọi trực tiếp mfoService.createPlan để khởi tạo/cập nhật record PENDING an toàn trong DB
      const serviceResult = await mfoService.createPlan({
        user: req.user,
        body,
        correlationId: req.correlationId,
      });

      const targetTicketId = serviceResult.ticket.id;

      // 2. Chạy SRPF ActionExecutor SUBMIT để đồng bộ State Machine & BPL Ledger
      const srpfResult = await executeAction({
        processType: 'MFO_PLAN',
        instanceId: targetTicketId,
        action: SRPF_ACTIONS.SUBMIT,
        payload: serviceResult.payload || (serviceResult.ticket && serviceResult.ticket.payload) || body,
        actorContext,
      });

      return res.status(201).json({
        status: 'success',
        message: 'Đã trình Khung 5L thành công.',
        correlation_id: srpfResult.correlationId,
        data: {
          ticket: srpfResult.instance,
          payload: srpfResult.instance?.payload || body,
        },
      });
    } catch (error) {
      sendError(res, error);
    }
  },

  /**
   * 4. Admin Phê duyệt Khung 5L (APPROVE - Gate 1 MFO_PLAN -> APPROVED mở xưởng)
   */
  approvePlan: async (req, res) => {
    try {
      const ticketId = req.params.id;
      const body = req.body || {};
      const actorContext = buildActorContext(req);

      const serviceResult = await mfoService.approvePlan({
        user: req.user,
        ticketId,
        body,
      });

      // Tinh giản payload: Chỉ truyền các trường cần thiết, KHÔNG truyền lồng prepared_payload
      const srpfResult = await executeAction({
        processType: 'MFO_PLAN',
        instanceId: ticketId,
        action: SRPF_ACTIONS.APPROVE,
        payload: {
          granted_generation: body.granted_generation ?? body.generation ?? null,
          granted_branch_id: body.granted_branch_id || null,
          proposed_anchor_member_id: body.proposed_anchor_member_id || body.proposedAnchorMemberId || null,
          review_scs: body.review_scs || null,
          admin_review: body.admin_review || null,
          note: body.note || body.admin_note || null,
        },
        actorContext,
      });

      const finalStatus = srpfResult.instance?.status || 'APPROVED';
      const autoAdvanced = finalStatus === 'UNDER_REVIEW';

      res.status(200).json({
        status: 'success',
        message: autoAdvanced
          ? 'Đã duyệt khung Cửa 1 và tự động chuyển tiếp sang hàng đợi Cửa 2 (Adaptive Auto-Advance).'
          : 'Đã phê duyệt Khung 5L (Cửa 1) và mở xưởng cụ thể hóa thành viên.',
        correlation_id: srpfResult.correlationId,
        data: {
          ticket_id: ticketId,
          status: finalStatus,
          plan_ok: true,
          adaptive_auto_advanced: autoAdvanced,
          granted_generation: srpfResult.instance?.payload?.granted_generation ?? (body.granted_generation ?? body.generation ?? null),
          updated_at: new Date().toISOString(),
        },
      });
    } catch (error) {
      sendError(res, error);
    }
  },

  /**
   * 5. Admin Trả về yêu cầu hiệu chỉnh (RETURN_FOR_REVISION - Gate 1 MFO_PLAN)
   */
  returnPlanForRevision: async (req, res) => {
    try {
      const ticketId = req.params.id;
      const body = req.body || {};
      const actorContext = buildActorContext(req);

      const serviceResult = await mfoService.returnPlanForRevision({
        user: req.user,
        ticketId,
        body,
      });

      const srpfStarted = Date.now();
      const srpfResult = await executeAction({
        processType: 'MFO_PLAN',
        instanceId: ticketId,
        action: SRPF_ACTIONS.RETURN_FOR_REVISION,
        instance: serviceResult.ticket
          ? { ...serviceResult.ticket, currentState: serviceResult.ticket.status, _storage: 'proposals' }
          : null,
        payload: {
          review_scs: serviceResult.reviewScs || body.review_scs || [],
          revision_request: serviceResult.globalAdminNote || body.note || body.admin_note || 'Yêu cầu hiệu chỉnh theo bút phê',
          admin_note: serviceResult.globalAdminNote || body.note || body.admin_note || null,
        },
        actorContext,
      });
      console.info('[MFO_RETURN_TIMING]', { srpf_ms: Date.now() - srpfStarted });

      res.status(200).json({
        status: 'success',
        message: 'Đã chuyển hồ sơ về trạng thái NEEDS_REVISION kèm bút phê.',
        correlation_id: srpfResult.correlationId,
        data: { id: ticketId, status: 'NEEDS_REVISION' },
      });
    } catch (error) {
      sendError(res, error);
    }
  },

  /**
   * 6. Admin Bác bỏ vĩnh viễn Khung 5L (REJECT - Gate 1 MFO_PLAN)
   */
  rejectPlan: async (req, res) => {
    try {
      const ticketId = req.params.id;
      const body = req.body || {};
      const actorContext = buildActorContext(req);

      const serviceResult = await mfoService.rejectPlan({
        user: req.user,
        ticketId,
        body,
      });

      const srpfResult = await executeAction({
        processType: 'MFO_PLAN',
        instanceId: ticketId,
        action: SRPF_ACTIONS.REJECT,
        payload: {
          prepared_payload: serviceResult.ticket && serviceResult.ticket.payload,
          reason: serviceResult.reason,
          admin_note: serviceResult.reason,
        },
        actorContext,
      });

      return res.status(200).json({
        status: 'success',
        message: 'Đã bác bỏ Khung 5L thành công.',
        correlation_id: srpfResult.correlationId,
        data: serviceResult,
      });
    } catch (error) {
      sendError(res, error);
    }
  },

  /**
   * 7. Nộp Tờ khai Nghiệm thu Kết quả Xưởng (SUBMIT - Gate 2 MFO_RESULT -> UNDER_REVIEW)
   */
  saveStaging: async (req, res) => {
    try {
      const data = await mfoService.saveStaging({
        user: req.user,
        ticketId: req.params.id,
        body: req.body || {},
      });
      res.set('Cache-Control', 'no-store');
      res.status(200).json({ status: 'success', data });
    } catch (error) {
      sendError(res, error);
    }
  },

  submitResult: async (req, res) => {
    try {
      const ticketId = req.params.id;
      const body = req.body || {};
      const actorContext = buildActorContext(req);

      const serviceResult = await mfoService.submitResult({
        user: req.user,
        ticketId,
        body,
      });

      const srpfResult = await executeAction({
        processType: 'MFO_RESULT',
        instanceId: ticketId,
        action: SRPF_ACTIONS.SUBMIT,
        payload: body,
        actorContext,
      });

      res.status(200).json({
        status: 'success',
        message: 'Đã trình Tờ khai Nghiệm thu thành công.',
        correlation_id: srpfResult.correlationId,
        data: serviceResult,
      });
    } catch (error) {
      sendError(res, error);
    }
  },

  /**
   * 8. Admin Phê duyệt Nghiệm thu & Chốt Sổ thật (APPROVE - Gate 2 MFO_RESULT)
   * Kích hoạt Transaction 4 bước hóa giải quan hệ vòng và ghi Sổ thật
   */
  approveResult: async (req, res) => {
    try {
      const ticketId = req.params.id;
      const body = req.body || {};
      const actorContext = buildActorContext(req);

      const serviceResult = await mfoService.approveResult({
        user: req.user,
        ticketId,
        body,
      });

      const srpfResult = await executeAction({
        processType: 'MFO_RESULT',
        instanceId: ticketId,
        action: SRPF_ACTIONS.APPROVE,
        payload: body,
        actorContext,
      });

      res.status(200).json({
        status: 'success',
        message: 'Đã phê duyệt Nghiệm thu Tờ khai và chính thức ghi Sổ họ thành công.',
        correlation_id: srpfResult.correlationId,
        data: serviceResult,
      });
    } catch (error) {
      sendError(res, error);
    }
  },

  /**
   * 9. Admin Trả về Tờ khai Nghiệm thu (RETURN_FOR_REVISION - Gate 2 MFO_RESULT)
   */
  rejectResult: async (req, res) => {
    try {
      const ticketId = req.params.id;
      const body = req.body || {};
      const actorContext = buildActorContext(req);

      const serviceResult = await mfoService.rejectResult({
        user: req.user,
        ticketId,
        body,
      });

      const srpfResult = await executeAction({
        processType: 'MFO_RESULT',
        instanceId: ticketId,
        action: SRPF_ACTIONS.RETURN_FOR_REVISION,
        payload: {
          revision_request: body.reason || body.note || body.admin_note,
        },
        actorContext,
      });

      res.status(200).json({
        status: 'success',
        message: 'Đã trả Tờ khai Nghiệm thu về trạng thái sửa đổi.',
        correlation_id: srpfResult.correlationId,
        data: serviceResult,
      });
    } catch (error) {
      sendError(res, error);
    }
  },

  /**
   * <2026-10-12T17:30:00+07:00>
   * Purpose: Bác bỏ tờ khai cửa 2 qua SRPF REJECT của MFO_RESULT. Giữ plan_ok.
   */
  /**
   * [UNIFIED-E2E-V2.1 Lát 3] Trả ngược lô từ Cửa 2 về hàng đợi Cửa 1 (POST /api/mfo/plans/:id/result/return-to-gate1)
   * - Guard: UNDER_REVIEW, plan_ok = true, chưa result_ok; quyền CLAN_ADMIN / SYSTEM_ADMIN; reason >= 10 ký tự.
   * - Giữ nguyên proposed_anchor_member_id (Dotted Box) để Cửa 1 xem lại.
   */
  returnToGate1: async (req, res) => {
    try {
      const ticketId = req.params.id;
      const body = req.body || {};
      const serviceResult = await mfoService.returnToGate1({
        user: req.user,
        ticketId,
        body,
        correlationId: req.correlationId,
      });

      res.set('Cache-Control', 'no-store');
      return res.status(200).json({
        status: 'success',
        message: 'Đã trả lô MFO từ Cửa 2 về hàng đợi thẩm định Cửa 1 (giữ nguyên điểm neo đề xuất).',
        data: serviceResult,
      });
    } catch (error) {
      return sendError(res, error);
    }
  },

  terminateResult: async (req, res) => {
    try {
      const ticketId = req.params.id;
      const body = req.body || {};
      const actorContext = buildActorContext(req);
      const serviceResult = await mfoService.terminateResult({
        user: req.user,
        ticketId,
        body,
      });
      const srpfResult = await executeAction({
        processType: 'MFO_RESULT',
        instanceId: ticketId,
        action: SRPF_ACTIONS.REJECT,
        payload: {
          reason: serviceResult.reason,
          admin_note: serviceResult.reason,
        },
        actorContext,
      });
      res.status(200).json({
        status: 'success',
        message: 'Đã bác bỏ tờ khai. Khung đã duyệt vẫn được giữ.',
        correlation_id: srpfResult.correlationId,
        data: serviceResult,
      });
    } catch (error) {
      sendError(res, error);
    }
  },

  // ---------------------------------------------------------------------------
  // CÁC HÀM READ-ONLY VÀ TRUY VẤN DỮ LIỆU CÂY / FULL-SET
  // ---------------------------------------------------------------------------
  getDraftPayload: async (req, res) => {
    try {
      const data = await mfoService.getDraftPayload({
        user: req.user,
        ticketId: req.params.id,
      });
      res.set('Cache-Control', 'no-store');
      res.status(200).json({ status: 'success', data });
    } catch (error) {
      sendError(res, error);
    }
  },

  canCreate: async (req, res) => {
    try {
      const data = await mfoService.canCreate({ user: req.user });
      res.set('Cache-Control', 'no-store');
      res.status(200).json({ status: 'success', data });
    } catch (error) {
      sendError(res, error);
    }
  },

  listPlans: async (req, res) => {
    try {
      const data = await mfoService.listPlans({
        user: req.user,
        query: req.query || {},
      });
      res.set('Cache-Control', 'no-store');
      res.status(200).json({ status: 'success', data });
    } catch (error) {
      sendError(res, error);
    }
  },

  getPlan: async (req, res) => {
    try {
      const data = await mfoService.getPlan({
        user: req.user,
        ticketId: req.params.id,
      });
      res.set('Cache-Control', 'no-store');
      res.status(200).json({ status: 'success', data });
    } catch (error) {
      sendError(res, error);
    }
  },

  abortPlan: async (req, res) => {
    try {
      const data = await mfoService.abortPlan({
        user: req.user,
        ticketId: req.params.id,
        body: req.body || {},
      });
      res.set('Cache-Control', 'no-store');
      res.status(200).json({ status: 'success', data });
    } catch (error) {
      sendError(res, error);
    }
  },

  getOriginTree: async (req, res) => {
    try {
      const data = await mfoService.getOriginTree({
        user: req.user,
        originId: req.params.originId,
      });
      res.set('Cache-Control', 'no-store');
      res.status(200).json({ status: 'success', data });
    } catch (error) {
      sendError(res, error);
    }
  },

  getFullMfoSet: async (req, res) => {
    try {
      const data = await mfoService.getFullMfoSet({
        user: req.user,
        targetMemberId: req.params.targetMemberId || req.params.originId,
        selectedCanvasDepth: req.query.selected_canvas_depth ?? req.query.k,
      });
      res.set('Cache-Control', 'no-store');
      res.status(200).json({ status: 'success', data });
    } catch (error) {
      sendError(res, error);
    }
  },

  /**
   * [WP-U5L-01] Cấp hoặc thu hồi quyền lập lô 5L chưa gắn điểm neo (POST /api/mfo/grants/unanchored)
   */
  setUnanchoredGrant: async (req, res) => {
    try {
      const body = req.body || {};
      // [CODE-GAP-06] Ưu tiên tenant từ JWT (activeTenantId); body client chỉ dùng khi JWT không có tenant.
      const tenantId =
        req.user?.activeTenantId ||
        req.tenantId ||
        req.user?.tenantId ||
        req.user?.tenant_id ||
        body.tenant_id ||
        body.tenantId;
      const targetUserId = body.target_user_id || body.targetUserId;
      const data = await mfoGrantService.setUnanchoredGrant({
        actor: req.user,
        tenantId,
        targetUserId,
        enabled: body.enabled !== undefined ? body.enabled : true,
        maxOpenLots: body.max_open_lots ?? body.maxOpenLots ?? null,
        durationDays: body.duration_days ?? body.durationDays ?? null,
        reason: body.reason || '',
        correlationId: req.correlationId,
      });
      res.set('Cache-Control', 'no-store');
      res.status(200).json({ status: 'success', data });
    } catch (error) {
      sendError(res, error);
    }
  },

  /**
   * [WP-U5L-01] Kiểm tra trạng thái & hạn mức UNANCHORED_GRANT của phiên hiện tại
   */
  getMyUnanchoredGrantStatus: async (req, res) => {
    try {
      // [CODE-GAP-06] Ưu tiên tenant từ JWT (activeTenantId); query client chỉ dùng khi JWT không có tenant.
      const tenantId =
        req.user?.activeTenantId ||
        req.tenantId ||
        req.user?.tenantId ||
        req.user?.tenant_id ||
        req.query?.tenant_id ||
        req.query?.tenantId;
      const userId = req.user?.userId || req.user?.id;
      const data = await mfoGrantService.getUnanchoredGrantStatus({
        tenantId,
        userId,
      });
      res.set('Cache-Control', 'no-store');
      res.status(200).json({ status: 'success', data });
    } catch (error) {
      sendError(res, error);
    }
  },
};

module.exports = mfoController;
