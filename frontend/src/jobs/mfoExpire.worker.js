/**
 * =============================================================================
 * PATH        : src/jobs/mfoExpire.worker.js
 * DATETIME    : 2026-11-29T17:30:00+07:00
 * VERSION     : 1.1.0-WP-U5L-01-GRANT-EXPIRE
 * DESCRIPTION :
 * - Bảo toàn 100% logic cũ: Hết hạn `proposals.expires_at` thì nhả cửa người soạn
 *   (DRAFT, NEEDS_REVISION, APPROVED -> WITHDRAWN); PENDING và UNDER_REVIEW chỉ nhắc.
 * - [WP-U5L-01] Bổ sung quét hết hạn `UNANCHORED_GRANT` trên `user_member_links.metadata`:
 *   + Nếu lô UNANCHORED đang ở trạng thái nháp (`DRAFT`, `NEEDS_REVISION`): Tự động thu hồi
 *     sang `WITHDRAWN` (`cancel_reason = 'GRANT_EXPIRED'`) và nhả `hold_member_ids = []`.
 *   + Nếu lô UNANCHORED đã nộp (`PENDING`, `UNDER_REVIEW`, hoặc `APPROVED` đã qua Cửa 1):
 *     GIỮ NGUYÊN trên hàng đợi để Cửa 1 / Cửa 2 hoàn tất xét duyệt.
 * CHANGELOGS  :
 * - 2026-10-10T21:32:00+07:00 | v1.0.0-AMENDMENT3-EXPIRE | Khởi tạo mfoExpire.worker.js.
 * - 2026-11-29T17:30:00+07:00 | v1.1.0-WP-U5L-01-GRANT-EXPIRE | Bổ sung xử lý hết hạn
 *   UNANCHORED_GRANT (hủy lô DRAFT/NEEDS_REVISION, giữ nguyên lô đã SUBMITTED).
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

const { prisma } = require('../lib/prisma.js');
const { mergeUserMemberLinkMetadata } = require('../types/metadata.js');

const RELEASE_STATUSES = ['DRAFT', 'NEEDS_REVISION', 'APPROVED'];
const REMIND_STATUSES = ['PENDING', 'UNDER_REVIEW'];
const GRANT_DRAFT_STATUSES = ['DRAFT', 'NEEDS_REVISION'];

/**
 * Quét và xử lý các UNANCHORED_GRANT đã quá hạn `expires_at`.
 * Mục đích: Tự hủy các lô UNANCHORED đang ở trạng thái nháp (DRAFT/NEEDS_REVISION),
 * đồng thời giữ nguyên các lô đã nộp (PENDING/UNDER_REVIEW) để hoàn tất thẩm định.
 */
async function sweepExpiredUnanchoredGrants(now = new Date(), batchSize = 100) {
  const expiredDraftLots = [];
  const preservedSubmittedLots = [];

  if (typeof prisma.user_member_links?.findMany !== 'function') {
    return { expiredGrantLinks: 0, expiredDraftLots, preservedSubmittedLots };
  }

  const candidateLinks = await prisma.user_member_links.findMany({
    where: {
      deleted_at: null,
      status: 'DA_DUYET',
    },
    select: {
      id: true,
      user_id: true,
      tenant_id: true,
      metadata: true,
    },
    take: batchSize * 5,
  });

  const expiredLinks = candidateLinks.filter((link) => {
    const grant = link.metadata?.unanchored_grant;
    if (!grant || grant.enabled !== true || !grant.expires_at) return false;
    const exp = new Date(grant.expires_at);
    return !Number.isNaN(exp.getTime()) && exp.getTime() <= now.getTime();
  });

  for (const link of expiredLinks) {
    const currentGrant = link.metadata.unanchored_grant;
    const nextMetadata = mergeUserMemberLinkMetadata(link.metadata, {
      unanchored_grant: {
        ...currentGrant,
        enabled: false,
        expired_closed_at: now.toISOString(),
      },
    });

    await prisma.user_member_links.updateMany({
      where: { id: link.id, tenant_id: link.tenant_id, deleted_at: null },
      data: {
        metadata: nextMetadata,
        updated_at: now,
      },
    });

    const userProposals = await prisma.proposals.findMany({
      where: {
        tenant_id: link.tenant_id,
        requester_user_id: link.user_id,
        ticket_type: { in: ['MFO_REVIEW', 'BRANCH_REVIEW'] },
        deleted_at: null,
        status: { in: ['DRAFT', 'NEEDS_REVISION', 'PENDING', 'UNDER_REVIEW', 'APPROVED'] },
      },
      select: {
        id: true,
        status: true,
        payload: true,
      },
    });

    for (const prop of userProposals) {
      const pl = prop.payload && typeof prop.payload === 'object' ? prop.payload : {};
      if (pl.lot_mode !== 'UNANCHORED') continue;
      if (prop.status === 'APPROVED' && pl.result_ok === true) continue;

      if (GRANT_DRAFT_STATUSES.includes(prop.status)) {
        await prisma.proposals.updateMany({
          where: { id: prop.id, tenant_id: link.tenant_id, deleted_at: null },
          data: {
            status: 'WITHDRAWN',
            hold_member_ids: [],
            expires_at: null,
            payload: {
              ...pl,
              cancel_reason: 'GRANT_EXPIRED',
              expired_at: now.toISOString(),
              hold_released: true,
            },
            updated_at: now,
          },
        });
        expiredDraftLots.push(prop.id);
      } else {
        // Lô đã trình duyệt (PENDING / UNDER_REVIEW / APPROVED Cửa 1) -> Giữ nguyên chờ duyệt
        preservedSubmittedLots.push(prop.id);
      }
    }
  }

  return {
    expiredGrantLinks: expiredLinks.length,
    expiredDraftLots,
    preservedSubmittedLots,
  };
}

async function runOnce(options = {}) {
  const batchSize = options.batchSize || 100;
  const now = options.now instanceof Date ? options.now : new Date();

  const due = await prisma.proposals.findMany({
    where: {
      deleted_at: null,
      expires_at: { lte: now },
      status: { in: [...RELEASE_STATUSES, ...REMIND_STATUSES] },
    },
    select: {
      id: true,
      status: true,
      tenant_id: true,
      requester_user_id: true,
      payload: true,
    },
    orderBy: { expires_at: 'asc' },
    take: batchSize,
  });

  const released = [];
  const reminded = [];

  for (const row of due) {
    const payload = row.payload || {};
    if (payload.result_ok === true) continue;

    if (REMIND_STATUSES.includes(row.status)) {
      console.warn('[mfoExpire] remind only', { id: row.id, status: row.status });
      reminded.push(row.id);
      continue;
    }

    await prisma.proposals.update({
      where: { id: row.id },
      data: {
        status: 'WITHDRAWN',
        hold_member_ids: [],
        expires_at: null,
        payload: {
          ...payload,
          expired_at: now.toISOString(),
          hold_released: true,
        },
        updated_at: now,
      },
    });
    released.push(row.id);
  }

  const grantSweep = await sweepExpiredUnanchoredGrants(now, batchSize);

  return {
    scanned: due.length,
    released,
    reminded,
    grantSweep,
  };
}

module.exports = {
  runOnce,
  sweepExpiredUnanchoredGrants,
};
