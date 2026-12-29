/**
 * ============================================================================
 * PATH       : Backend/src/workers/nopRevisionExpire.worker.js
 * DATETIME   : 2026-12-29T17:00:00+07:00
 * VERSION    : 1.0.0-PHASE2-CODE-GAP-13
 * DESCRIPTION:
 * - Worker xử lý SLA 72 giờ cho hồ sơ NOP ở trạng thái NEEDS_REVISION:
 *   + Quét các hồ sơ NEEDS_REVISION đã quá hạn revision_deadline_at (hoặc updated_at + 72h).
 *   + Chuyển sang trạng thái từ chối mềm (status = 'REJECTED', metadata.rejection_kind = 'SOFT_REJECTED')
 *     một cách idempotent (updateMany where status = 'NEEDS_REVISION') và an toàn đa dòng họ (basePrisma).
 *   + Ghi BPL (writeBpl) trong cùng transaction và phát thông báo sau commit qua Communication Orchestrator (silentEmit).
 * CHANGELOGS :
 *   - 2026-12-29 (v1.0.0-PHASE2-CODE-GAP-13): Khởi tạo worker SLA 72h -> SOFT_REJECTED cho NOP revision loop (Tuân thủ QX Q1-Q4).
 * ============================================================================
 */

'use strict';

const crypto = require('crypto');
const { basePrisma } = require('../lib/prisma');
const { writeBpl } = require('../services/bpl.service');
const { silentEmit } = require('../modules/notifications/services/silentNotificationEmit.service');
const { buildJobActorContext } = require('../shared/utils/actorContext');

const SLA_HOURS = 72;
const DEFAULT_BATCH_SIZE = 50;

function isCaseOverdueForRevision(caseRow, nowMs = Date.now()) {
  if (!caseRow || caseRow.status !== 'NEEDS_REVISION' || caseRow.deleted_at) {
    return false;
  }
  const meta = caseRow.metadata && typeof caseRow.metadata === 'object' ? caseRow.metadata : {};
  if (meta.revision_deadline_at) {
    const deadlineMs = Date.parse(meta.revision_deadline_at);
    if (!Number.isNaN(deadlineMs)) {
      return deadlineMs <= nowMs;
    }
  }
  const fallbackRef = caseRow.updated_at || caseRow.created_at;
  if (!fallbackRef) return false;
  const refMs = new Date(fallbackRef).getTime();
  if (Number.isNaN(refMs)) return false;
  return refMs + SLA_HOURS * 60 * 60 * 1000 <= nowMs;
}

async function claimOverdueRevisionCases(options = {}) {
  const prismaClient = options.prismaClient || basePrisma;
  const batchSize = Math.max(1, Number(options.batchSize) || DEFAULT_BATCH_SIZE);
  const nowMs = options.now ? new Date(options.now).getTime() : Date.now();

  const candidates = await prismaClient.onboarding_cases.findMany({
    where: {
      status: 'NEEDS_REVISION',
      deleted_at: null,
    },
    orderBy: { updated_at: 'asc' },
    take: batchSize * 2,
  });

  return candidates.filter((row) => isCaseOverdueForRevision(row, nowMs)).slice(0, batchSize);
}

async function expireRevisionCase(caseRow, options = {}) {
  const prismaClient = options.prismaClient || basePrisma;
  const writeBplFn = options.writeBplFn || writeBpl;
  const emitFn = options.emitFn || silentEmit;
  const nowDate = options.now ? new Date(options.now) : new Date();
  const nowIso = nowDate.toISOString();

  if (!isCaseOverdueForRevision(caseRow, nowDate.getTime())) {
    return { id: caseRow?.id || null, ok: false, reason: 'NOT_OVERDUE' };
  }

  const caseCorrelationId = caseRow.correlation_id || null;
  const actionCorrelationId = crypto.randomUUID();
  const prevMeta = caseRow.metadata && typeof caseRow.metadata === 'object' ? caseRow.metadata : {};
  const nextMeta = {
    ...prevMeta,
    rejection_kind: 'SOFT_REJECTED',
    soft_rejected: true,
    soft_rejected_at: nowIso,
    soft_reject_reason: 'REVISION_SLA_72H_EXPIRED',
    soft_reject_sla_hours: SLA_HOURS,
  };

  const txResult = await prismaClient.$transaction(async (tx) => {
    const updated = await tx.onboarding_cases.updateMany({
      where: {
        id: caseRow.id,
        status: 'NEEDS_REVISION',
        deleted_at: null,
      },
      data: {
        status: 'REJECTED',
        updated_at: nowDate,
        metadata: nextMeta,
      },
    });

    if (!updated || updated.count === 0) {
      return { id: caseRow.id, ok: false, reason: 'ALREADY_CHANGED' };
    }

    const actorContext = buildJobActorContext({
      jobName: 'nopRevisionExpire',
      correlationId: actionCorrelationId,
      tenantId: caseRow.tenant_id || null,
    });

    await writeBplFn({
      processType: 'ONBOARDING_CASE_EXPIRE',
      actorContext,
      action: 'NOP_REVISION_SLA_72H_SOFT_REJECTED',
      processStatus: 'SUCCESS',
      context: {
        target_id: caseRow.id,
        target_name: `NOP Revision SLA 72h Soft-Reject (${caseRow.id})`,
      },
      payload: {
        case_id: caseRow.id,
        case_correlation_id: caseCorrelationId,
        previous_status: 'NEEDS_REVISION',
        new_status: 'REJECTED',
        rejection_kind: 'SOFT_REJECTED',
        reason: 'REVISION_SLA_72H_EXPIRED',
        sla_hours: SLA_HOURS,
        user_id: caseRow.user_id,
      },
      tx,
    });

    return {
      id: caseRow.id,
      ok: true,
      status: 'SOFT_REJECTED',
      correlationId: actionCorrelationId,
      caseCorrelationId,
    };
  });

  if (txResult && txResult.ok && caseRow.user_id) {
    await emitFn(
      'ONBOARDING_REJECTED',
      {
        userId: caseRow.user_id,
        correlationId: txResult.correlationId,
        title: 'Hồ sơ bổ sung quá hạn 72 giờ (Tạm đóng)',
        content:
          'Hồ sơ cần bổ sung của bác đã quá thời hạn 72 giờ nên hệ thống tạm đóng (Soft-Rejected). Bác có thể mở lại hồ sơ để tiếp tục bổ sung bất cứ lúc nào.',
        level: 'WARNING',
        reliability: 'HIGH',
        executeImmediately: false,
        metadata: {
          case_id: caseRow.id,
          case_correlation_id: caseCorrelationId,
          tenant_id: caseRow.tenant_id || null,
          rejection_kind: 'SOFT_REJECTED',
          reason: 'REVISION_SLA_72H_EXPIRED',
          target_name: `Onboarding case #${caseRow.id}`,
          source: 'nopRevisionExpire.worker',
        },
      },
      { source: 'nopRevisionExpire.worker', caseId: caseRow.id }
    );
  }

  return txResult;
}

async function runOnce(options = {}) {
  const claimed = await claimOverdueRevisionCases(options);
  if (claimed.length === 0) {
    return { claimed: 0, results: [] };
  }
  const results = [];
  for (const row of claimed) {
    try {
      results.push(await expireRevisionCase(row, options));
    } catch (err) {
      console.error(`[nopRevisionExpire] fail case=${row.id}`, err?.message || err);
      results.push({ id: row.id, ok: false, reason: err?.message || 'WORKER_ERROR' });
    }
  }
  return { claimed: claimed.length, results };
}

function startScheduler({ intervalMs = 15 * 60 * 1000, ...options } = {}) {
  const timer = setInterval(() => {
    runOnce(options).catch((err) => {
      console.error('[nopRevisionExpire] scheduled run failed:', err?.message || err);
    });
  }, intervalMs);
  if (typeof timer.unref === 'function') timer.unref();
  return timer;
}

module.exports = {
  SLA_HOURS,
  DEFAULT_BATCH_SIZE,
  isCaseOverdueForRevision,
  claimOverdueRevisionCases,
  expireRevisionCase,
  runOnce,
  startScheduler,
};
