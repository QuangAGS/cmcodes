/**
 * =============================================================================
 * PATH        : src/modules/mfo/mfo.grant.js
 * DATETIME    : 2026-11-29T17:30:00+07:00
 * VERSION     : 1.1.0-WP-U5L-REVIEW-FIX-GRANT-EXPIRY
 * DESCRIPTION :
 * - [AMEND-MFO-2026-01 V3.2 - WP-U5L-01] Quản lý cấp, thu hồi và kiểm tra quyền
 *   lập lô 5L chưa gắn điểm neo (UNANCHORED_GRANT) cho EEU:
 *   + Đọc cấu hình động `MFO_UNANCHORED_GRANT_DEFAULTS` từ `system_configs`
 *     (fallback: defaultMaxOpenLots=2, minDurationDays=7, maxDurationDays=30, defaultDurationDays=14).
 *   + Lưu trữ an toàn vào `user_member_links.metadata.unanchored_grant` thông qua
 *     `mergeUserMemberLinkMetadata` và ghi vết `audit_logs`.
 *   + Cung cấp `assertCanCreateUnanchoredLot` (INV-02) kiểm tra hiệu lực grant & quota lô mở.
 * CHANGELOGS  :
 * - 2026-11-29: Khởi tạo mfo.grant.js phục vụ Single 5L Pipeline V3.2.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4. Không hard-code hạn mức mặc định.
 */

'use strict';

const { prisma, audit } = require('../../lib/prisma.js');
const { mergeUserMemberLinkMetadata } = require('../../types/metadata.js');

const CONFIG_KEY = 'MFO_UNANCHORED_GRANT_DEFAULTS';
const FALLBACK_DEFAULTS = Object.freeze({
  defaultMaxOpenLots: 2,
  minDurationDays: 7,
  maxDurationDays: 30,
  defaultDurationDays: 14,
});

const OPEN_UNANCHORED_STATUSES = Object.freeze([
  'DRAFT',
  'PENDING',
  'UNDER_REVIEW',
  'NEEDS_REVISION',
  'APPROVED', // Đã duyệt Cửa 1, đang chờ hoàn tất Cửa 2 (result_ok != true)
]);

function fail(message, statusCode, code, extra = null) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  err.isOperational = true;
  if (extra) Object.assign(err, extra);
  throw err;
}

/**
 * Đọc cấu hình động MFO_UNANCHORED_GRANT_DEFAULTS từ bảng system_configs.
 * Mục đích: Không hard-code hạn mức hay thời hạn mặc định trong logic nghiệp vụ.
 */
async function getUnanchoredGrantDefaults(db = prisma) {
  try {
    if (typeof db.system_configs?.findFirst === 'function') {
      const cfg = await db.system_configs.findFirst({
        where: { key: CONFIG_KEY },
        select: { value: true },
      });
      const val = cfg?.value && typeof cfg.value === 'object' ? cfg.value : {};
      return {
        defaultMaxOpenLots: Number.isInteger(Number(val.defaultMaxOpenLots))
          ? Number(val.defaultMaxOpenLots)
          : FALLBACK_DEFAULTS.defaultMaxOpenLots,
        minDurationDays: Number.isInteger(Number(val.minDurationDays))
          ? Number(val.minDurationDays)
          : FALLBACK_DEFAULTS.minDurationDays,
        maxDurationDays: Number.isInteger(Number(val.maxDurationDays))
          ? Number(val.maxDurationDays)
          : FALLBACK_DEFAULTS.maxDurationDays,
        defaultDurationDays: Number.isInteger(Number(val.defaultDurationDays))
          ? Number(val.defaultDurationDays)
          : FALLBACK_DEFAULTS.defaultDurationDays,
      };
    }
  } catch (_) {
    /* Fallback an toàn nếu bảng chưa seed */
  }
  return { ...FALLBACK_DEFAULTS };
}

/**
 * Cấp hoặc thu hồi quyền UNANCHORED_GRANT cho một thành viên EEU trong dòng họ.
 */
async function setUnanchoredGrant({
  actor,
  tenantId,
  targetUserId,
  enabled = true,
  maxOpenLots = null,
  durationDays = null,
  reason = '',
  correlationId = null,
  db = prisma,
}) {
  const actorId = actor?.userId || actor?.id;
  if (!actorId) fail('Thiếu thông tin người cấp quyền.', 401, 'UNAUTHENTICATED');

  const role = String(actor?.roleInTenant || actor?.role || '').toUpperCase();
  if (!['CLAN_ADMIN', 'SYSTEM_ADMIN'].includes(role)) {
    fail('Chỉ CLAN_ADMIN hoặc SYSTEM_ADMIN mới được cấp/thu hồi UNANCHORED_GRANT.', 403, 'FORBIDDEN');
  }

  if (!tenantId || !targetUserId) {
    fail('Thiếu tenantId hoặc targetUserId.', 400, 'BAD_REQUEST');
  }

  const link = await db.user_member_links.findFirst({
    where: {
      tenant_id: tenantId,
      user_id: targetUserId,
      deleted_at: null,
    },
    orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
  });

  if (!link) {
    fail('Thành viên chưa có liên kết hợp lệ trong dòng họ này.', 404, 'MEMBER_LINK_NOT_FOUND');
  }
  if (link.status !== 'DA_DUYET') {
    fail('Chỉ cấp UNANCHORED_GRANT cho thành viên đã duyệt chính thức (DA_DUYET).', 422, 'MEMBER_NOT_APPROVED');
  }

  const defaults = await getUnanchoredGrantDefaults(db);
  const now = new Date();
  const isEnabling = Boolean(enabled);

  let resolvedMaxLots = defaults.defaultMaxOpenLots;
  if (maxOpenLots != null) {
    const parsedLots = Number(maxOpenLots);
    if (!Number.isInteger(parsedLots) || parsedLots < 1 || parsedLots > 10) {
      fail('Hạn mức số lô mở đồng thời (maxOpenLots) phải là số nguyên từ 1 đến 10.', 400, 'INVALID_GRANT_QUOTA');
    }
    resolvedMaxLots = parsedLots;
  }

  let resolvedDuration = defaults.defaultDurationDays;
  if (durationDays != null) {
    const parsedDays = Number(durationDays);
    if (
      !Number.isInteger(parsedDays) ||
      parsedDays < defaults.minDurationDays ||
      parsedDays > defaults.maxDurationDays
    ) {
      fail(
        `Thời hạn cấp quyền (durationDays) phải nằm trong khoảng ${defaults.minDurationDays} đến ${defaults.maxDurationDays} ngày.`,
        400,
        'INVALID_GRANT_DURATION'
      );
    }
    resolvedDuration = parsedDays;
  }

  const prevGrant = link.metadata?.unanchored_grant || null;
  const expiresAt = isEnabling
    ? new Date(now.getTime() + resolvedDuration * 24 * 60 * 60 * 1000).toISOString()
    : prevGrant?.expires_at || now.toISOString();

  const nextGrant = {
    version: 1,
    enabled: isEnabling,
    max_open_lots: resolvedMaxLots,
    duration_days: resolvedDuration,
    granted_by: isEnabling ? actorId : prevGrant?.granted_by || actorId,
    granted_at: isEnabling ? now.toISOString() : prevGrant?.granted_at || now.toISOString(),
    expires_at: expiresAt,
    revoked_by: isEnabling ? null : actorId,
    revoked_at: isEnabling ? null : now.toISOString(),
    reason: String(reason || '').trim() || null,
  };

  const nextMetadata = mergeUserMemberLinkMetadata(link.metadata, {
    unanchored_grant: nextGrant,
  });

  await db.user_member_links.updateMany({
    where: { id: link.id, tenant_id: tenantId, deleted_at: null },
    data: {
      metadata: nextMetadata,
      changed_by: actorId,
      updated_at: now,
    },
  });

  if (typeof audit?.create === 'function') {
    await audit.create({
      data: {
        table_name: 'user_member_links',
        record_id: link.id,
        action: 'CAP_NHAT',
        tenant_id: tenantId,
        changed_by: actorId,
        correlation_id: correlationId || null,
        old_data: { unanchored_grant: prevGrant },
        new_data: { unanchored_grant: nextGrant },
        change_reason: isEnabling
          ? `Cấp quyền UNANCHORED_GRANT (${resolvedDuration} ngày, tối đa ${resolvedMaxLots} lô)`
          : 'Thu hồi quyền UNANCHORED_GRANT',
      },
    }).catch(() => {});
  }

  return {
    linkId: link.id,
    tenantId,
    targetUserId,
    unanchoredGrant: nextGrant,
  };
}

/**
 * Truy vấn trạng thái quyền UNANCHORED_GRANT và số lô UNANCHORED đang mở của user hiện tại.
 */
async function getUnanchoredGrantStatus({ tenantId, userId, db = prisma }) {
  if (!tenantId || !userId) {
    return {
      canCreateUnanchored: false,
      reasonCode: 'MISSING_CONTEXT',
      grant: null,
      openUnanchoredLotsCount: 0,
      remainingQuota: 0,
    };
  }

  const link = await db.user_member_links.findFirst({
    where: {
      tenant_id: tenantId,
      user_id: userId,
      status: 'DA_DUYET',
      deleted_at: null,
    },
    orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
    select: { id: true, role_in_tenant: true, metadata: true },
  });

  if (!link) {
    return {
      canCreateUnanchored: false,
      reasonCode: 'NO_ACTIVE_LINK',
      grant: null,
      openUnanchoredLotsCount: 0,
      remainingQuota: 0,
    };
  }

  const grant = link.metadata?.unanchored_grant || null;
  if (!grant || grant.enabled !== true) {
    return {
      canCreateUnanchored: false,
      reasonCode: 'UNANCHORED_GRANT_REQUIRED',
      grant,
      openUnanchoredLotsCount: 0,
      remainingQuota: 0,
    };
  }

  const now = new Date();
  const expiresAt = grant.expires_at ? new Date(grant.expires_at) : null;
  if (!expiresAt || Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= now.getTime()) {
    return {
      canCreateUnanchored: false,
      reasonCode: 'UNANCHORED_GRANT_EXPIRED',
      grant,
      openUnanchoredLotsCount: 0,
      remainingQuota: 0,
    };
  }

  const openProposals = await db.proposals.findMany({
    where: {
      tenant_id: tenantId,
      requester_user_id: userId,
      ticket_type: { in: ['MFO_REVIEW', 'BRANCH_REVIEW'] },
      deleted_at: null,
      status: { in: OPEN_UNANCHORED_STATUSES },
    },
    select: { id: true, status: true, payload: true },
  });

  const activeUnanchoredLots = openProposals.filter((p) => {
    const pl = p.payload && typeof p.payload === 'object' ? p.payload : {};
    if (pl.lot_mode !== 'UNANCHORED') return false;
    // Nếu đã hoàn tất Cửa 2 (result_ok === true) thì không tính vào hạn mức đang mở
    if (p.status === 'APPROVED' && pl.result_ok === true) return false;
    return true;
  });

  const maxOpen = Number(grant.max_open_lots) || 2;
  const openCount = activeUnanchoredLots.length;
  const remainingQuota = Math.max(0, maxOpen - openCount);

  return {
    canCreateUnanchored: remainingQuota > 0,
    reasonCode: remainingQuota > 0 ? 'ALLOWED' : 'UNANCHORED_QUOTA_EXCEEDED',
    grant,
    openUnanchoredLotsCount: openCount,
    remainingQuota,
  };
}

/**
 * Chốt chặn bất biến INV-02: Kiểm tra user có đủ điều kiện tạo/trình lô UNANCHORED hay không.
 */
async function assertCanCreateUnanchoredLot({ tenantId, userId, ignoreTicketId = null, db = prisma }) {
  const info = await getUnanchoredGrantStatus({ tenantId, userId, db });
  const nowMs = Date.now();
  const rawExp = info.grant?.expires_at ? new Date(info.grant.expires_at).getTime() : null;

  if (info.reasonCode === 'UNANCHORED_GRANT_EXPIRED' || (rawExp !== null && !Number.isNaN(rawExp) && rawExp <= nowMs)) {
    fail(
      'Quyền lập lô 5 đời chưa gắn điểm neo (UNANCHORED_GRANT) của bạn đã hết hạn. Vui lòng liên hệ Quản trị viên dòng họ để gia hạn.',
      403,
      'UNANCHORED_GRANT_EXPIRED',
      { expires_at: info.grant?.expires_at || null }
    );
  }

  if (!info.grant || info.grant.enabled !== true) {
    fail(
      'Bạn chưa được Quản trị viên cấp quyền lập lô 5 đời chưa gắn điểm neo (UNANCHORED_GRANT). Vui lòng chọn một người gốc trên Sổ Họ.',
      403,
      'UNANCHORED_GRANT_REQUIRED'
    );
  }

  // Nếu đang cập nhật chính bản nháp/tờ trình đang mở thì không tính trùng chính nó vào quota
  let effectiveOpenCount = info.openUnanchoredLotsCount;
  if (ignoreTicketId && effectiveOpenCount > 0) {
    const existing = await db.proposals.findFirst({
      where: { id: ignoreTicketId, tenant_id: tenantId, deleted_at: null },
      select: { status: true, payload: true },
    });
    if (
      existing &&
      OPEN_UNANCHORED_STATUSES.includes(existing.status) &&
      existing.payload?.lot_mode === 'UNANCHORED'
    ) {
      effectiveOpenCount = Math.max(0, effectiveOpenCount - 1);
    }
  }

  const maxOpen = Number(info.grant.max_open_lots) || 2;
  if (effectiveOpenCount >= maxOpen) {
    fail(
      `Bạn đã đạt giới hạn tối đa ${maxOpen} lô 5 đời chưa gắn điểm neo đang mở đồng thời. Vui lòng chờ duyệt hoặc hoàn tất các lô hiện tại.`,
      409,
      'UNANCHORED_QUOTA_EXCEEDED',
      { max_open_lots: maxOpen, open_count: effectiveOpenCount }
    );
  }

  return info;
}

module.exports = {
  CONFIG_KEY,
  FALLBACK_DEFAULTS,
  OPEN_UNANCHORED_STATUSES,
  getUnanchoredGrantDefaults,
  setUnanchoredGrant,
  getUnanchoredGrantStatus,
  assertCanCreateUnanchoredLot,
};
