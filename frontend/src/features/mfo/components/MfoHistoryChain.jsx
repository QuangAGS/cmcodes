/**
 * PATH       : frontend/src/features/mfo/components/MfoHistoryChain.jsx
 * DATETIME   : 2026-10-17T18:05:00+07:00
 * VERSION    : 1.4.1-LIST-REFRESH
 * DESCRIPTION:
 * - Vá lỗi tự động gán chữ "Duyệt" khi Lần trình Cửa 2 đang ở trạng thái chờ duyệt.
 * - Loại bỏ fallback || 'Duyệt', hiển thị chính xác "Chưa có ý kiến." đối với lần trình chưa có bút phê.
 * - DRAFT không còn bị gọi là tờ khai.
 *
 * CHANGE LOG:
 * - 2026-12-29 (Phase 3 patch, CODE-GAP-18): Nâng cỡ chữ <14px (text-sm/text-sm) lên text-sm và đảm bảo vùng chạm nút >=44px theo chuẩn Elder Support & Mobile-First (QX Q1-Q4).
 * - 2026-12-29 | 1.5.0-PHASE2-CODE-GAP-09 | Hiển thị phản hồi giải trình theo từng mục (requester_item_replies) song song với bút phê review_scs trong chuỗi lịch sử MFO (QX Q1-Q4).
 * - 2026-10-17T18:05:00+07:00 | 1.4.1 | Nút Làm mới cạnh danh sách bước.
 * - 2026-10-14T15:35:00+07:00 | 3.2.0 | Không gán chữ Duyệt khi tờ khai chưa có bút phê.
 * - 2026-10-16T07:08:00+07:00 | 3.2.1 | stageName và historySteps chỉ mở tờ khai khi nhánh đã duyệt.
 * RULE COMPLIANCE:
 * - Q1 (Bảo tồn): Giữ nguyên mọi hàm xuất (sourceOf, frameLines, resultLines, stageName, historySteps, stepSummary, currentSummary) và props/state handler.
 * - Q2 (Code Format): Đầy đủ metadata docstring và chú thích thời gian <2026-10-14T15:35:00+07:00> từng khối logic.
 */

import { diffDraftAgainstInit } from '../lib/mfoDiffEngine.js';
import { useEffect, useState } from 'react';
import { historyEntries, historySummary, previewSnapshot } from '../lib/mfoHistory.js';
import MfoHistoryPreview from './MfoHistoryPreview.jsx';
import AudioHelpButton from '../../elder-doctrine/components/AudioHelpButton.jsx';

/**
 * <2026-10-12T08:25:00+07:00>
 * Purpose: Gộp nguồn. Admin truyền chi tiết phẳng, /op truyền plan.payload.
 */
function sourceOf(plan) {
  const nested = plan?.payload && typeof plan.payload === 'object' ? plan.payload : {};
  return {
    ...nested,
    canvas_delta: nested.canvas_delta || plan?.canvas_delta || {},
    graph_snapshot: nested.graph_snapshot || plan?.graph_snapshot || null,
    init_scs: nested.init_scs || plan?.init_scs || null,
    diff_summary: nested.diff_summary || plan?.diff_summary || null,
    smp_staging_data: nested.smp_staging_data || plan?.smp_staging_data || {},
    plan_ok: nested.plan_ok ?? plan?.plan_ok,
    result_submitted: nested.result_submitted ?? plan?.result_submitted,
    result_ok: nested.result_ok ?? plan?.result_ok,
    approver_note: nested.approver_note || plan?.approver_note || null,
    reject_reason: nested.reject_reason || plan?.reject_reason || null,
    lines: nested.lines || plan?.lines || [],
  };
}

/**
 * <2026-10-12T08:25:00+07:00>
 * Purpose: Tóm tắt khung theo đời, cùng engine với cửa 1.
 */
function frameLines(plan) {
  const payload = sourceOf(plan);
  const hasLive = payload.canvas_delta || payload.graph_snapshot;
  if (hasLive || !payload.init_scs) {
    return diffDraftAgainstInit(payload).map((block, idx) => `Đời ${idx}: ${block.text || 'Không thêm gì.'}`);
  }
  return (payload.init_scs || []).map((item, idx) => `Đời ${idx}: ${item.text || item.summary_text || 'Không thêm gì.'}`);
}

/**
 * <2026-10-12T08:25:00+07:00>
 * Purpose: Tóm tắt tờ khai theo đời từ staging.
 */
function resultLines(plan) {
  const payload = sourceOf(plan);
  const delta = payload.canvas_delta || {};
  const staging = payload.smp_staging_data || {};
  const nodes = Array.isArray(payload.graph_snapshot?.nodes) ? payload.graph_snapshot.nodes : [];
  const nameOf = (nodeId) => nodes.find((n) => n.id === nodeId)?.data?.clanName || '';
  const byDepth = [0, 1, 2, 3, 4].map(() => []);
  (delta.draft_spouses || []).forEach((row) => {
    const depth = Number(nodes.find((n) => n.id === row.owner_node_id)?.data?.depth ?? 0);
    const smp = staging[row.union_id];
    const owner = nameOf(row.owner_node_id) || 'Người trên khung';
    byDepth[depth]?.push(`${owner}: hồ sơ hôn phối ${smp?.full_name ? `đã ghi (${smp.full_name})` : 'chưa ghi'}`);
  });
  (delta.draft_children || []).forEach((row) => {
    const depth = Number(row.depth || 0);
    const smp = staging[row.id];
    const parent = nameOf(row.parent_node_id) || 'người đời trên';
    byDepth[depth]?.push(`Con của ${parent}: ${smp?.full_name ? `đã ghi (${smp.full_name})` : 'chưa ghi hồ sơ'}`);
  });
  return byDepth.map((items, idx) => `Đời ${idx}: ${items.length ? items.join('. ') + '.' : 'Không thêm gì.'}`);
}

/** <2026-10-13T15:24:00+07:00> Mục đích: Giữ xử lý stageName; phần thay đổi giới hạn lịch sử lát 4. */
/** <2026-10-16T07:08:00+07:00> Mục đích: DRAFT vẫn là nhánh đang soạn. Lý do: plan_ok đúng không được biến nhánh chưa duyệt thành tờ khai. */
export function stageName(plan) {
  const payload = sourceOf(plan);
  const st = String(plan?.status || '').toUpperCase();
  const planOk = Boolean(payload.plan_ok);
  const resultSubmitted = Boolean(payload.result_submitted);
  const resultOk = Boolean(payload.result_ok);
  const gate2Open = planOk && st === 'APPROVED';
  if (resultOk) return 'Đã ghi sổ';
  if (gate2Open && st === 'REJECTED') return 'Tờ khai không được duyệt';
  if (planOk && resultSubmitted && st === 'NEEDS_REVISION') return 'Tờ khai cần sửa';
  if (planOk && resultSubmitted) return 'Tờ khai chờ duyệt';
  if (gate2Open) return 'Tờ khai đang soạn';
  if (st === 'NEEDS_REVISION') return 'Nhánh phả hệ cần sửa';
  if (st === 'REJECTED') return 'Nhánh phả hệ không được duyệt';
  if (st === 'PENDING' || st === 'UNDER_REVIEW') return 'Nhánh phả hệ chờ phê duyệt';
  if (st === 'DRAFT') return 'Nhánh phả hệ đang soạn';
  return 'Nhánh phả hệ đang soạn';
}

/** <2026-10-13T15:24:00+07:00> Mục đích: Giữ xử lý historySteps; phần thay đổi giới hạn lịch sử lát 4. */
export function historySteps(plan) {
  const payload = sourceOf(plan);
  const steps = [{ id: 'frame', title: 'Nhánh phả hệ đang soạn' }];
  const st = String(plan?.status || '').toUpperCase();
  if (payload.plan_ok || ['PENDING', 'UNDER_REVIEW', 'NEEDS_REVISION', 'APPROVED', 'REJECTED'].includes(st)) {
    steps.push({ id: 'frame-review', title: 'Nhánh phả hệ chờ phê duyệt' });
  }
  // <2026-10-16T07:08:00+07:00> Mục đích: Chỉ thêm bước tờ khai khi nhánh đã duyệt. Lý do: DRAFT có plan_ok vẫn là cửa 1.
  if (payload.plan_ok && st === 'APPROVED') steps.push({ id: 'frame-ok', title: 'Nhánh phả hệ đã duyệt' });
  if (payload.plan_ok && st === 'APPROVED') steps.push({ id: 'result-draft', title: 'Tờ khai đang soạn' });
  if (payload.result_submitted) steps.push({ id: 'result-review', title: 'Tờ khai chờ duyệt' });
  if (payload.result_ok) steps.push({ id: 'result-ok', title: 'Tờ khai đã duyệt' });
  return steps;
}

/** <2026-10-13T15:24:00+07:00> Mục đích: Giữ xử lý stepSummary; phần thay đổi giới hạn lịch sử lát 4. */
export function stepSummary(plan, stepId) {
  const payload = sourceOf(plan);
  if (stepId === 'frame' || stepId === 'frame-review') return frameLines(plan);
  if (stepId === 'frame-ok') return [...frameLines(plan), `Bút phê khung: ${payload.approver_note || plan?.admin_note || 'Chưa có ý kiến.'}`];
  if (stepId === 'result-draft' || stepId === 'result-review' || stepId === 'result-ok') {
    const lines = resultLines(plan);
    if (stepId === 'result-ok') lines.push('Tờ khai đã duyệt và đã ghi sổ.');
    if (stepId === 'result-review' && payload.reject_reason) lines.push(`Bút phê tờ khai: ${payload.reject_reason}`);
    return lines;
  }
  return ['Chưa có nội dung.'];
}

/** <2026-10-13T15:24:00+07:00> Mục đích: Giữ xử lý currentSummary; phần thay đổi giới hạn lịch sử lát 4. */
export function currentSummary(plan) {
  const steps = historySteps(plan);
  return stepSummary(plan, steps[steps.length - 1]?.id || 'frame');
}

/**
 * <2026-10-14T15:35:00+07:00>
 * Purpose: Card mặc định thu; quy chuẩn từ ngữ toggler "Mở ra" / "Thu lại"; đóng khung in đậm "Ý kiến ban quản trị".
 */
/**
 * <2026-12-28T15:15:00+07:00>
 * Purpose: Nhóm dữ liệu nháp theo cấu trúc gia đình cho từng đời (0..4) để hiển thị bảng 3 cột.
 */
export function buildFamilyGroupsByDepth(source) {
  const payload = source && typeof source === 'object' ? source : {};
  const delta = payload.canvas_delta || {};
  const staging = payload.smp_staging_data || {};
  const nodes = Array.isArray(payload.graph_snapshot?.nodes) ? payload.graph_snapshot.nodes : [];

  const findNode = (id) => nodes.find((n) => n.id === id) || null;
  const nodeName = (id) => {
    const n = findNode(id);
    return n?.data?.clanName || staging[id]?.full_name || '';
  };

  const spousesByOwner = {};
  (delta.draft_spouses || []).forEach((row) => {
    const ownerId = row.owner_node_id;
    if (!ownerId) return;
    if (!spousesByOwner[ownerId]) spousesByOwner[ownerId] = [];
    const smp = staging[row.union_id];
    const spouseName = smp?.full_name || row.partner_name || 'Chưa ghi hồ sơ';
    spousesByOwner[ownerId].push({
      id: row.union_id || row.id,
      name: spouseName,
      recorded: Boolean(smp?.full_name),
    });
  });

  const depth0Lines = [];
  (delta.draft_spouses || []).forEach((row) => {
    const ownerNode = findNode(row.owner_node_id);
    const ownerDepth = Number(ownerNode?.data?.depth ?? 0);
    if (ownerDepth === 0) {
      const owner = nodeName(row.owner_node_id) || 'Người gốc';
      const smp = staging[row.union_id];
      const spLabel = smp?.full_name ? `đã ghi (${smp.full_name})` : 'chưa ghi';
      depth0Lines.push(`${owner}: hồ sơ hôn phối ${spLabel}.`);
    }
  });

  const groupsByDepth = { 1: [], 2: [], 3: [], 4: [] };
  (delta.draft_children || []).forEach((child, idx) => {
    const d = Number(child.depth);
    if (d < 1 || d > 4) return;
    const parentId = child.parent_node_id || 'unknown';
    const parentName = nodeName(parentId) || 'người đời trên';
    let group = groupsByDepth[d].find((g) => g.parentId === parentId);
    if (!group) {
      group = { parentId, parentName, rows: [] };
      groupsByDepth[d].push(group);
    }
    const smp = staging[child.id];
    const seq = smp?.sibling_seq ?? smp?.child_order ?? child.sibling_seq ?? child.child_order ?? idx + 1;
    const childName = smp?.full_name || child.label || 'Chưa ghi hồ sơ';
    const childSpouses = spousesByOwner[child.id] || [];
    group.rows.push({
      id: child.id,
      seq,
      name: childName,
      spouses: childSpouses,
      spouseText: childSpouses.length ? childSpouses.map((sp) => sp.name).join(', ') : '—',
    });
  });

  [1, 2, 3, 4].forEach((d) => {
    groupsByDepth[d].forEach((g) => {
      g.rows.sort((a, b) => Number(a.seq || 0) - Number(b.seq || 0));
    });
  });

  return { depth0Lines, groupsByDepth };
}

/**
 * <2026-12-28T15:15:00+07:00>
 * Purpose: Hiển thị tóm tắt phả hệ theo cấu trúc gia đình (Đời 0 dạng dòng, Đời 1..4 dạng bảng 3 cột).
 */
const CHILD_TYPE_LABEL_VI = {
  BIOLOGICAL: 'Con đẻ',
  ADOPTIVE: 'Con nuôi',
  FOSTER: 'Con đỡ đầu',
  STEPCHILD: 'Con riêng',
  OTHER: 'Khác',
  CON_DE: 'Con đẻ',
  CON_NUOI: 'Con nuôi',
  CON_DO_DAU: 'Con đỡ đầu',
  CON_RIENG: 'Con riêng',
  KHAC: 'Khác',
};

const GENDER_LABEL_VI = {
  NAM: 'Nam',
  MALE: 'Nam',
  NU: 'Nữ',
  FEMALE: 'Nữ',
  KHAC: 'Khác',
  OTHER: 'Khác',
};

function formatDateVi(data, prefix) {
  const day = data?.[`${prefix}_day`];
  const month = data?.[`${prefix}_month`];
  const year = data?.[`${prefix}_year`];
  const isLunar = Boolean(data?.[`is_${prefix}_lunar`]);
  if (!day && !month && !year) return 'Không có';
  const dateStr = [day, month, year].filter(Boolean).join('/');
  return isLunar ? `${dateStr} (Âm lịch)` : dateStr;
}

/**
 * <2026-12-28T16:15:00+07:00>
 * Purpose: Modal readonly hiển thị đầy đủ thông tin chi tiết 1 thành viên từ smp_staging_data.
 */
export function MfoMemberDetailModal({ member, onClose }) {
  if (!member) return null;
  const d = member.data || {};
  const genderRaw = String(d.gender || '').toUpperCase();
  const childTypeRaw = String(d.child_type || '').toUpperCase();

  const rows = [
    ['Loại', member.kind || 'Thành viên'],
    ['Họ và tên', d.full_name || member.name || 'Khuyết danh'],
    ['Tên gọi khác', d.alias_name || d.alias || '—'],
    ['Giới tính', GENDER_LABEL_VI[genderRaw] || d.gender || 'Chưa rõ'],
    ['Huyết thống', d.is_clan === true ? 'Nội tộc' : d.is_clan === false ? 'Ngoại tộc' : 'Chưa rõ'],
    ...(member.kind === 'Con' || d.child_type
      ? [['Quan hệ cha mẹ', CHILD_TYPE_LABEL_VI[childTypeRaw] || d.child_type || 'Chưa rõ']]
      : []),
    ...(d.sibling_seq != null || d.child_order != null
      ? [['Thứ tự con', d.sibling_seq ?? d.child_order]]
      : []),
    ['Tình trạng', d.is_alive === false ? 'Đã mất' : d.is_alive === true ? 'Còn sống' : 'Chưa rõ'],
    ['Ngày sinh', formatDateVi(d, 'birth')],
    ...(d.is_alive === false ? [['Ngày mất', formatDateVi(d, 'death')]] : []),
    ['Ghi chú', d.note || d.death_note || 'Không có'],
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-indigo-600">
              Chi tiết kê khai ({member.kind || 'Thành viên'})
            </p>
            <h3 className="text-base font-black text-slate-900">
              {d.full_name || member.name || 'Khuyết danh'}
            </h3>
          </div>
          <button
            type="button"
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            onClick={onClose}
          >
            Đóng
          </button>
        </div>

        <dl className="divide-y divide-slate-100 text-sm">
          {rows.map(([label, val]) => (
            <div key={label} className="grid grid-cols-[120px_1fr] gap-2 py-2">
              <dt className="font-semibold text-slate-500">{label}</dt>
              <dd className="font-medium text-slate-900 break-words">{String(val)}</dd>
            </div>
          ))}
        </dl>

        <button
          type="button"
          className="min-h-11 w-full rounded-2xl bg-indigo-600 px-4 text-sm font-black text-white hover:bg-indigo-700"
          onClick={onClose}
        >
          Đóng
        </button>
      </div>
    </div>
  );
}

export function MfoFamilySummaryView({ source, fallbackLines = [] }) {
  const hasStructured =
    source &&
    (Array.isArray(source.canvas_delta?.draft_children) ||
      Array.isArray(source.canvas_delta?.draft_spouses));

  if (!hasStructured) {
    return (
      <div className="space-y-1">
        {fallbackLines.map((line, idx) => (
          <p key={idx} className="text-slate-800 font-medium">
            {line}
          </p>
        ))}
      </div>
    );
  }

  const [detailMember, setDetailMember] = useState(null);
  const staging = source?.smp_staging_data || {};
  const { depth0Lines, groupsByDepth } = buildFamilyGroupsByDepth(source);

  return (
    <div className="space-y-3 text-sm text-slate-800">
      <div>
        <span className="font-bold text-slate-900">Đời 0: </span>
        {depth0Lines.length ? (
          <span>{depth0Lines.join(' ')}</span>
        ) : (
          <span className="text-slate-500">Không thêm gì.</span>
        )}
      </div>

      {[1, 2, 3, 4].map((depth) => {
        const groups = groupsByDepth[depth] || [];
        if (!groups.length) {
          return (
            <p key={depth} className="text-slate-800">
              <span className="font-bold text-slate-900">Đời {depth}: </span>
              <span className="text-slate-500">Không thêm gì.</span>
            </p>
          );
        }
        return (
          <div key={depth} className="space-y-2">
            <p className="font-bold text-slate-900">Đời {depth}:</p>
            {groups.map((group) => (
              <div key={group.parentId} className="space-y-1">
                <p className="text-xs font-semibold text-slate-700">
                  Các con của {group.parentName}:
                </p>
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="min-w-full border-collapse text-left text-xs sm:text-sm">
                    <thead className="bg-slate-50 text-slate-700">
                      <tr>
                        <th className="w-16 border-b border-slate-200 px-2.5 py-2 font-bold">Thứ tự</th>
                        <th className="border-b border-slate-200 px-2.5 py-2 font-bold">Nội tộc</th>
                        <th className="border-b border-slate-200 px-2.5 py-2 font-bold">Vợ/Chồng</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.rows.map((row) => (
                        <tr key={row.id} className="border-b border-slate-100 last:border-b-0">
                          <td className="px-2.5 py-2 font-semibold text-slate-700">{row.seq}</td>
                          <td className="px-2.5 py-2">
                            <button
                              type="button"
                              className="text-left font-medium text-indigo-700 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-900"
                              onClick={() => setDetailMember({ kind: 'Con', name: row.name, data: staging[row.id] || {} })}
                            >
                              {row.name}
                            </button>
                          </td>
                          <td className="px-2.5 py-2 text-slate-700">
                            {row.spouses && row.spouses.length ? (
                              <div className="flex flex-wrap gap-x-2 gap-y-1">
                                {row.spouses.map((sp) => (
                                  <button
                                    key={sp.id || sp.name}
                                    type="button"
                                    className="text-left font-medium text-indigo-700 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-900"
                                    onClick={() => setDetailMember({ kind: 'Vợ hoặc chồng', name: sp.name, data: staging[sp.id] || {} })}
                                  >
                                    {sp.name}
                                  </button>
                                ))}
                              </div>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        );
      })}
      <MfoMemberDetailModal member={detailMember} onClose={() => setDetailMember(null)} />
    </div>
  );
}

export default function MfoHistoryChain({ plan, open, onToggle, onReload }) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [selected, setSelected] = useState('');
  const [preview, setPreview] = useState(null);
  const expanded = open ?? internalOpen;
  const rawEntries = historyEntries(plan);
  const nopPayload = sourceOf(plan);
  const nopCtx = plan?.nop_context || nopPayload?.nop_context || null;
  const nopCaseId = plan?.source_onboarding_case_id || nopPayload?.source_onboarding_case_id || null;
  const nopLines = [
    nopCtx?.submitter_name ? `Người khai: ${nopCtx.submitter_name}` : null,
    nopCtx?.applicant_name ? `Người đăng ký: ${nopCtx.applicant_name}` : null,
    nopCtx?.grandparents ? `Ông / Bà: ${nopCtx.grandparents}` : null,
    nopCtx?.parents ? `Cha / Mẹ: ${nopCtx.parents}` : null,
    nopCtx?.spouse ? `Vợ / Chồng (Đời 0): ${nopCtx.spouse}` : null,
    nopCtx?.clue_note ? `Ghi chú manh mối: ${nopCtx.clue_note}` : null,
  ].filter(Boolean);
  const hasNop = Boolean(nopCaseId || nopLines.length);
  const entries = hasNop
    ? [
        {
          id: 'nop-origin',
          title: 'NOP — Tờ khai gốc',
          submitted_at: null,
          admin_note: 'Đã chuyển tiếp sang MFO.',
          review_scs: [],
          snapshot: null,
          nop_lines: nopLines.length ? nopLines : ['Hồ sơ được chuyển tiếp từ NOP.'],
        },
        ...rawEntries,
      ]
    : rawEntries;
  const identity = plan?.ticket_id || plan?.id || '';

  useEffect(() => {
    setSelected('');
    setPreview(null);
    setInternalOpen(false);
  }, [identity]);

  const picked = entries.find((entry) => entry.id === selected);

  function showEntry(entry) {
    const graph = previewSnapshot(entry);
    if (graph) {
      setPreview({
        title: entry.title,
        snapshot: { ...graph, smp_staging_data: entry.snapshot?.smp_staging_data || {} },
      });
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white">
      <button
        type="button"
        className="flex min-h-12 w-full items-center justify-between px-3 text-left"
        aria-expanded={expanded}
        onClick={() => (onToggle ? onToggle() : setInternalOpen((v) => !v))}
      >
        <span className="text-sm font-bold text-slate-800">Lịch sử công việc</span>
        <span className="text-sm font-bold text-slate-700">{expanded ? 'Thu lại' : 'Mở ra'}</span>
      </button>

      {expanded ? (
        <div className="space-y-3 border-t p-3 text-sm text-slate-800">
          {/* 2026-10-17T18:09:00+07:00 Muc dich: Nut Lam moi canh danh sach. Ly do: ban truoc dong nham khung ngoai. */}
          <div className="flex items-center gap-2">
          <select
            className="min-h-12 min-w-0 flex-1 rounded-xl border px-3 font-medium"
            value={selected}
            onChange={(event) => {
              setSelected(event.target.value);
              if (!event.target.value) onReload?.();
            }}
          >
            <option value="">Bấm để chọn</option>
            {entries.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.title}
              </option>
            ))}
          </select>
          <button type="button" className="min-h-12 shrink-0 rounded-2xl border border-slate-300 bg-white px-3 text-sm font-bold" onClick={() => onReload?.()}>Làm mới</button>
          </div>

          {!entries.length ? <p className="text-slate-500 font-medium">Chưa có lần trình được lưu.</p> : null}

          {(picked ? [picked] : entries).map((entry) => {
            const scsNotes = (entry.review_scs || []).filter((row) => row.admin_note || row.note);

            return (
              <article key={entry.id} className="space-y-2.5 rounded-xl border border-slate-200 p-3">
                <h3 className="font-bold text-slate-900">{entry.title}</h3>
                {entry.submitted_at ? (
                  <p className="text-xs font-semibold text-slate-500">
                    {new Date(entry.submitted_at).toLocaleString('vi-VN')}
                  </p>
                ) : null}

                {/* Tóm tắt theo cấu trúc gia đình (Đời 0 dòng, Đời 1..4 bảng 3 cột) */}
                <div className="space-y-2">
                  <AudioHelpButton text={(entry.nop_lines || historySummary(entry)).join('. ')} label="Nghe" />
                  <MfoFamilySummaryView
                    source={entry.snapshot || null}
                    fallbackLines={entry.nop_lines || historySummary(entry)}
                  />
                </div>

                {/* <2026-10-14T15:35:00+07:00> PHÂN LẬP Ý KIẾN BAN QUẢN TRỊ: LOẠI BỎ FALLBACK 'Duyệt', HIỂN THỊ CHÍNH XÁC 'Chưa có ý kiến.' NẾU ĐANG CHỜ DUYỆT */}
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 space-y-1">
                  <p className="font-bold text-indigo-950">
                    Ý kiến ban quản trị: <span className="font-black text-indigo-900">{entry.admin_note || 'Chưa có ý kiến.'}</span>
                  </p>

                  {scsNotes.map((row, index) => (
                    <p key={index} className="text-sm font-bold text-indigo-900">
                      {row.depth != null ? `Đời ${row.depth}: ` : ''}
                      <span className="font-black">{row.admin_note || row.note}</span>
                    </p>
                  ))}
                </div>

                {entry.requester_item_replies &&
                typeof entry.requester_item_replies === 'object' &&
                Object.keys(entry.requester_item_replies).length > 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-1">
                    <p className="text-sm font-bold text-emerald-950">Giải trình từng mục của người nộp:</p>
                    {Object.entries(entry.requester_item_replies).map(([itemKey, replyText]) => (
                      <p key={itemKey} className="text-sm text-emerald-900">
                        <span className="font-bold">{itemKey}:</span> {String(replyText)}
                      </p>
                    ))}
                  </div>
                ) : null}

                {/* Nút Xem lại snapshot */}
                <button
                  type="button"
                  disabled={!previewSnapshot(entry)}
                  className="min-h-12 rounded-xl border border-slate-300 bg-white px-4 font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-40 transition-colors"
                  onClick={() => showEntry(entry)}
                >
                  Xem lại
                </button>

                {!previewSnapshot(entry) ? (
                  <p className="text-xs text-slate-500">Lần trình này chưa có snapshot được lưu để xem lại.</p>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : null}

      {preview ? (
        <MfoHistoryPreview snapshot={preview.snapshot} title={preview.title} onClose={() => setPreview(null)} />
      ) : null}
    </section>
  );
}