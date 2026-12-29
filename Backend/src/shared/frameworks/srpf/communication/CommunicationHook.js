/**
 * PATH       : backend/src/shared/frameworks/srpf/communication/CommunicationHook.js
 * DATETIME   : 2026-08-13T14:45:00+07:00
 * VERSION    : 0.7.1-phase3.4
 * DESCRIPTION: After-commit communication hook for SRPF.
 *              Maps SRPF logical events → notification_event enum (schema).
 *              Uses silentEmit → notificationOrchestrator (Register UAT path).
 *
 * Policy:
 * - After TX commit only
 * - Failure must NOT break business success
 * - No correlationId → no emit
 * CHANGELOGS:
 * - [v0.8.0-PHASE1-CODE-GAP-10] (2026-12-29): Tách sự kiện MFO_PLAN_RETURN_FOR_REVISION & MFO_RESULT_RETURN_FOR_REVISION khỏi *_REJECTED (ánh xạ sang ONBOARDING_REVISION_REQUESTED kèm nội dung trả sửa riêng theo SRPF_EVENT_TEXT), bỏ khóa trùng srpf_event trong metadata, giữ nguyên snapshot target_name (QX Q1-Q4).
 */

'use strict';

const path = require('path');

/**
 * SRPF logical event (Executor: `${processType}_${action}`)
 * → Prisma enum notification_event
 */
const SRPF_EVENT_TO_NOTIFICATION_EVENT = Object.freeze({
  MEMBER_PROMOTE_SUBMIT: 'ONBOARDING_SUBMITTED',
  MEMBER_PROMOTE_START_REVIEW: 'ONBOARDING_UNDER_REVIEW',
  MEMBER_PROMOTE_RETURN_FOR_REVISION: 'ONBOARDING_REVISION_REQUESTED',
  MEMBER_PROMOTE_APPROVE: 'ONBOARDING_APPROVED',
  MEMBER_PROMOTE_REJECT: 'ONBOARDING_REJECTED',
  MEMBER_PROMOTE_CANCEL: 'ONBOARDING_CANCELLED',
  MEMBER_PROMOTE_WITHDRAW: 'ONBOARDING_CANCELLED',
  MEMBER_PROMOTE_SAVE_DRAFT: null,
  MFO_PLAN_SUBMIT: 'MFO_PLAN_SUBMITTED',
  MFO_PLAN_APPROVE: 'MFO_PLAN_APPROVED',
  MFO_PLAN_REJECT: 'MFO_PLAN_REJECTED',
  MFO_PLAN_RETURN_FOR_REVISION: 'ONBOARDING_REVISION_REQUESTED',
  MFO_RESULT_SUBMIT: 'MFO_RESULT_SUBMITTED',
  MFO_RESULT_APPROVE: 'MFO_RESULT_APPROVED',
  MFO_RESULT_REJECT: 'MFO_RESULT_REJECTED',
  MFO_RESULT_RETURN_FOR_REVISION: 'ONBOARDING_REVISION_REQUESTED',
});

/** Default Vietnamese copy (orchestrator catalog may still apply by enum name) */
const NOTIFICATION_EVENT_TEXT = Object.freeze({
  ONBOARDING_SUBMITTED: {
    title: 'Hồ sơ thành viên đã được gửi',
    content: 'Hồ sơ đề nghị chính thức hóa thành viên đã được gửi để xem xét.',
  },
  ONBOARDING_UNDER_REVIEW: {
    title: 'Hồ sơ đang được xem xét',
    content: 'Ban quản trị đang xem xét hồ sơ thành viên của bác.',
  },
  ONBOARDING_REVISION_REQUESTED: {
    title: 'Yêu cầu bổ sung hồ sơ',
    content: 'Hồ sơ cần được bổ sung / chỉnh sửa trước khi phê duyệt.',
  },
  ONBOARDING_APPROVED: {
    title: 'Thành viên đã được chính thức hóa',
    content: 'Hồ sơ của bác đã được phê duyệt. Trạng thái thành viên: Chính thức.',
  },
  ONBOARDING_REJECTED: {
    title: 'Hồ sơ chưa được phê duyệt',
    content: 'Hồ sơ đề nghị chính thức hóa thành viên chưa được phê duyệt.',
  },
  MFO_PLAN_SUBMITTED: {
    title: 'Có khung 5L mới chờ duyệt',
    content: 'Một tờ trình khung năm đời vừa được trình. Vào hàng đợi thẩm định để xem.',
  },
  MFO_PLAN_APPROVED: {
    title: 'Khung 5L đã được duyệt',
    content: 'Khung năm đời đã có tem. Có thể khai tờ khai theo phiếu.',
  },
  MFO_PLAN_REJECTED: {
    title: 'Khung 5L chưa được duyệt',
    content: 'Khung năm đời chưa được duyệt hoặc bị trả về sửa.',
  },
  MFO_RESULT_SUBMITTED: {
    title: 'Có tờ khai nghiệm thu mới',
    content: 'Một tờ khai nghiệm thu vừa được trình.',
  },
  MFO_RESULT_APPROVED: {
    title: 'Tờ khai đã được nghiệm thu',
    content: 'Tờ khai đã được duyệt và ghi sổ họ.',
  },
  MFO_RESULT_REJECTED: {
    title: 'Tờ khai chưa được nghiệm thu',
    content: 'Tờ khai nghiệm thu chưa được duyệt.',
  },
});

/** Nội dung riêng theo mã sự kiện SRPF (ưu tiên trước NOTIFICATION_EVENT_TEXT) */
const SRPF_EVENT_TEXT = Object.freeze({
  MFO_PLAN_RETURN_FOR_REVISION: {
    title: 'Yêu cầu bổ sung Khung 5L (Cửa 1)',
    content: 'Ban quản trị yêu cầu bác bổ sung/chỉnh sửa Khung 5L theo bút phê từng mục rồi nộp lại.',
  },
  MFO_RESULT_RETURN_FOR_REVISION: {
    title: 'Yêu cầu bổ sung Tờ khai nghiệm thu (Cửa 2)',
    content: 'Ban quản trị yêu cầu bác chỉnh sửa Tờ khai nghiệm thu theo bút phê từng mục rồi nộp lại.',
  },
});

function loadSilentEmit() {
  const candidates = [
    path.join(__dirname, '../../../../modules/notifications/services/silentNotificationEmit.service.js'),
    path.join(__dirname, '../../../modules/notifications/services/silentNotificationEmit.service.js'),
  ];

  for (const p of candidates) {
    try {
      // eslint-disable-next-line import/no-dynamic-require, global-require
      const mod = require(p);
      if (mod && typeof mod.silentEmit === 'function') return mod.silentEmit;
    } catch (_) {
      /* next */
    }
  }

  try {
    // eslint-disable-next-line global-require
    const mod = require('../../../../modules/notifications/services/silentNotificationEmit.service');
    if (mod && typeof mod.silentEmit === 'function') return mod.silentEmit;
  } catch (_) {
    /* ignore */
  }

  return null;
}

function resolveUserId(instance, actorContext) {
  if (instance && instance.user_id) return instance.user_id;
  const actor = actorContext && (actorContext.user_id || actorContext.actor_id);
  if (actor && /^[0-9a-f-]{36}$/i.test(actor)) return actor;
  return null;
}

/**
 * Map SRPF event string to notification_event enum value.
 * @param {string} srpfEvent
 * @returns {string|null}
 */
function toNotificationEvent(srpfEvent) {
  if (!srpfEvent) return null;
  if (Object.prototype.hasOwnProperty.call(SRPF_EVENT_TO_NOTIFICATION_EVENT, srpfEvent)) {
    return SRPF_EVENT_TO_NOTIFICATION_EVENT[srpfEvent];
  }
  // Already a valid-looking ONBOARDING_* name from caller
  if (typeof srpfEvent === 'string' && srpfEvent.startsWith('ONBOARDING_')) {
    return srpfEvent;
  }
  return null;
}

/**
 * @param {object} params
 * @param {string} params.event - e.g. MEMBER_PROMOTE_SUBMIT
 * @param {string|null} params.correlationId
 * @param {object} params.instance
 * @param {object} params.actorContext
 */
async function emit({ event, correlationId, instance, actorContext }) {
  if (!correlationId) {
    return null;
  }

  const notificationEvent = toNotificationEvent(event);
  if (!notificationEvent) {
    console.warn('[SRPF CommunicationHook] skip emit — unmapped event_type', {
      event,
      correlationId,
    });
    return null;
  }

  const silentEmit = loadSilentEmit();
  if (!silentEmit) {
    console.warn('[SRPF CommunicationHook] silentEmit not found — skip');
    return null;
  }

  const text = SRPF_EVENT_TEXT[event] || NOTIFICATION_EVENT_TEXT[notificationEvent] || {};
  const userId = resolveUserId(instance, actorContext);
  const base = {
    correlationId,
    correlation_id: correlationId,
    title: text.title,
    content: text.content,
    metadata: {
      source: 'SRPF',
      srpf_event: event,
      target_name: instance?.target_name || instance?.payload?.lot_title || null,
      notification_event: notificationEvent,
      instance_id: instance && instance.id,
      process_storage: instance && instance._storage,
      case_type: instance && instance.case_type,
      status: instance && (instance.currentState || instance.status),
    },
    executeImmediately: false,
  };

  const results = [];
  if (userId) {
    results.push(await silentEmit(notificationEvent, { ...base, userId }, { source: 'SRPF.CommunicationHook', instanceId: instance && instance.id }));
  }

  if (event === 'MFO_PLAN_SUBMIT' && instance && instance.tenant_id) {
    try {
      const { prisma } = require('../../../../lib/prisma.js');
      const admins = await prisma.users.findMany({
        where: {
          tenant_id: instance.tenant_id,
          role: { in: ['CLAN_ADMIN', 'SYSTEM_ADMIN'] },
          deleted_at: null,
        },
        select: { id: true },
      });
      for (const admin of admins) {
        if (!admin.id || admin.id === userId) continue;
        results.push(await silentEmit(notificationEvent, {
          ...base,
          userId: admin.id,
          title: 'Có khung 5L mới chờ duyệt',
          content: 'Một tờ trình khung năm đời vừa được trình. Vào hàng đợi thẩm định để xem.',
        }, { source: 'SRPF.CommunicationHook.admin', instanceId: instance.id }));
      }
    } catch (err) {
      console.warn('[SRPF CommunicationHook] admin fan-out failed', err && err.message);
    }
  }

  return results;
}

module.exports = {
  emit,
  resolveUserId,
  toNotificationEvent,
  SRPF_EVENT_TO_NOTIFICATION_EVENT,
  NOTIFICATION_EVENT_TEXT,
};
