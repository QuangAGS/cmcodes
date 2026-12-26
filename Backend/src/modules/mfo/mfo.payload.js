/**
 * PATH       : src/modules/mfo/mfo.payload.js
 * DATETIME   : 2026-10-24T15:49:00+07:00
 * 2026-10-17T15:04:00+07:00
 * VERSION    : 1.4.0-WP-U5L-02-UNIFIED-LOT-MODE
 * DESCRIPTION: Lát 2. Sanitize Payload & Cắt lọc tinh gọn graph_snapshot / canvas_delta.
 *              Đã vá bảo tồn isAnonymous, originSource, fallback stroke, và viewport null.
 *
 * CHANGE LOG:
 * - 2026-10-24T15:49:00+07:00 | Giữ siblingSeq trên ảnh chụp cây. Lý do: ảnh bỏ số nên cửa 2 không nhận thứ tự.
 * - 2026-10-04T20:04:00+07:00 | 1.3.1 | Giữ cờ khuyết danh và viewport.
 * - 2026-10-17T14:18:00+07:00 | 1.3.2 | Giữ sibling_seq của con nháp và assigned_children.
 * - 2026-10-17T15:04:00+07:00 | 1.3.3 | Giữ mã hai người của cặp trên con nháp.
 * - 2026-12-26T23:45:00+07:00 | [AMEND-MFO-2026-02-NOP-HANDOFF-GATE-Frozen V1.2] Thêm resolveMfoFlowFromNop: đọc seed?.anchor_level ?? seed?.anchor_spec?.anchor_level ?? seed?.anchor_type ?? spaf?.anchor_level ?? spaf?.anchor_spec?.anchor_level ?? spaf?.anchor_type, map alias -> ANC-x, Fail-Closed INVALID_NOP_ANCHOR_LEVEL (SSOT), trả { mfo_flow_id, lotMode, anchorRelationType, requireAnchorAtGate2 }; thêm readPersistedMfoFlowId chỉ đọc mfo_flow_id đã lưu (Tuân thủ QX Q1-Q4).
 * - 2026-12-26T17:10:40+00:00 | [AMEND-MFO-2026-02-NOP-HANDOFF-GATE-Frozen V1.2 - Review] Đồng bộ NOP_ANCHOR_FLOW_TABLE theo Mục 5: ANC-1 -> mfo_flow_id SELF_CLAIM, ANC-4 -> ANCESTOR_BRIDGE, ANC-2/ANC-3/ANC-4 -> lotMode ANCHORED; ANC-0 và ANC-ROOT giữ nguyên; giữ nguyên 6 alias đầu vào (Tuân thủ QX Q1-Q4).
 */

const ONBOARDING_CODES = require('../../shared/errors/codes/onboarding.codes');

const OPS = new Set(['ASSIGN', 'CREATE', 'EMPTY']);
const MODES = new Set(['DEPTH', 'WIDTH']);
const UNASSIGNED_LINK = 'owner:unassigned';

function fail(message, statusCode, code, extra) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  err.isOperational = true;
  if (extra) Object.assign(err, extra);
  throw err;
}

function asSibling(raw, index) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const op = String(s.op || (s.member_id ? 'ASSIGN' : s.hint ? 'CREATE' : 'EMPTY')).toUpperCase();
  if (!OPS.has(op)) return null;
  return {
    index: Number.isInteger(s.index) ? s.index : index,
    op,
    member_id: s.member_id || null,
    hint: s.hint || null,
    spouse_id: s.spouse_id || null,
    spouse_hint: s.spouse_hint || null,
  };
}

function asLine(raw, index) {
  const line = raw && typeof raw === 'object' ? raw : {};
  const n = Number(line.line != null ? line.line : index);
  const op = String(line.op || 'EMPTY').toUpperCase();
  if (!OPS.has(op)) {
    fail('Ô ' + n + ': op phải là ASSIGN | CREATE | EMPTY.', 400, 'MFO_LINE_OP');
  }
  const memberId = line.member_id || null;
  if (op === 'ASSIGN' && !memberId) {
    fail('Ô ' + n + ': ASSIGN bắt buộc member_id.', 400, 'MFO_LINE_ASSIGN');
  }
  if (op === 'EMPTY' && memberId) {
    fail('Ô ' + n + ': EMPTY không kèm member_id.', 400, 'MFO_LINE_EMPTY');
  }
  const siblings = Array.isArray(line.siblings)
    ? line.siblings.map(asSibling).filter(Boolean)
    : [];
  return {
    line: n,
    op,
    member_id: memberId,
    hint: line.hint || null,
    spouse_id: line.spouse_id || null,
    spouse_hint: line.spouse_hint || null,
    siblings,
  };
}

function depthOf(value, label) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 4) {
    fail(label + ' phải là đời 0 đến 4.', 400, 'MFO_DEPTH_INVALID', { depth: value });
  }
  return n;
}

function linkOf(value) {
  const link = String(value || '');
  if (link === UNASSIGNED_LINK) return link;
  if (/^union:[^:\s]+:children$/.test(link)) return link;
  fail('link con nháp phải là owner:unassigned hoặc union:<id>:children.', 400, 'MFO_DRAFT_LINK');
}

function finite(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function sanitizeViewport(rawView) {
  if (!rawView || typeof rawView !== 'object') return null;
  const x = Number(rawView.x);
  const y = Number(rawView.y);
  const zoom = Number(rawView.zoom);

  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(zoom) || zoom <= 0) {
    return null;
  }
  return { x, y, zoom };
}

function sanitizeGraphSnapshot(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const nodes = Array.isArray(raw.nodes) ? raw.nodes : [];
  const edges = Array.isArray(raw.edges) ? raw.edges : [];

  return {
    full_set_revision: String(raw.full_set_revision || ''),
    viewport: sanitizeViewport(raw.viewport),
    nodes: nodes
      .map((node) => {
        const data = node && node.data && typeof node.data === 'object' ? node.data : {};
        const tabs = Array.isArray(data.tabs) ? data.tabs : [];
        return {
          id: String((node && node.id) || ''),
          type: String((node && node.type) || 'familyCouple'),
          position: {
            x: finite(node && node.position && node.position.x, 0),
            y: finite(node && node.position && node.position.y, 0),
          },
          data: {
            depth: Number(data.depth),
            clanName: data.clanName || null,
            partnerName: data.partnerName || null,
            activeUnionId: data.activeUnionId || null,
            unassignedCount: Number(data.unassignedCount || 0),
            isTarget: data.isTarget === true,
            isAnonymous: data.isAnonymous === true,
            originSource: data.originSource || null,
            siblingSeq: Number.isInteger(Number(data.siblingSeq)) && Number(data.siblingSeq) >= 1 ? Number(data.siblingSeq) : null,
            tabs: tabs.map((tab) => ({
              unionId: (tab && tab.unionId) || null,
              order: tab && tab.order != null ? Number(tab.order) : null,
              partnerName: (tab && tab.partnerName) || null,
              childCount: Number((tab && tab.childCount) || 0),
            })),
          },
        };
      })
      .filter((node) => node.id),
    edges: edges
      .map((edge) => ({
        id: String((edge && edge.id) || ''),
        source: String((edge && edge.source) || ''),
        target: String((edge && edge.target) || ''),
        sourceHandle: (edge && edge.sourceHandle) || null,
        type: (edge && edge.type) || 'smoothstep',
        style: {
          stroke: (edge && edge.style && edge.style.stroke) || '#6366f1',
          strokeWidth: finite(edge && edge.style && edge.style.strokeWidth, 2),
          strokeDasharray: (edge && edge.style && edge.style.strokeDasharray) || null,
        },
      }))
      .filter((edge) => edge.id && edge.source && edge.target),
  };
}

function sanitizeCanvasDelta(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const children = Array.isArray(src.draft_children) ? src.draft_children : [];
  const spouses = Array.isArray(src.draft_spouses) ? src.draft_spouses : [];
  const positions = src.node_positions_x && typeof src.node_positions_x === 'object' ? src.node_positions_x : {};

  return {
    draft_children: children
      .map((row) => ({
        id: String((row && row.id) || ''),
        parent_node_id: String((row && row.parent_node_id) || ''),
        depth: depthOf(row && row.depth, 'Đời con nháp'),
        label: String((row && row.label) || ''),
        link: linkOf(row && row.link),
        // <2026-10-17T15:04:00+07:00> Mục đích: Giữ mã hai người của cặp. Lý do: duyệt tìm hôn nhân bằng mã người, không bằng thứ tự lần.
        parent_member_id: row && row.parent_member_id ? String(row.parent_member_id) : null,
        spouse_member_id: row && row.spouse_member_id ? String(row.spouse_member_id) : null,
        // <2026-10-17T14:18:00+07:00> Mục đích: Giữ thứ tự con. Lý do: bản cũ bỏ sibling_seq nên sổ ghi null.
        sibling_seq: Number.isInteger(Number(row && row.sibling_seq)) && Number(row.sibling_seq) >= 1 ? Number(row.sibling_seq) : null,
      }))
      .filter((row) => row.id && row.parent_node_id),
    draft_spouses: spouses
      .map((row) => {
        const order = Number(row && row.owner_marriage_order);
        if (!Number.isInteger(order) || order < 1) {
          fail('owner_marriage_order phải là số nguyên từ 1.', 400, 'MFO_DRAFT_ORDER');
        }
        return {
          union_id: String(row.union_id || ''),
          owner_node_id: String(row.owner_node_id || ''),
          partner_name: String(row.partner_name || ''),
          owner_marriage_order: order,
        };
      })
      .filter((row) => row.union_id && row.owner_node_id),
    // <2026-10-17T14:18:00+07:00> Mục đích: Giữ con có sẵn gắn vào lần mới. Lý do: con này không nằm trong draft_children.
    assigned_children: (Array.isArray(src.assigned_children) ? src.assigned_children : [])
      .map((row) => ({
        member_id: String((row && row.member_id) || ''),
        union_id: String((row && row.union_id) || ''),
        sibling_seq: Number.isInteger(Number(row && row.sibling_seq)) && Number(row.sibling_seq) >= 1 ? Number(row.sibling_seq) : null,
      }))
      .filter((row) => row.member_id && row.union_id),
    node_positions_x: Object.fromEntries(
      Object.entries(positions)
        .filter(([id, x]) => id && Number.isFinite(Number(x)))
        .map(([id, x]) => [String(id), Number(x)])
    ),
  };
}

const LOT_MODES = new Set(['ANCHORED', 'UNANCHORED', 'CLAN_SETUP']);
const DECLARATION_MODES = new Set(['SELF', 'PROXY']);

function normalizeLine0DraftNode(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const fullName = String(raw.full_name || '').trim();
  const gender = String(raw.gender || '').toUpperCase();
  return {
    full_name: fullName || null,
    gender: ['NAM', 'NU', 'KHAC'].includes(gender) ? gender : null,
    is_alive: typeof raw.is_alive === 'boolean' ? raw.is_alive : null,
    birth_year: raw.birth_year != null && raw.birth_year !== '' ? Number(raw.birth_year) : null,
    death_year: raw.death_year != null && raw.death_year !== '' ? Number(raw.death_year) : null,
    note: raw.note ? String(raw.note).trim() : null,
    reused_existing_member_id: raw.reused_existing_member_id || null,
    is_reused_existing_member: Boolean(raw.reused_existing_member_id || raw.is_reused_existing_member),
  };
}

function normalizePlanBody(body) {
  const b = body || {};
  const lotMode = String(b.lot_mode || 'ANCHORED').toUpperCase();
  if (!LOT_MODES.has(lotMode)) {
    fail('lot_mode phải là ANCHORED | UNANCHORED | CLAN_SETUP.', 400, 'MFO_LOT_MODE_INVALID');
  }
  const declarationMode = String(b.declaration_mode || 'SELF').toUpperCase();
  if (!DECLARATION_MODES.has(declarationMode)) {
    fail('declaration_mode phải là SELF | PROXY.', 400, 'MFO_DECLARATION_MODE_INVALID');
  }
  // INV-03: PROXY bắt buộc đi kèm ANCHORED
  if (declarationMode === 'PROXY' && lotMode !== 'ANCHORED') {
    fail('Chế độ khai hộ (PROXY) bắt buộc phải gắn điểm neo trên Sổ Họ (ANCHORED).', 400, 'UNANCHORED_PROXY_FORBIDDEN');
  }

  const targetId = b.target_member_id || b.origin_member_id || null;
  if (lotMode === 'ANCHORED' && !targetId) {
    fail('Chưa chọn thành viên mốc M.', 400, 'MFO_TARGET_REQUIRED');
  }

  const selectedCanvasDepth = depthOf(
    b.selected_canvas_depth != null ? b.selected_canvas_depth : b.k,
    'Đời của M'
  );

  let lines = Array.isArray(b.lines) ? b.lines.map(asLine) : [];
  if (lines.length === 0) {
    lines = [0, 1, 2, 3, 4].map((line) => ({
      line,
      op: 'EMPTY',
      member_id: null,
      hint: null,
      spouse_id: null,
      spouse_hint: null,
      siblings: [],
    }));
  }
  if (lines.length !== 5) {
    fail('5L phải đủ đúng 5 ô (Dòng 0…4).', 400, 'MFO_LINES_COUNT');
  }
  lines = lines
    .slice()
    .sort((a, c) => a.line - c.line)
    .map((row, i) => ({ ...row, line: i }));

  const mode = String(b.mode || 'DEPTH').toUpperCase();
  if (!MODES.has(mode)) fail('mode phải là DEPTH | WIDTH.', 400, 'MFO_MODE');

  const reuse = Array.isArray(b.reuse_member_ids) ? b.reuse_member_ids.filter(Boolean) : [];
  if (targetId && !reuse.includes(targetId)) reuse.unshift(targetId);

  const line0DraftNode = normalizeLine0DraftNode(b.line0_draft_node || b.line0?.concretized_data || null);

  return {
    kind: 'PLAN',
    lot_mode: lotMode,
    declaration_mode: declarationMode,
    lot_title: b.lot_title ? String(b.lot_title).trim() : null,
    source_citation: b.source_citation ? String(b.source_citation).trim() : null,
    line0_draft_node: line0DraftNode,
    target_member_id: targetId,
    selected_canvas_depth: selectedCanvasDepth,
    requester_user_id: b.requester_user_id || null,
    origin_member_id: targetId,
    k: selectedCanvasDepth,
    k_on_tree: true,
    proposed_generation:
      b.proposed_generation == null || b.proposed_generation === '' ? null : Number(b.proposed_generation),
    proposed_branch_id: b.proposed_branch_id || null,
    granted_generation: null,
    granted_branch_id: null,
    mode,
    anchor_member_id: b.anchor_member_id || null,
    reuse_member_ids: reuse,
    lines,
    canvas_delta: sanitizeCanvasDelta(b.canvas_delta),
    graph_snapshot: sanitizeGraphSnapshot(b.graph_snapshot),
    note: b.note || null,
  };
}

// ============================================================================
// [AMEND-MFO-2026-02-NOP-HANDOFF-GATE-Frozen V1.2] resolveMfoFlowFromNop
// - Mục đích: Xác định luồng MFO (mfo_flow_id) từ điểm neo NOP đã khai báo, tại thời điểm handoff.
// - Lý do: Gate 2 phải đọc lại mfo_flow_id đã lưu bền vững, không được suy diễn lại.
// - Cách giải quyết: Đọc anchor theo đúng thứ tự ưu tiên của Frozen spec, map alias -> ANC-x,
//   Fail-Closed với INVALID_NOP_ANCHOR_LEVEL nếu không thuộc tập hợp lệ (không fallback âm thầm).
// ============================================================================
const NOP_ANCHOR_ALIASES = Object.freeze({
  UNANCHORED_5L: 'ANC-0',
  SELF_ANCHOR: 'ANC-1',
  SPOUSE_ANCHOR: 'ANC-2',
  PARENT_ANCHOR: 'ANC-3',
  ANCESTOR_ANCHOR: 'ANC-4',
  CLAN_SETUP: 'ANC-ROOT',
});

const NOP_ANCHOR_FLOW_TABLE = Object.freeze({
  'ANC-0': Object.freeze({ mfo_flow_id: 'UNANCHORED_5L', lotMode: 'UNANCHORED', anchorRelationType: null, requireAnchorAtGate2: false }),
  'ANC-1': Object.freeze({ mfo_flow_id: 'SELF_CLAIM', lotMode: 'ANCHORED', anchorRelationType: 'SAME_PERSON_AS_ANCHOR', requireAnchorAtGate2: true }),
  'ANC-2': Object.freeze({ mfo_flow_id: 'SPOUSE_ANCHOR', lotMode: 'ANCHORED', anchorRelationType: 'AS_SPOUSE_OF_ANCHOR', requireAnchorAtGate2: true }),
  'ANC-3': Object.freeze({ mfo_flow_id: 'PARENT_ANCHOR', lotMode: 'ANCHORED', anchorRelationType: 'AS_CHILD_OF_ANCHOR', requireAnchorAtGate2: true }),
  'ANC-4': Object.freeze({ mfo_flow_id: 'ANCESTOR_BRIDGE', lotMode: 'ANCHORED', anchorRelationType: 'AS_CHILD_OF_ANCHOR', requireAnchorAtGate2: true }),
  'ANC-ROOT': Object.freeze({ mfo_flow_id: 'CLAN_SETUP', lotMode: 'CLAN_SETUP', anchorRelationType: null, requireAnchorAtGate2: false }),
});

const MFO_FLOW_IDS = Object.freeze(Object.values(NOP_ANCHOR_FLOW_TABLE).map((f) => f.mfo_flow_id));

function invalidNopAnchorLevel(raw) {
  const err = new Error(
    'Điểm neo NOP không hợp lệ hoặc bị thiếu (INVALID_NOP_ANCHOR_LEVEL): ' +
      (raw === undefined || raw === null ? '<missing>' : String(raw))
  );
  err.statusCode = 400;
  err.code = ONBOARDING_CODES.INVALID_NOP_ANCHOR_LEVEL;
  err.isOperational = true;
  err.details = { anchor_level: raw ?? null };
  throw err;
}

/**
 * @param {object|null} seed  Gói seed (MFO_BOOTSTRAP_SEED / rap_seed / payload) — ưu tiên cao nhất.
 * @param {object|null} spaf  SPAF hiện hành (metadata.spaf, dùng anchor_type).
 * @returns {{ mfo_flow_id: string, lotMode: string, anchorRelationType: string|null, requireAnchorAtGate2: boolean, anchor_level: string }}
 */
function resolveMfoFlowFromNop(seed, spaf) {
  // Hỗ trợ gọi dạng resolveMfoFlowFromNop({ seed, spaf })
  if (spaf === undefined && seed && typeof seed === 'object' && ('seed' in seed || 'spaf' in seed) &&
      !(seed.anchor_level || seed.anchor_type || seed.anchor_spec)) {
    spaf = seed.spaf;
    seed = seed.seed;
  }
  const raw =
    seed?.anchor_level ??
    seed?.anchor_spec?.anchor_level ??
    seed?.anchor_type ??
    spaf?.anchor_level ??
    spaf?.anchor_spec?.anchor_level ??
    spaf?.anchor_type;

  if (raw === undefined || raw === null || typeof raw !== 'string' || raw.trim() === '') {
    invalidNopAnchorLevel(raw);
  }
  const key = raw.trim().toUpperCase();
  const level = Object.prototype.hasOwnProperty.call(NOP_ANCHOR_ALIASES, key) ? NOP_ANCHOR_ALIASES[key] : key;
  if (!Object.prototype.hasOwnProperty.call(NOP_ANCHOR_FLOW_TABLE, level)) {
    invalidNopAnchorLevel(raw);
  }
  return { ...NOP_ANCHOR_FLOW_TABLE[level], anchor_level: level };
}

/**
 * Đọc mfo_flow_id ĐÃ LƯU (không suy diễn). Trả null nếu chưa lưu.
 */
function readPersistedMfoFlowId(payload) {
  const p = payload && typeof payload === 'object' ? payload : {};
  const v = p.mfo_flow_id ?? p.nop_handoff?.mfo_flow_id ?? null;
  return typeof v === 'string' && v.trim() ? v.trim().toUpperCase() : null;
}

module.exports = {
  normalizePlanBody,
  sanitizeCanvasDelta,
  sanitizeGraphSnapshot,
  fail,
  OPS,
  resolveMfoFlowFromNop,
  readPersistedMfoFlowId,
  NOP_ANCHOR_ALIASES,
  NOP_ANCHOR_FLOW_TABLE,
  MFO_FLOW_IDS,
};
