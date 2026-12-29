/**
 * ============================================================================
 * PATH       : src/jobs/onboardingExpire.worker.js
 * DATETIME   : 2026-12-10T17:45:00+07:00
 * VERSION    : 1.2.0-AMEND-RP-OP-2026-03-SPRINT4
 * DESCRIPTION:
 * - PR-W5-2 & [AMEND-RP-OP-2026-03-BASELINE v7.0 - Sprint 4]:
 *   + Expire onboarding cases quá hạn (updated_at + 30d).
 *   + Whitelist: DRAFT, PENDING_VERIFICATION, PROFILE_COMPLETED, FAMILY_TREE_DRAFT, NEEDS_REVISION.
 *   + Batch LIMIT + FOR UPDATE SKIP LOCKED trên basePrisma (an toàn ngoài AsyncLocalStorage tenantContext).
 *   + [FUNC-10] Vô hiệu hóa đồng bộ toàn bộ token (beneficiary_token_hash, referral_token_hash,
 *     thời hạn) ngay khi hồ sơ chuyển sang EXPIRED.
 *   + [ARCH-05][ARCH-06] Đánh dấu dọn dẹp metadata.staging_cleanup = CLEANED nếu có staging data.
 *   + Atomic TX: status EXPIRED + notification PENDING + BPL ONBOARDING_CASE_EXPIRE.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-29 (Phase 1 patch, CODE-GAP-10): Chuyển thông báo AUTO_EXPIRE_30D từ tx.notifications.create sang silentEmit (Communication Orchestrator) sau khi basePrisma.$transaction commit (Tuân thủ QX Q1-Q4).
 * - 1.3.0-UAT-IMP10-11-DRAFT-72H (2026-12-10): Áp dụng TTL 72 giờ (3 ngày) riêng cho trạng thái DRAFT (REGISTER_DRAFT) để chống Bot làm phình dữ liệu, giữ nguyên 30 ngày cho các trạng thái còn lại (Tuân thủ QX Q1-Q4).
 * - 1.0.0-W5 (2026-07-27): policy Q1 confirmed.
 * - 1.1.0-AMEND-RP-OP-2026-03-SPRINT4 (2026-11-19):
 *   + Chuyển sang basePrisma để chạy nền không bị STRICT_TENANT_MODELS chặn.
 *   + Bổ sung PENDING_VERIFICATION vào whitelist; vô hiệu hóa đồng bộ token [FUNC-10]
 *     và cập nhật trạng thái staging_cleanup [ARCH-05][ARCH-06].
 * - 1.1.1-AMEND-RP-OP-2026-03-SPRINT4 (2026-11-19):
 *   + Truyền đầy đủ payload { case_id, previous_status, user_id } và context cho writeBpl
 *     để khớp hợp đồng schemaValidator ONBOARDING_CASE_EXPIRE trong bpl.service.js.
 * - 1.2.0-AMEND-RP-OP-2026-03-SPRINT4 (2026-11-19):
 *   + Gọi deleteObjectsByPrefix (hard-delete R2 staging objects) ngoài TX DB; cập nhật
 *     cleanup_status = CLEANED hoặc FAILED vào metadata.staging_cleanup [ARCH-05].
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

const crypto = require('crypto');
const { basePrisma } = require('../lib/prisma.js');
const { writeBpl } = require('../services/bpl.service');
const { silentEmit } = require('../modules/notifications/services/silentNotificationEmit.service');
const { buildJobActorContext } = require('../shared/utils/actorContext');
const { BPL_ACTIONS } = require('../shared/constants/bplActions');
const { mergeOnboardingMetadata } = require('../types/metadata');
const { deleteObjectsByPrefix } = require('../shared/storage/r2.storage.service');

/**
 * [UAT-IMP10/11] CẤU HÌNH TTL DỌN DẸP HỒ SƠ NHÁP CHỐNG BOT
 * - Mục đích: Tự động đóng các hồ sơ trạng thái DRAFT quá 72 giờ (3 ngày) và
 *   thu hồi draft_token (Magic Link/QR), trong khi vẫn giữ hạn 30 ngày cho
 *   các hồ sơ đã nộp hoặc đang chờ Ban Quản trị / người bảo lãnh xử lý.
 * - Lý do: Ngăn chặn Bot tạo hàng loạt bản nháp ở Bước 1 làm phình bảng
 *   onboarding_cases, nhưng vẫn đủ thời gian (3 ngày) để người cao tuổi hỏi
 *   lại thông tin gia phả và quay lại hoàn thiện.
 * - Cách giải quyết: Phân tách điều kiện thời gian trong claimExpiredCases:
 *   status = 'DRAFT' dùng draftExpireHours (72h), các trạng thái khác dùng
 *   expireDays (30 ngày).
 */
const DEFAULTS = {
  batchSize: 100,
  expireDays: 30,
  draftExpireHours: 72,
  nonDraftWhitelist: [
    'PENDING_VERIFICATION',
    'PROFILE_COMPLETED',
    'FAMILY_TREE_DRAFT',
    'NEEDS_REVISION',
  ],
};

/**
 * Claim batch case đủ điều kiện expire (72h với DRAFT, 30 ngày với các trạng thái chờ khác).
 */
async function claimExpiredCases(options = {}) {
  const batchSize = options.batchSize || DEFAULTS.batchSize;
  const expireDays = options.expireDays || DEFAULTS.expireDays;
  const draftExpireHours = options.draftExpireHours || DEFAULTS.draftExpireHours;
  const nonDraftWhitelist = options.nonDraftWhitelist || DEFAULTS.nonDraftWhitelist;

  return basePrisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw`
      SELECT id, correlation_id, user_id, tenant_id, status, metadata, updated_at
      FROM onboarding_cases
      WHERE deleted_at IS NULL
        AND (
          (
            status::text = 'DRAFT'
            AND updated_at < (NOW() - (${draftExpireHours}::text || ' hours')::interval)
          )
          OR (
            status::text = ANY(${nonDraftWhitelist}::text[])
            AND updated_at < (NOW() - (${expireDays}::text || ' days')::interval)
          )
        )
      ORDER BY updated_at ASC
      LIMIT ${batchSize}
      FOR UPDATE SKIP LOCKED
    `;
    return rows || [];
  });
}

/**
 * 1 case: Hard-delete staging R2 [ARCH-05] + EXPIRED + dọn token đồng bộ [FUNC-10] + PENDING notif + BPL.
 */
async function expireOne(caseRow, options = {}) {
  const correlationId =
    caseRow.correlation_id || crypto.randomUUID();

  const prevMeta =
    caseRow.metadata && typeof caseRow.metadata === 'object' ? caseRow.metadata : {};

  let stagingResult = null;
  let nextMeta = prevMeta;

  if (
    prevMeta.staging_cleanup &&
    typeof prevMeta.staging_cleanup === 'object' &&
    prevMeta.staging_cleanup.prefix
  ) {
    try {
      const delOut = await deleteObjectsByPrefix(prevMeta.staging_cleanup.prefix, {
        s3Client: options.s3Client || null,
        bucket: options.bucket || null,
      });
      stagingResult = {
        status: 'CLEANED',
        deletedCount: delOut.deletedCount || 0,
        skipped: Boolean(delOut.skipped),
      };
    } catch (r2Err) {
      stagingResult = {
        status: 'FAILED',
        deletedCount: 0,
        error: r2Err.message || 'R2_CLEANUP_FAILED',
      };
    }

    nextMeta = mergeOnboardingMetadata(prevMeta, {
      staging_cleanup: {
        prefix: prevMeta.staging_cleanup.prefix,
        cleanup_status: stagingResult.status,
      },
    });
  }

  const txResult = await basePrisma.$transaction(async (tx) => {

    const updated = await tx.onboarding_cases.updateMany({
      where: {
        id: caseRow.id,
        status: { in: DEFAULTS.whitelist },
        deleted_at: null,
      },
      data: {
        status: 'EXPIRED',
        expired_at: new Date(),
        updated_at: new Date(),
        // [FUNC-10] Vô hiệu hóa đồng bộ toàn bộ token khi case tự động hết hạn
        beneficiary_token_hash: null,
        beneficiary_token_expires_at: null,
        referral_token_hash: null,
        referral_expires_at: null,
        metadata: nextMeta,
      },
    });

    if (updated.count === 0) {
      return { id: caseRow.id, ok: false, reason: 'ALREADY_CHANGED' };
    }

    // [CODE-GAP-10] Thông báo phát qua Communication Orchestrator sau khi transaction commit

    const actorContext = buildJobActorContext({
      jobName: 'onboardingExpire',
      correlationId,
      tenantId: caseRow.tenant_id || null,
    });

    await writeBpl({
      processType: 'ONBOARDING_CASE_EXPIRE',
      actorContext,
      action: BPL_ACTIONS.ONBOARDING_EXPIRED,
      context: {
        target_id: caseRow.id,
        target_name: `Onboarding case expired (${caseRow.status})`,
      },
      payload: {
        case_id: caseRow.id,
        previous_status: caseRow.status,
        user_id: caseRow.user_id,
      },
      extraMetadata: {
        case_id: caseRow.id,
        previous_status: caseRow.status,
        user_id: caseRow.user_id,
        ...(stagingResult ? { staging_cleanup_result: stagingResult } : {}),
      },
      tx,
    });

    console.log(
      `[onboardingExpire] EXPIRED case=${caseRow.id} correlationId=${correlationId}`
    );
    return { id: caseRow.id, ok: true, correlationId };
  });

  if (txResult && txResult.ok && caseRow.user_id) {
    await silentEmit(
      'ONBOARDING_CANCELLED',
      {
        userId: caseRow.user_id,
        correlationId: txResult.correlationId,
        title: 'Hồ sơ onboarding đã hết hạn',
        content:
          'Hồ sơ đăng ký/gia nhập của bác đã hết thời hạn xử lý và được hệ thống đánh dấu hết hạn. Vui lòng tạo hồ sơ mới nếu vẫn có nhu cầu.',
        level: 'WARNING',
        reliability: 'HIGH',
        executeImmediately: false,
        metadata: {
          case_id: caseRow.id,
          tenant_id: caseRow.tenant_id || null,
          previous_status: caseRow.status,
          reason: 'AUTO_EXPIRE_30D',
          target_name: `Onboarding case #${caseRow.id}`,
          source: 'onboardingExpire.worker',
        },
      },
      { source: 'onboardingExpire.worker', caseId: caseRow.id }
    );
  }

  return txResult;
}

async function runOnce(options = {}) {
  const claimed = await claimExpiredCases(options);
  if (claimed.length === 0) {
    console.log('[onboardingExpire] no cases to expire');
    return { claimed: 0, results: [] };
  }
  console.log(`[onboardingExpire] claimed=${claimed.length}`);
  const results = [];
  for (const row of claimed) {
    try {
      results.push(await expireOne(row, options));
    } catch (err) {
      console.error(`[onboardingExpire] fail case=${row.id}`, err.message);
      results.push({ id: row.id, ok: false, reason: err.message });
    }
  }
  return { claimed: claimed.length, results };
}

module.exports = {
  claimExpiredCases,
  expireOne,
  runOnce,
  DEFAULTS,
};
