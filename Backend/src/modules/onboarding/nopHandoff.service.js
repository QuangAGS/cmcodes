/**
 * ============================================================================
 * PATH       : src/modules/onboarding/nopHandoff.service.js
 * DATETIME   : 2026-12-14T11:55:00+07:00
 * VERSION    : 1.1.0-NOP-V3.1-SLICE2
 * DESCRIPTION:
 * - Thực thi bàn giao nguyên tử từ NOP v3.1.0 sang MFO (Clean NOP -> MFO Handoff):
 *   1. Tuyệt đối KHÔNG tạo bản ghi DU_BI trên bảng members hay nhánh tạm trước khi APPROVE.
 *   2. Khi APPROVE, thực thi trong một giao dịch nguyên tử (Strict Lock Ordering):
 *      - Ghi hồ sơ thành viên vào bảng `members` (status = 'CHINH_THUC' cho ANC-1 /
 *        CLAN_SETUP; status = 'DU_BI' cho ANC-0/2/3/4).
 *      - Ghi địa chỉ 3 cấp quê quán / cư trú vào bảng `addresses` (upsert an toàn
 *        theo unique constraint `[tenant_id, country_code, full_address]`).
 *      - Ghi / kích hoạt liên kết `user_member_links` kèm `approved_ep_member_id`
 *        (status = 'DA_DUYET' cho ANC-1/CLAN_SETUP; status = 'DRAFT' Sandbox cho ANC-0/2/3/4).
 *      - Xuất gói hạt giống `MFO_BOOTSTRAP_SEED` (đồng bộ với `rap_seed` trong `mfo.seed.js`)
 *        vào `onboarding_cases.metadata` để MFO 5L khởi tạo ngay không nhập lại.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T11:45:00+07:00: Khởi tạo nopHandoff.service.js cho NOP v3.1.0 Slice 2 (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T11:46:00+07:00: Bổ sung null-safety fallback `lockCtx?.shouldBeDefault ?? false` khi gọi upsertLink (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T11:55:00+07:00: Chuẩn hóa khởi tạo lỗi qua factory createError của shared/errors sau khi đối chiếu SSOT AppError.js & httpMap.js (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-26T23:45:00+07:00: [AMEND-MFO-2026-02-NOP-HANDOFF-GATE-Frozen V1.2] Resolve luồng MFO bằng resolveMfoFlowFromNop (đọc đúng thứ tự ưu tiên seed -> spaf, map alias, Fail-Closed INVALID_NOP_ANCHOR_LEVEL, không fallback âm thầm); lưu bền vững mfo_flow_id vào rap_seed & MFO_BOOTSTRAP_SEED; idempotency theo caseId / op_case_id / correlation_id (replay trả kết quả hiện có); dùng mã lỗi SSOT onboarding.codes (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

const { basePrisma } = require('../../lib/prisma');
const { createError } = require('../../shared/errors');
const ONBOARDING_CODES = require('../../shared/errors/codes/onboarding.codes');
const { mergeOnboardingMetadata } = require('../../types/metadata');
const { SPAF_SCHEMA_VERSION, validateSpafPayload } = require('./spaf');
const { onboardingLockService } = require('./onboardingLock.service');
const { onboardingStateMachineService } = require('./onboardingStateMachine.service');
const { membershipLinkService } = require('../membership/membershipLink.service');
const { resolveMfoFlowFromNop } = require('../mfo/mfo.payload.js');

/**
 * - Mục đích: Xác định chế độ MFO, trạng thái thành viên và trạng thái liên kết từ điểm neo NOP.
 * - Lý do: Thực thi INV-NOP-05: ANC-1 và CTX-05 (CLAN_SETUP) vào thẳng cây chính (DA_DUYET / CHINH_THUC);
 *          các điểm neo chưa xác định chắc chắn (ANC-0, ANC-2, ANC-3, ANC-4) vào chế độ DRAFT Sandbox.
 * - Cách giải quyết: Ánh xạ cặp (context_code, anchor_type) sang { mfoMode, memberStatus, umlStatus }.
 */
function resolveHandoffRoutingPolicy(spaf) {
  const ctx = String(spaf?.context_code || 'CTX-04').toUpperCase();
  const anchor = String(spaf?.anchor_type || 'ANC-0').toUpperCase();

  if (ctx === 'CTX-05') {
    return {
      mfoMode: 'CLAN_SETUP',
      memberStatus: 'CHINH_THUC',
      umlStatus: 'DA_DUYET',
      roleInTenant: 'CLAN_ADMIN',
      memberRole: 'TRUONG_HO',
    };
  }

  if (anchor === 'ANC-1' || ctx === 'CTX-02') {
    return {
      mfoMode: 'EP_LOCKED',
      memberStatus: 'CHINH_THUC',
      umlStatus: 'DA_DUYET',
      roleInTenant: 'USER',
      memberRole: 'THANH_VIEN',
    };
  }

  return {
    mfoMode: 'UN_EP',
    memberStatus: 'DU_BI',
    umlStatus: 'DRAFT',
    roleInTenant: 'USER',
    memberRole: 'THANH_VIEN',
  };
}

/**
 * - Mục đích: Tạo hoặc tái sử dụng bản ghi địa chỉ 3 cấp trong bảng `addresses` của tenant.
 * - Lý do: Đảm bảo không vi phạm ràng buộc duy nhất `uq_addresses_tenant_country_full`
 *          và tránh tạo bản ghi trùng lặp (QX Q3).
 * - Cách giải quyết: Kiểm tra full_address; tìm bản ghi hiện có trong tenant (deleted_at: null)
 *                   hoặc tạo mới và trả về address.id.
 */
async function resolveOrCreateTenantAddress(tx, { tenantId, addrObj, actorId = null }) {
  if (!tenantId || !addrObj || typeof addrObj !== 'object') {
    return null;
  }

  const parts = [
    addrObj.line1,
    addrObj.line2,
    addrObj.sub_locality,
    addrObj.locality,
    addrObj.admin_area,
  ]
    .map((x) => String(x || '').trim())
    .filter(Boolean);

  const fullAddress = String(addrObj.full_address || parts.join(', ')).trim().slice(0, 500);
  if (!fullAddress) {
    return null;
  }

  const countryCode = String(addrObj.country_code || 'VN').trim().toUpperCase().slice(0, 2) || 'VN';

  const existing = await tx.addresses.findFirst({
    where: {
      tenant_id: String(tenantId),
      country_code: countryCode,
      full_address: fullAddress,
      deleted_at: null,
    },
    select: { id: true },
  });

  if (existing) {
    return existing.id;
  }

  const created = await tx.addresses.create({
    data: {
      tenant_id: String(tenantId),
      country_code: countryCode,
      postal_code: addrObj.postal_code ? String(addrObj.postal_code).slice(0, 20) : null,
      admin_area: addrObj.admin_area ? String(addrObj.admin_area).slice(0, 100) : null,
      locality: addrObj.locality ? String(addrObj.locality).slice(0, 100) : null,
      sub_locality: addrObj.sub_locality ? String(addrObj.sub_locality).slice(0, 100) : null,
      line1: addrObj.line1 ? String(addrObj.line1).slice(0, 255) : null,
      line2: addrObj.line2 ? String(addrObj.line2).slice(0, 255) : null,
      full_address: fullAddress,
      notes: addrObj.notes ? String(addrObj.notes).slice(0, 255) : null,
      changed_by: actorId ? String(actorId) : null,
    },
    select: { id: true },
  });

  return created.id;
}

/**
 * - Mục đích: Xây dựng gói dữ liệu hạt giống MFO_BOOTSTRAP_SEED (và rap_seed tương thích mfo.seed.js).
 * - Lý do: Bàn giao sạch toàn bộ thông tin thành viên & 5 vai trò thân nhân trung tính sang MFO 5L
 *          để người dùng vẽ tiếp cây gia đình mà không phải gõ lại dữ liệu đã khai ở NOP.
 * - Cách giải quyết: Đóng gói spf_snapshot, relatives_snapshot, approved_ep_member_id và mfo_mode.
 */
function buildMfoBootstrapSeed({ caseRecord, spaf, routing, memberId, nowIso, flow = null }) {
  const { spf } = spaf;
  // [AMEND-MFO-2026-02 V1.2] mfo_flow_id được giải quyết Fail-Closed và lưu bền vững vào seed.
  const resolvedFlow = flow || resolveMfoFlowFromNop(null, spaf);
  return {
    seed_version: SPAF_SCHEMA_VERSION,
    source_onboarding_case_id: caseRecord.id,
    context_code: spaf.context_code || 'CTX-04',
    anchor_type: spaf.anchor_type || 'ANC-0',
    anchor_level: resolvedFlow.anchor_level,
    mfo_flow_id: resolvedFlow.mfo_flow_id,
    lot_mode: resolvedFlow.lotMode,
    anchor_relation_type: resolvedFlow.anchorRelationType,
    require_anchor_at_gate2: resolvedFlow.requireAnchorAtGate2,
    mfo_mode: routing.mfoMode,
    approved_ep_member_id: memberId,
    uml_link_status: routing.umlStatus,
    spf_snapshot: spf,
    relatives_snapshot: Array.isArray(spaf.relatives) ? spaf.relatives : [],
    generated_at: nowIso,
  };
}

class NopHandoffService {
  /**
   * - Mục đích: Phê duyệt hồ sơ NOP và bàn giao nguyên tử sang MFO / Cây gia phả.
   * - Lý do: Thực thi INV-NOP-05 & QX Q3: chỉ tạo/cập nhật members, addresses, user_member_links
   *          và MFO_BOOTSTRAP_SEED tại thời điểm APPROVE bên trong một giao dịch nguyên tử.
   * - Cách giải quyết: Sử dụng onboardingLockService.executeWithStrictLock để khóa hàng một chiều,
   *                   ghi đồng bộ các bảng liên quan, cập nhật approved_ep_member_id và chuyển
   *                   trạng thái hồ sơ sang APPROVED.
   *
   * @param {object} params
   * @param {string} params.caseId
   * @param {string} params.reviewerId
   * @param {string} [params.reviewNote='Đã phê duyệt hồ sơ NOP v3.1']
   * @param {string|null} [params.approvedAnchorMemberId=null]
   * @param {string|null} [params.correlationId=null]
   * @param {import('@prisma/client').PrismaClient} [db=basePrisma]
   */
  /**
   * [AMEND-MFO-2026-02 V1.2] Idempotency: nếu hồ sơ (tra theo caseId / op_case_id / correlation_id)
   * đã APPROVED/MERGED thì trả về kết quả bàn giao hiện có, không tạo trùng members/links/seed.
   */
  async findExistingHandoffResult(db, caseRecord) {
    const meta = caseRecord.metadata && typeof caseRecord.metadata === 'object' ? caseRecord.metadata : {};
    const seed = meta.rap_seed?.mfo_bootstrap_seed || null;
    const memberId = caseRecord.primary_member_id || seed?.approved_ep_member_id || null;
    let link = null;
    if (typeof db.user_member_links?.findFirst === 'function') {
      link = await db.user_member_links.findFirst({
        where: {
          user_id: String(caseRecord.user_id),
          ...(memberId ? { member_id: String(memberId) } : {}),
          ...(caseRecord.tenant_id ? { tenant_id: String(caseRecord.tenant_id) } : {}),
          deleted_at: null,
        },
        orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
        select: { id: true, status: true },
      });
    }
    return {
      caseId: caseRecord.id,
      status: caseRecord.status,
      approvedEpMemberId: memberId,
      umlLinkId: link?.id || null,
      umlLinkStatus: link?.status || seed?.uml_link_status || null,
      mfoBootstrapSeed: seed,
      mfoFlowId: seed?.mfo_flow_id || meta.rap_seed?.mfo_flow_id || null,
      idempotent: true,
    };
  }

  async executeApproveHandoff(params, db = basePrisma) {
    const {
      caseId,
      reviewerId,
      reviewNote = 'Đã phê duyệt hồ sơ gia nhập.',
      approvedAnchorMemberId = null,
      correlationId = null,
    } = params;

    // [AMEND-MFO-2026-02 V1.2] Khóa idempotency: caseId | op_case_id | correlation_id.
    const opCaseId = caseId || params.opCaseId || params.op_case_id || null;
    const lookupCorrelationId = correlationId || params.correlation_id || null;
    if (!opCaseId && !lookupCorrelationId) {
      throw createError(ONBOARDING_CODES.CASE_NOT_FOUND, 'Thiếu định danh hồ sơ (caseId / op_case_id / correlation_id).', {
        statusCode: 400,
      });
    }

    const preCase = await db.onboarding_cases.findFirst({
      where: opCaseId
        ? { id: String(opCaseId), deleted_at: null }
        : { correlation_id: String(lookupCorrelationId), deleted_at: null },
      select: {
        id: true,
        user_id: true,
        tenant_id: true,
        primary_member_id: true,
        status: true,
        metadata: true,
      },
    });

    if (!preCase) {
      throw createError(
        ONBOARDING_CODES.CASE_NOT_FOUND,
        'Không tìm thấy hồ sơ onboarding cần phê duyệt.',
        { statusCode: 404 }
      );
    }

    const spafFromMeta = preCase.metadata?.spaf || null;
    if (['APPROVED', 'MERGED'].includes(preCase.status)) {
      return this.findExistingHandoffResult(db, preCase);
    }

    const targetClaimMemberId =
      approvedAnchorMemberId ||
      spafFromMeta?.target_anchor_member_id ||
      preCase.primary_member_id ||
      null;

    return onboardingLockService.executeWithStrictLock(
      {
        caseId: preCase.id,
        targetMemberId: targetClaimMemberId,
        lockUserId: preCase.user_id,
      },
      async (tx, lockCtx) => {
        const caseRecord = await tx.onboarding_cases.findFirst({
          where: { id: preCase.id, deleted_at: null },
        });

        if (!caseRecord) {
          throw createError(ONBOARDING_CODES.CASE_NOT_FOUND, 'Hồ sơ không tồn tại.', {
            statusCode: 404,
          });
        }

        if (['APPROVED', 'MERGED'].includes(caseRecord.status)) {
          // [AMEND-MFO-2026-02 V1.2] Idempotent replay: trả kết quả hiện có thay vì tạo trùng.
          return this.findExistingHandoffResult(tx, caseRecord);
        }

        const prevMeta =
          caseRecord.metadata && typeof caseRecord.metadata === 'object'
            ? caseRecord.metadata
            : {};
        const spaf = prevMeta.spaf;
        // [AMEND-MFO-2026-02 V1.2] Fail-Closed điểm neo TRƯỚC kiểm tra SPAF để luôn trả đúng mã
        // INVALID_NOP_ANCHOR_LEVEL (không fallback âm thầm).
        try {
          resolveMfoFlowFromNop(prevMeta.rap_seed || null, spaf);
        } catch (flowErr) {
          if (flowErr && flowErr.code === ONBOARDING_CODES.INVALID_NOP_ANCHOR_LEVEL) {
            throw createError(ONBOARDING_CODES.INVALID_NOP_ANCHOR_LEVEL, flowErr.message, {
              statusCode: 400,
              details: flowErr.details,
            });
          }
          throw flowErr;
        }
        const validation = validateSpafPayload(spaf, { strict: true });
        if (!validation.valid) {
          throw createError(
            ONBOARDING_CODES.PROFILE_INCOMPLETE,
            validation.errors[0] || 'Dữ liệu SPAF chưa đầy đủ để phê duyệt.',
            { statusCode: 400, details: { errors: validation.errors } }
          );
        }

        const tenantId = caseRecord.tenant_id || spaf.target_tenant_id;
        if (!tenantId) {
          throw createError(
            ONBOARDING_CODES.MERGE_PRECONDITION,
            'Hồ sơ chưa xác định dòng họ đích (tenant_id).',
            { statusCode: 400 }
          );
        }

        const routing = resolveHandoffRoutingPolicy(spaf);
        // [AMEND-MFO-2026-02 V1.2] Fail-Closed: seed (rap_seed trước đó nếu có) -> spaf.
        // Không fallback âm thầm; sai/thiếu điểm neo -> INVALID_NOP_ANCHOR_LEVEL.
        let mfoFlow;
        try {
          mfoFlow = resolveMfoFlowFromNop(prevMeta.rap_seed || null, spaf);
        } catch (flowErr) {
          if (flowErr && flowErr.code === ONBOARDING_CODES.INVALID_NOP_ANCHOR_LEVEL) {
            throw createError(ONBOARDING_CODES.INVALID_NOP_ANCHOR_LEVEL, flowErr.message, {
              statusCode: 400,
              details: flowErr.details,
            });
          }
          throw flowErr;
        }
        const { spf } = spaf;
        const now = new Date();
        const nowIso = now.toISOString();

        const originAddressId = await resolveOrCreateTenantAddress(tx, {
          tenantId,
          addrObj: spf.origin_address,
          actorId: reviewerId,
        });
        const currentAddressId = await resolveOrCreateTenantAddress(tx, {
          tenantId,
          addrObj: spf.residence_address,
          actorId: reviewerId,
        });

        let resolvedMemberId = null;
        if (spaf.context_code === 'CTX-02' && targetClaimMemberId) {
          const existingMember = await tx.members.findFirst({
            where: {
              id: String(targetClaimMemberId),
              tenant_id: String(tenantId),
              deleted_at: null,
            },
            select: { id: true },
          });
          if (!existingMember) {
            throw createError(
              ONBOARDING_CODES.MERGE_PRECONDITION,
              'Không tìm thấy hồ sơ thành viên trên cây để ghép tự nhận.',
              { statusCode: 404 }
            );
          }

          await tx.members.update({
            where: { id: existingMember.id },
            data: {
              status: 'CHINH_THUC',
              phone_number: spf.contact?.phone || undefined,
              email: spf.contact?.email || undefined,
              ...(originAddressId ? { origin_address_id: originAddressId } : {}),
              ...(currentAddressId ? { current_address_id: currentAddressId } : {}),
              changed_by: String(reviewerId),
            },
          });
          resolvedMemberId = existingMember.id;
        } else {
          const createdMember = await tx.members.create({
            data: {
              tenant_id: String(tenantId),
              branch_id: spaf.target_branch_id || caseRecord.primary_branch_id || null,
              full_name: spf.full_name,
              alias: spf.alias || null,
              gender: spf.gender || 'NAM',
              is_alive: spf.is_alive !== false,
              is_clan: typeof spf.is_clan === 'boolean' ? spf.is_clan : true,
              child_type: spf.child_type || 'CON_DE',
              generation: spaf.generation ?? null,
              birth_day: spf.birth_date?.day !== '' ? Number(spf.birth_date.day) : null,
              birth_month: spf.birth_date?.month !== '' ? Number(spf.birth_date.month) : null,
              birth_year: spf.birth_date?.year !== '' ? Number(spf.birth_date.year) : null,
              is_birth_lunar: Boolean(spf.birth_date?.is_lunar),
              birth_note: spf.birth_date?.note || null,
              death_day: spf.death_date?.day !== '' ? Number(spf.death_date.day) : null,
              death_month: spf.death_date?.month !== '' ? Number(spf.death_date.month) : null,
              death_year: spf.death_date?.year !== '' ? Number(spf.death_date.year) : null,
              is_death_lunar: spf.death_date?.is_lunar !== false,
              death_note: spf.death_date?.note || null,
              origin_address_id: originAddressId,
              current_address_id: currentAddressId,
              phone_number: spf.contact?.phone || null,
              email: spf.contact?.email || null,
              note: spf.note || null,
              role: routing.memberRole,
              status: routing.memberStatus,
              created_by: String(caseRecord.user_id),
              changed_by: String(reviewerId),
            },
            select: { id: true },
          });
          resolvedMemberId = createdMember.id;
        }

        const linkType = spaf.context_code === 'CTX-03' ? 'GUARDIAN' : 'PRIMARY_PATERNAL';
        const linkRes = await membershipLinkService.upsertLink(tx, {
          userId: caseRecord.user_id,
          tenantId,
          memberId: resolvedMemberId,
          linkType,
          roleInTenant: routing.roleInTenant,
          isDefault: lockCtx?.shouldBeDefault ?? false,
          claimReason: spf.note || null,
          approvedBy: reviewerId,
          sourceOnboardingCaseId: caseRecord.id,
        });

        await tx.user_member_links.update({
          where: { id: linkRes.id },
          data: {
            status: routing.umlStatus,
            approved_ep_member_id: resolvedMemberId,
            changed_by: String(reviewerId),
          },
        });

        await tx.users.updateMany({
          where: {
            id: String(caseRecord.user_id),
            status: 'CHO_DUYET',
            deleted_at: null,
          },
          data: {
            status: 'DA_DUYET',
            tenant_id: String(tenantId),
            member_id: resolvedMemberId,
            role: routing.roleInTenant === 'CLAN_ADMIN' ? 'CLAN_ADMIN' : 'USER',
            changed_by: String(reviewerId),
          },
        });

        const bootstrapSeed = buildMfoBootstrapSeed({
          caseRecord,
          spaf,
          routing,
          memberId: resolvedMemberId,
          nowIso,
          flow: mfoFlow,
        });

        const compatRapSeed = {
          // [AMEND-MFO-2026-02 V1.2] Lưu bền vững mfo_flow_id + anchor_level vào seed payload lúc handoff.
          mfo_flow_id: mfoFlow.mfo_flow_id,
          anchor_level: mfoFlow.anchor_level,
          lot_mode: mfoFlow.lotMode,
          anchor_relation_type: mfoFlow.anchorRelationType,
          require_anchor_at_gate2: mfoFlow.requireAnchorAtGate2,
          intent: spaf.context_code === 'CTX-05' ? 'CLAN_SETUP' : 'MEMBER_JOIN',
          anchor_discovery_status: routing.mfoMode === 'UN_EP' ? 'UNKNOWN_EP' : 'KNOWN_EP',
          needs_unanchored_grant: routing.mfoMode === 'UN_EP',
          sp_core: {
            full_name: spf.full_name,
            gender: spf.gender,
            birth_year: spf.birth_date?.year !== '' ? Number(spf.birth_date.year) : null,
            is_alive: spf.is_alive !== false,
          },
          sp_extended: {
            alias: spf.alias || null,
          },
          mfo_bootstrap_seed: bootstrapSeed,
        };

        const nextMetadata = mergeOnboardingMetadata(prevMeta, {
          spaf,
          rap_seed: compatRapSeed,
        });

        const approvedCase = await onboardingStateMachineService.transition(tx, {
          caseRecord,
          toState: 'APPROVED',
          actorId: reviewerId,
          extraData: {
            primary_member_id: resolvedMemberId,
            reviewed_by: String(reviewerId),
            review_note: String(reviewNote),
            metadata: nextMetadata,
          },
        });

        await onboardingLockService.writeProcessLogAfterLock(tx, {
          correlationId: correlationId || caseRecord.correlation_id,
          processType: 'ONBOARDING_APPROVE',
          actorId: reviewerId,
          actorType: 'USER',
          tenantId,
          processStatus: 'SUCCESS',
          context: {
            target_id: caseRecord.id,
            target_name: spf.full_name,
          },
          payload: {
            case_id: caseRecord.id,
            context_code: spaf.context_code,
            anchor_type: spaf.anchor_type,
            mfo_flow_id: mfoFlow.mfo_flow_id,
            mfo_mode: routing.mfoMode,
            approved_ep_member_id: resolvedMemberId,
            uml_status: routing.umlStatus,
          },
        });

        return {
          caseId: approvedCase.id,
          status: approvedCase.status,
          approvedEpMemberId: resolvedMemberId,
          umlLinkId: linkRes.id,
          umlLinkStatus: routing.umlStatus,
          mfoBootstrapSeed: bootstrapSeed,
          mfoFlowId: mfoFlow.mfo_flow_id,
          idempotent: false,
        };
      },
      db
    );
  }
}

module.exports = {
  NopHandoffService,
  nopHandoffService: new NopHandoffService(),
  resolveHandoffRoutingPolicy,
  resolveOrCreateTenantAddress,
  buildMfoBootstrapSeed,
};
