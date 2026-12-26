/**
 * ============================================================================
 * PATH       : src/modules/public/publicSearch.routes.js
 * DATETIME   : 2026-11-19T14:00:00+07:00
 * VERSION    : 1.5.0-AMEND-RP-OP-2026-03-SPRINT3
 * DESCRIPTION:
 * - [AMEND-RP-OP-2026-02 V1.5.0 & AMEND-RP-OP-2026-03 G2] API công khai cho Guest Claim (C2) & Multi-Home (C1):
 *   1) GET /api/public/tenants/search?q=
 *      - Rate limit theo IP; q tối thiểu 2 ký tự.
 *      - Trả { id, name, slug } của các dòng họ HOAT_DONG, không lộ dữ liệu thành viên.
 *   2) GET /api/public/tenants/:tenantId/members/claim-search?q=
 *      - Rate limit tối đa 15 request/phút/IP; q tối thiểu 2 ký tự.
 *      - Chỉ truy vấn status = 'CHINH_THUC', deleted_at = null.
 *      - KHÔNG lọc is_clan = true để cho phép cả con rể / con dâu (is_clan = false) tìm và nhận hồ sơ (EM).
 *      - Trả payload nhận diện phả hệ tối thiểu kèm is_clan, child_type và cờ is_claimed
 *        (đánh dấu nút thành viên đã có tài khoản liên kết DA_DUYET, không lộ PII).
 *      - Tuyệt đối không trả SĐT, email, địa chỉ, ngày/tháng sinh.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-11-12T20:55:00+07:00 (v1.2.0-MULTIHOME-AMEND03-G2-NO-ISCLAN-FILTER): Bỏ lọc is_clan = true.
 * - 2026-11-13T17:15:00+07:00 (v1.3.0-MULTIHOME-UAT-BUG2-ISCLAN-MARRIAGE-RESOLVE):
 *   + Select is_clan, child_type, marriages_as_husband, marriages_as_wife và trả về is_clan + child_type
 *     đã suy diễn chuẩn (CON_RE / CON_DAU cho ngoại tộc) trong claim-search.
 * - 2026-11-14T11:15:00+07:00 (v1.4.0-MULTIHOME-UAT-BUG4-CLAIMED-FLAG):
 *   + Fix UAT Bug 4: Trả thêm boolean is_claimed (kiểm tra user_member_links status = 'DA_DUYET')
 *     để giao diện khóa sớm nút thành viên đã có chủ sở hữu ngay từ Bước 1.
 * - 2026-11-19T14:00:00+07:00 (v1.5.0-AMEND-RP-OP-2026-03-SPRINT3):
 *   + Gắn createPublicSearchGuard (Logic-Tier Rate-Limiter Redis Lua + Fail-Closed Turnstile
 *     khi Redis down) cho /tenants/search và /tenants/:tenantId/members/claim-search [NFR-02].
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

const express = require('express');
const router = express.Router();

const { basePrisma } = require('../../lib/prisma.js');
const { asyncHandler } = require('../../shared/errors');
const {
  publicSearchRateLimiter,
  publicClaimSearchRateLimiter,
} = require('../../middlewares/rateLimit.middleware');
const { createPublicSearchGuard } = require('../../services/logicRateLimiter.service');
const { UUID_REGEX } = require('../auth/registrationValidator');

/**
 * Suy diễn tư cách Nội tộc / Ngoại tộc (is_clan) và vai vế (child_type) từ members + marriages.
 * Khắc phục trường hợp schema.prisma đặt @default(CON_DE) cho thành viên ngoại tộc (is_clan = false).
 */
function resolveMemberClanRelation(member) {
  if (!member) {
    return { isClan: true, childType: 'CON_DE' };
  }
  const isClan = member.is_clan !== false;
  const hasClanWife = (member.marriages_as_husband || []).some(
    (m) =>
      m.members_marriages_wife_idTomembers &&
      m.members_marriages_wife_idTomembers.is_clan !== false
  );
  const hasClanHusband = (member.marriages_as_wife || []).some(
    (m) =>
      m.members_marriages_husband_idTomembers &&
      m.members_marriages_husband_idTomembers.is_clan !== false
  );
  const isMarriedToClanMember = hasClanWife || hasClanHusband;

  if (!isClan) {
    if (
      member.child_type === 'CON_RE' ||
      member.child_type === 'CON_DAU' ||
      member.child_type === 'KHAC'
    ) {
      return { isClan: false, childType: member.child_type };
    }
    if (isMarriedToClanMember || member.child_type === 'CON_DE' || !member.child_type) {
      const inferred =
        member.gender === 'NAM'
          ? 'CON_RE'
          : member.gender === 'NU'
            ? 'CON_DAU'
            : 'KHAC';
      return { isClan: false, childType: inferred };
    }
    return { isClan: false, childType: member.child_type };
  }

  return {
    isClan: true,
    childType: member.child_type || 'CON_DE',
  };
}

/**
 * 5.1 Tìm dòng họ công khai cho Guest
 * GET /api/public/tenants/search?q=
 */
router.get(
  '/tenants/search',
  publicSearchRateLimiter,
  createPublicSearchGuard({ bucket: 'public_tenants', maxRequests: 30, windowSeconds: 60 }),
  asyncHandler(async (req, res) => {
    const rawQ = req.query.q ?? req.query.keyword ?? '';
    const keyword = String(rawQ).trim();

    if (keyword.length < 2) {
      return res.status(400).json({
        status: 'error',
        code: 'QUERY_TOO_SHORT',
        message: 'Từ khóa tìm kiếm dòng họ cần tối thiểu 2 ký tự.',
      });
    }

    const tenants = await basePrisma.tenants.findMany({
      where: {
        deleted_at: null,
        status: 'HOAT_DONG',
        OR: [
          { name: { contains: keyword, mode: 'insensitive' } },
          { slug: { contains: keyword, mode: 'insensitive' } },
          { description: { contains: keyword, mode: 'insensitive' } },
          { slogan: { contains: keyword, mode: 'insensitive' } },
          {
            originAddress: {
              OR: [
                { admin_area: { contains: keyword, mode: 'insensitive' } },
                { locality: { contains: keyword, mode: 'insensitive' } },
                { sub_locality: { contains: keyword, mode: 'insensitive' } },
                { line1: { contains: keyword, mode: 'insensitive' } },
                { full_address: { contains: keyword, mode: 'insensitive' } },
              ],
            },
          },
        ],
      },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        logo_url: true,
        slogan: true,
        origin_address_id: true,
        originAddress: {
          select: {
            line1: true,
            sub_locality: true,
            locality: true,
            admin_area: true,
            full_address: true,
            notes: true,
          },
        },
        branches: {
          where: {
            deleted_at: null,
            status: 'MERGED',
          },
          select: {
            id: true,
            name: true,
            description: true,
            parent_id: true,
          },
          orderBy: { name: 'asc' },
        },
      },
      take: 20,
      orderBy: { name: 'asc' },
    });

    const formattedTenants = tenants.map((t) => {
      const addr = t.originAddress;
      const originAddressText = addr
        ? addr.full_address ||
          [addr.line1, addr.sub_locality, addr.locality, addr.admin_area]
            .map((x) => String(x || '').trim())
            .filter(Boolean)
            .join(', ') ||
          addr.notes ||
          ''
        : '';
      return {
        id: t.id,
        name: t.name,
        slug: t.slug,
        description: t.description || '',
        logo_url: t.logo_url || '',
        slogan: t.slogan || '',
        origin_address_id: t.origin_address_id || null,
        origin_address_text: originAddressText,
        branches: Array.isArray(t.branches) ? t.branches : [],
      };
    });

    return res.status(200).json({
      status: 'success',
      data: formattedTenants,
    });
  })
);

/**
 * 5.2 Tìm thành viên chính thức trên cây để Claim (EM) cho Guest
 * GET /api/public/tenants/:tenantId/members/claim-search?q=
 */
router.get(
  '/tenants/:tenantId/members/claim-search',
  publicClaimSearchRateLimiter,
  createPublicSearchGuard({ bucket: 'public_claim_members', maxRequests: 15, windowSeconds: 60 }),
  asyncHandler(async (req, res) => {
    const { tenantId } = req.params;
    const rawQ = req.query.q ?? req.query.keyword ?? '';
    const keyword = String(rawQ).trim();

    if (!tenantId || !UUID_REGEX.test(String(tenantId).trim())) {
      return res.status(400).json({
        status: 'error',
        code: 'INVALID_TENANT_ID',
        message: 'Mã định danh dòng họ không hợp lệ.',
      });
    }

    if (keyword.length < 2) {
      return res.status(400).json({
        status: 'error',
        code: 'QUERY_TOO_SHORT',
        message: 'Từ khóa tìm kiếm thành viên cần tối thiểu 2 ký tự.',
      });
    }

    const tenant = await basePrisma.tenants.findFirst({
      where: {
        id: tenantId,
        deleted_at: null,
        status: 'HOAT_DONG',
      },
      select: { id: true },
    });

    if (!tenant) {
      return res.status(404).json({
        status: 'error',
        code: 'TENANT_NOT_FOUND',
        message: 'Không tìm thấy dòng họ hoặc dòng họ chưa kích hoạt.',
      });
    }

    // Chỉ lấy thành viên CHINH_THUC, chưa xóa mềm
    const members = await basePrisma.members.findMany({
      where: {
        tenant_id: tenantId,
        status: 'CHINH_THUC',
        deleted_at: null,
        // KHÔNG lọc is_clan để cho phép cả con rể / con dâu (is_clan = false) tìm và nhận hồ sơ (EM)
        AND: [
          {
            OR: [
              { full_name: { contains: keyword, mode: 'insensitive' } },
              { alias: { contains: keyword, mode: 'insensitive' } },
            ],
          },
        ],
      },
      select: {
        id: true,
        full_name: true,
        alias: true,
        gender: true,
        is_clan: true,
        child_type: true,
        generation: true,
        birth_year: true,
        branch: {
          select: { name: true },
        },
        father: {
          select: { full_name: true },
        },
        mother: {
          select: { full_name: true },
        },
        marriages_as_husband: {
          where: { deleted_at: null },
          select: {
            id: true,
            members_marriages_wife_idTomembers: {
              select: { id: true, is_clan: true },
            },
          },
          take: 5,
        },
        marriages_as_wife: {
          where: { deleted_at: null },
          select: {
            id: true,
            members_marriages_husband_idTomembers: {
              select: { id: true, is_clan: true },
            },
          },
          take: 5,
        },
      },
      take: 15,
      orderBy: [{ generation: 'asc' }, { full_name: 'asc' }],
    });

    const memberIds = members.map((m) => m.id);
    const activeLinks =
      memberIds.length > 0
        ? await basePrisma.user_member_links.findMany({
            where: {
              tenant_id: tenantId,
              member_id: { in: memberIds },
              status: 'DA_DUYET',
              deleted_at: null,
            },
            select: { member_id: true },
          })
        : [];
    const claimedMemberIds = new Set(activeLinks.map((l) => l.member_id));

    // Payload tối thiểu — tuyệt đối không trả SĐT, email, địa chỉ, ngày/tháng sinh
    const sanitized = members.map((m) => {
      const rel = resolveMemberClanRelation(m);
      return {
        id: m.id,
        full_name: m.full_name,
        alias: m.alias || null,
        generation: m.generation ?? null,
        branch_name: m.branch?.name || null,
        father_name: m.father?.full_name || null,
        mother_name: m.mother?.full_name || null,
        birth_year: m.birth_year ?? null,
        is_clan: rel.isClan,
        child_type: rel.childType,
        is_claimed: claimedMemberIds.has(m.id),
      };
    });

    return res.status(200).json({
      status: 'success',
      data: sanitized,
    });
  })
);

/**
 * GET /api/public/tenants/:tenantId/connect-info
 * NOP-AMEND-003 v3.1.6: Trả về thông tin kết nối công khai của dòng họ & CLAN_ADMIN.
 */
router.get('/tenants/:tenantId/connect-info', async (req, res, next) => {
  try {
    const tenantId = String(req.params.tenantId || '').trim();
    if (!tenantId) {
      return res.status(400).json({ status: 'error', message: 'Thiếu tenantId.' });
    }

    const prismaMod = require('../../lib/prisma');
    const prismaClient = prismaMod.basePrisma || prismaMod.prisma || prismaMod;
    const tenant = await prismaClient.tenants.findFirst({
      where: { id: tenantId },
      select: { id: true, name: true, slug: true, description: true },
    });

    if (!tenant) {
      return res.status(404).json({ status: 'error', message: 'Không tìm thấy dòng họ.' });
    }

    let socialSpaces = [];
    if (typeof prismaClient.tenant_social_spaces?.findMany === 'function') {
      try {
        socialSpaces = await prismaClient.tenant_social_spaces.findMany({
          where: { tenant_id: tenantId },
          orderBy: { created_at: 'desc' },
          take: 10,
        });
      } catch {
        socialSpaces = [];
      }
    }

    let adminChannels = [];
    if (!socialSpaces || socialSpaces.length === 0) {
      try {
        let adminMemberIds = [];
        // SSOT Multi-Home: role thực sự của EU nằm trên bảng user_member_links
        if (typeof prismaClient.user_member_links?.findMany === 'function') {
          const links = await prismaClient.user_member_links.findMany({
            where: {
              tenant_id: tenantId,
              role_in_tenant: 'CLAN_ADMIN',
              status: 'DA_DUYET',
              deleted_at: null,
            },
            select: { member_id: true, user_id: true },
            take: 10,
          });
          adminMemberIds = links.map((l) => l.member_id).filter(Boolean);
        }
        // Fallback legacy: users.role = CLAN_ADMIN
        if (adminMemberIds.length === 0 && typeof prismaClient.users?.findMany === 'function') {
          const admins = await prismaClient.users.findMany({
            where: { tenant_id: tenantId, role: 'CLAN_ADMIN', deleted_at: null },
            select: { member_id: true },
            take: 10,
          });
          adminMemberIds = admins.map((a) => a.member_id).filter(Boolean);
        }

        const uniqueIds = Array.from(new Set(adminMemberIds));
        const membersList =
          uniqueIds.length > 0 && typeof prismaClient.members?.findMany === 'function'
            ? await prismaClient.members.findMany({
                where: { id: { in: uniqueIds }, tenant_id: tenantId, deleted_at: null },
                select: { id: true, full_name: true, social_profiles: true },
              })
            : [];

        for (const mem of membersList) {
          const sp = mem.social_profiles && typeof mem.social_profiles === 'object' ? mem.social_profiles : {};
          const chs = Array.isArray(sp.channels) ? sp.channels : [];
          for (const ch of chs) {
            if (ch && ch.is_contact_public !== false && (ch.value || ch.qr_url || ch.qr_media_id)) {
              let freshQrUrl = null;
              // Luôn ký lại presigned URL mới từ qr_media_id (tránh URL cũ trong DB hết hạn 3600s)
              if (ch.qr_media_id && typeof prismaClient.media?.findFirst === 'function') {
                try {
                  const mediaRow = await prismaClient.media.findFirst({
                    where: { id: ch.qr_media_id, deleted_at: null },
                    select: { id: true, storage_key: true, file_url: true },
                  });
                  if (mediaRow?.storage_key) {
                    const r2 = require('../../shared/storage/r2.storage.service.js');
                    if (typeof r2.getPresignedGetUrl === 'function') {
                      const signed = await r2.getPresignedGetUrl(mediaRow.storage_key, 3600);
                      freshQrUrl = typeof signed === 'string' ? signed : (signed?.url || signed?.signedUrl || null);
                    }
                  }
                  if (!freshQrUrl && mediaRow?.file_url) {
                    freshQrUrl = mediaRow.file_url;
                  }
                } catch (signErr) {
                  console.warn('[connect-info] Lỗi ký lại QR URL:', signErr?.message || signErr);
                }
              }
              if (!freshQrUrl && ch.qr_url && !String(ch.qr_url).startsWith('blob:')) {
                freshQrUrl = ch.qr_url;
              }

              adminChannels.push({
                id: ch.id || `${mem.id}_${ch.platform}`,
                platform: ch.platform || 'OTHER',
                name: ch.label || `${ch.platform} — ${mem.full_name}`,
                description: ch.value || '',
                invite_url: String(ch.value || '').startsWith('http') ? ch.value : null,
                qr_media_id: ch.qr_media_id || null,
                qr_url: freshQrUrl,
              });
            }
          }
        }
      } catch (e) {
        console.warn('[connect-info] Lỗi đọc kênh CLAN_ADMIN từ user_member_links:', e?.message || e);
        adminChannels = [];
      }
    }

    return res.status(200).json({
      status: 'success',
      data: {
        tenant,
        socialSpaces:
          Array.isArray(socialSpaces) && socialSpaces.length > 0
            ? socialSpaces
            : adminChannels,
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
