/**
 * PATH       : src/modules/mfo/mfo.draft.js
 * DATETIME   : 2026-12-01T23:05:00+07:00
 * VERSION    : 2.6.0-UNIFIED-E2E-V2.1
 * DESCRIPTION:
 * - Tuân thủ Q1 (Bảo tồn nghiệp vụ cũ) & Q2 (Code Format & Chú thích đầy đủ).
 * - Bổ sung Guardrail khóa cứng API saveDraft: Chặn không cho sửa bản nháp nếu ticket_id
 *   đang ở trạng thái khác DRAFT (như PENDING, UNDER_REVIEW).
 * CHANGE LOG:
 * - 2026-10-08: Thêm chặn lưu khi khác DRAFT.
 * - 2026-10-22T08:06:00+07:00 | 2.4.0 | Thêm: lưu tờ cần sửa vào chính nó. Bỏ: tạo tờ DRAFT mới.
 * - 2026-10-22T11:52:00+07:00 | 2.4.1 | Bỏ: ép plan_ok false. Giữ: cờ của tờ đang mở. Lý do: ép false làm cửa 2 thành cửa 1.
 * - 2026-10-27T08:57:00+07:00 | 2.4.2 | Thêm: đọc song song và chỉ trả mã tờ. Bỏ: trả cả bản lớn. Giữ: lưu và sổ cái. Lý do: lưu nháp hơn bốn giây.
 * - 2026-12-26T23:45:00+07:00 | [AMEND-MFO-2026-02-NOP-HANDOFF-GATE-Frozen V1.2] Chuyển mfo_flow_id đã lưu bền vững lúc NOP handoff sang payload lô MFO khi tạo bản nháp đầu tiên, và bảo toàn mfo_flow_id qua các lần lưu nháp lại, để Gate 2 đọc lại không suy diễn (Tuân thủ QX Q1-Q4).
 * - 2026-12-26T17:10:40+00:00 | [AMEND-MFO-2026-02-NOP-HANDOFF-GATE-Frozen V1.2 - Review] Bỏ phần tử thứ 4 thừa trong Promise.all của saveDraft (payload đã được đọc ở currentProposal) (Tuân thủ QX Q1-Q4).
 */

const { prisma, withTransaction } = require('../../lib/prisma.js');
const { fail } = require('./mfo.payload.js');
const { assertCanCreateUnanchoredLot } = require('./mfo.grant.js');
const { mfoWriteBpl } = require('./mfo.ledger.js');
const { consumeRapSeedOnce, readPersistedNopFlowFromCase } = require('./mfo.seed.js');

function actorIdOf(user) {
  return user && (user.id || user.userId);
}
function tenantIdOf(user) {
  // eslint-disable-next-line no-restricted-syntax -- LEGACY-V1: cô lập dữ liệu cũ, sẽ gỡ khi hoàn tất Phase 2
  return user && (user.activeTenantId || user.tenantId || user.tenant_id || null);
}

/**
 * Xử lý lưu nháp Tờ trình MFO 5L (Optimistic Lock + Single Pipeline Guardrail)
 */
async function saveDraft({ user, body, correlationId }) {
  const actor = actorIdOf(user);
  if (!actor) fail('Thiếu người thực hiện.', 401, 'UNAUTHENTICATED');
  const tenantId = tenantIdOf(user);
  if (!tenantId) fail('Thiếu tenant.', 400, 'TENANT_REQUIRED');

  const lotMode = String(body.lot_mode || 'ANCHORED').toUpperCase();
  const targetMemberId = body.target_member_id || body.origin_member_id || null;
  const roleUpper = String(user?.roleInTenant || user?.role || '').toUpperCase();

  if (lotMode === 'CLAN_SETUP' && !['CLAN_ADMIN', 'SYSTEM_ADMIN'].includes(roleUpper)) {
    fail('Chỉ CLAN_ADMIN hoặc SYSTEM_ADMIN mới được lập lô CLAN_SETUP.', 403, 'FORBIDDEN');
  }
  if (lotMode === 'ANCHORED' && !targetMemberId) {
    fail('Lưu nháp bắt buộc chọn Thành viên mốc M (target_member_id).', 400, 'MFO_TARGET_REQUIRED');
  }
  if (lotMode === 'UNANCHORED') {
    await assertCanCreateUnanchoredLot({
      tenantId,
      userId: actor,
      ignoreTicketId: body.ticket_id || body.ticketId || null,
    });
  }

  const started = Date.now();
  const times = {};
  const selectedCanvasDepth = Number(body.selected_canvas_depth ?? body.k ?? 0);
  const now = new Date();
  const keepId = body.ticket_id || body.ticketId || null;

  // <2026-10-27T08:57:00+07:00> Mục đích: Đọc song song. Lý do: bốn câu nối tiếp làm lưu nháp hơn bốn giây.
  const readStarted = Date.now();
  const [targetMember, existingDraft, currentProposal] = await Promise.all([
    targetMemberId
      ? prisma.members.findUnique({
          where: { id: targetMemberId },
          select: { id: true, tenant_id: true, deleted_at: true },
        })
      : Promise.resolve(null),
    prisma.proposals.findFirst({
      where: {
        tenant_id: tenantId,
        requester_user_id: actor,
        ticket_type: 'MFO_REVIEW',
        deleted_at: null,
        status: 'DRAFT',
      },
      orderBy: { updated_at: 'desc' },
      // [AMEND-MFO-2026-02 V1.2] Đọc kèm payload để bảo toàn mfo_flow_id khi lưu lại bản nháp đang mở.
      select: { id: true, status: true, updated_at: true, correlation_id: true, expires_at: true, payload: true },
    }),
    keepId
      ? prisma.proposals.findUnique({
          where: { id: keepId },
          select: { id: true, status: true, updated_at: true, correlation_id: true, expires_at: true, payload: true },
        })
      : null,
  ]);
  times.read_ms = Date.now() - readStarted;

  if (targetMemberId) {
    if (!targetMember || targetMember.deleted_at) {
      fail('Thành viên mốc M không tồn tại trên sổ.', 404, 'MFO_TARGET_NOT_FOUND');
    }
    if (String(targetMember.tenant_id) !== String(tenantId)) {
      fail('Thành viên mốc M không thuộc dòng họ này.', 403, 'TENANT_MISMATCH');
    }
  }
  if (currentProposal && !['DRAFT', 'NEEDS_REVISION'].includes(currentProposal.status)) {
    fail(
      `Tờ trình đang ở trạng thái [${currentProposal.status}], không thể lưu sửa nháp!`,
      409,
      'MFO_PROPOSAL_LOCKED'
    );
  }

  const payloadToSave = {
    kind: 'PLAN',
    lot_mode: lotMode,
    lot_title: body.lot_title || null,
    source_citation: body.source_citation || null,
    line0_draft_node: body.line0_draft_node || null,
    target_member_id: targetMemberId,
    origin_member_id: targetMemberId,
    selected_canvas_depth: selectedCanvasDepth,
    k: selectedCanvasDepth,
    lines: Array.isArray(body.lines) ? body.lines : [],
    canvas_delta: body.canvas_delta || {
      draft_children: [],
      draft_spouses: [],
      node_positions_x: {},
    },
    graph_snapshot: body.graph_snapshot || null,
    init_scs: body.init_scs || body.diff_summary || [],
    diff_summary: body.diff_summary || body.init_scs || [],
    // <2026-10-22T11:52:00+07:00> Mục đích: Không hạ cờ cửa 2. Lý do: bản trước ép plan_ok false cho mọi lần lưu.
    plan_ok: false,
    result_submitted: false,
    result_ok: false,
  };
  // <2026-10-22T11:52:00+07:00> Mục đích: Giữ cờ của tờ đang mở. Lý do: ép false làm cửa 2 thành cửa 1.
  const kept = (currentProposal && currentProposal.payload) || {};
  // [AMEND-MFO-2026-02 V1.2] Bảo toàn mfo_flow_id đã lưu bền vững qua các lần lưu nháp lại.
  const keptPayload =
    (currentProposal && currentProposal.payload) || (existingDraft && existingDraft.payload) || {};
  if (keptPayload.mfo_flow_id) payloadToSave.mfo_flow_id = keptPayload.mfo_flow_id;
  if (keptPayload.source_onboarding_case_id) {
    payloadToSave.source_onboarding_case_id = keptPayload.source_onboarding_case_id;
  }
  if (keepId) {
    payloadToSave.plan_ok = kept.plan_ok === true;
    payloadToSave.result_submitted = kept.result_submitted === true;
    payloadToSave.result_ok = kept.result_ok === true;
  }

  const corr = correlationId || existingDraft?.correlation_id || require('crypto').randomUUID();

  const saved = await withTransaction(
    { tenantId, actorId: actor, correlationId: corr },
    async (tx) => {
      let ticket;

      const ticketId = body.ticket_id || body.ticketId;
      const openTicket = currentProposal || existingDraft;
      if (openTicket) {
        // KIỂM TRA OPTIMISTIC LOCK (Khóa lạc quan)
        if (body.updated_at) {
          const clientTime = new Date(body.updated_at).getTime();
          const serverTime = new Date(openTicket.updated_at).getTime();
          if (Math.abs(clientTime - serverTime) > 2000) {
            fail('Bản nháp đã được cập nhật từ thiết bị khác. Vui lòng nạp lại trang!', 409, 'OPTIMISTIC_LOCK_CONFLICT');
          }
        }

        ticket = await tx.proposals.update({
          where: { id: openTicket.id },
          data: {
            target_id: targetMemberId,
            payload: payloadToSave,
            updated_at: now,
            changed_by: actor,
          },
          select: { id: true, updated_at: true, expires_at: true, correlation_id: true, requester_user_id: true, tenant_id: true, target_id: true },
        });
      } else {
        ticket = await tx.proposals.create({
          data: {
            tenant_id: tenantId,
            ticket_type: 'MFO_REVIEW',
            status: 'DRAFT',
            requester_user_id: actor,
            target_table: 'members',
            target_id: targetMemberId,
            payload: payloadToSave,
            payload_schema_version: 2,
            correlation_id: corr,
            changed_by: actor,
          },
          select: { id: true, updated_at: true, expires_at: true, correlation_id: true, requester_user_id: true, tenant_id: true, target_id: true },
        });

        // [UNIFIED-E2E-V2.1 Lát 2] One-Time Atomic Seed Consumption khi tạo lô đầu tiên từ RAP seed
        let sourceCaseId = body.source_onboarding_case_id || body.sourceOnboardingCaseId || null;
        // [AMEND-MFO-2026-02 V1.2] Nếu client không gửi source_onboarding_case_id, tra hồ sơ NOP đã duyệt
        // của chính user trong tenant để lấy mfo_flow_id đã lưu lúc handoff (không tiêu thụ seed khi đó).
        let sourceCaseFromLookup = false;
        if (!sourceCaseId && typeof tx.onboarding_cases?.findFirst === 'function') {
          const approvedCase = await tx.onboarding_cases.findFirst({
            where: {
              user_id: actor,
              tenant_id: tenantId,
              status: { in: ['APPROVED', 'MERGED'] },
              deleted_at: null,
            },
            orderBy: { updated_at: 'desc' },
            select: { id: true },
          });
          if (approvedCase) {
            sourceCaseId = approvedCase.id;
            sourceCaseFromLookup = true;
          }
        }
        if (sourceCaseId && sourceCaseFromLookup) {
          const persistedFlow = await readPersistedNopFlowFromCase(tx, sourceCaseId);
          if (persistedFlow) {
            await tx.proposals.update({
              where: { id: ticket.id },
              data: {
                payload: {
                  ...payloadToSave,
                  source_onboarding_case_id: sourceCaseId,
                  mfo_flow_id: persistedFlow.mfo_flow_id,
                  nop_anchor_level: persistedFlow.anchor_level || null,
                },
              },
            });
          }
        } else if (sourceCaseId) {
          const seedResult = await consumeRapSeedOnce(tx, {
            caseId: sourceCaseId,
            proposalId: ticket.id,
            consumedAt: now.toISOString(),
          });
          // [AMEND-MFO-2026-02 V1.2] Chuyển mfo_flow_id đã lưu lúc handoff sang payload lô MFO,
          // để Gate 2 đọc lại (không suy diễn). Đọc cả khi seed đã tiêu thụ trước đó.
          const persistedFlow = await readPersistedNopFlowFromCase(tx, sourceCaseId);
          if (seedResult.consumed || persistedFlow) {
            await tx.proposals.update({
              where: { id: ticket.id },
              data: {
                payload: {
                  ...payloadToSave,
                  ...(seedResult.consumed ? { source_onboarding_case_id: sourceCaseId } : {}),
                  ...(persistedFlow
                    ? {
                        source_onboarding_case_id: sourceCaseId,
                        mfo_flow_id: persistedFlow.mfo_flow_id,
                        nop_anchor_level: persistedFlow.anchor_level || null,
                      }
                    : {}),
                },
              },
            });
          }
        }
      }

      // Ghi Sổ cái quy trình BPL
      await mfoWriteBpl(tx, {
        processType: 'MFO_PLAN_SUBMIT',
        user,
        ticket,
        payload: {
          action: 'MFO_DRAFT_SAVED',
          ticket_id: ticket.id,
          target_member_id: targetMemberId,
          saved_at: now.toISOString(),
        },
      });

      return {
        ticket,
        updated_at: ticket.updated_at.toISOString(),
      };
    }
  );
  times.write_ms = Date.now() - started - times.read_ms;
  times.service_total_ms = Date.now() - started;
  console.info('[MFO_DRAFT_TIMING]', times);
  return saved;
}

module.exports = {
  saveDraft,
};
