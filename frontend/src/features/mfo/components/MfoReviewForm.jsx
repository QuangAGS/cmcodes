/**
 * PATH       : frontend/src/features/mfo/components/MfoReviewForm.jsx
 * DATETIME   : 2026-12-01T23:45:00+07:00
 * VERSION    : 1.3.0-UNIFIED-E2E-V2.1-HARDENED
 * DESCRIPTION: Mỗi đời có thay đổi thì mở chi tiết từ staging.
 *
 * CHANGE LOG:
 * - 2026-12-29 (Phase 3 patch, CODE-GAP-18): Nâng cỡ chữ <14px (text-sm/text-sm) lên text-sm và đảm bảo vùng chạm nút >=44px theo chuẩn Elder Support & Mobile-First (QX Q1-Q4).
 * - 2026-10-29T08:03:00+07:00 1.1.3-Change "Đời gốc trên sổ" - Của 1&2:
 *    1. Đổi nhãn "Đời gốc trên sổ" thành "Đời cao nhất trong nhánh theo sổ họ" (cho phép sửa lại
 *       giá trị số).
 *    2. Lấy Default value tự động theo members.generation của thành viên $M$ (Target Member) 
 *       được gán làm mốc từ sổ họ.Thêm một checkbox bên cạnh (default value = false). 
 *    3. Bắt buộc checkbox này phải được tích chọn (true) thì nút "Duyệt nhánh phả hệ" mới được
 *        kích hoạt (enable).
 * - 2026-10-18T15:24:00+07:00 | 1.1.2 | Mỗi nút chỉ hiện trạng thái của chính nó.
 * - 2026-10-15T11:35:00+07:00 | 1.1.0 | Mỗi đời mở chi tiết từ staging.
 * - 2026-10-17T09:40:00+07:00 | 1.1.1 | Đời gốc sau bút phê, rộng bốn số. Nút Duyệt hiện Đang duyệt.
 */
import { useState } from 'react';
import { buildFamilyGroupsByDepth, MfoMemberDetailModal } from './MfoHistoryChain.jsx';

function dateOf(row, prefix) {
  const day = row?.[`${prefix}_day`];
  const month = row?.[`${prefix}_month`];
  const year = row?.[`${prefix}_year`];
  if (!day && !month && !year) return '';
  return [day, month, year].filter(Boolean).join('/');
}

function rowsForDepth(delta, staging, nodes, depth) {
  const children = (delta?.draft_children || []).filter((row) => Number(row.depth) === depth);
  const nodeDepth = Object.fromEntries((nodes || []).map((node) => [node.id, Number(node?.data?.depth)]));
  const spouses = (delta?.draft_spouses || []).filter((row) => nodeDepth[row.owner_node_id] === depth);
  return [
    ...children.map((row) => ({ kind: 'Con', key: row.id, data: staging?.[row.id] || {} })),
    ...spouses.map((row) => ({ kind: 'Vợ hoặc chồng', key: row.union_id, data: staging?.[row.union_id] || {} })),
  ].filter((row) => Object.keys(row.data).length);
}

export default function MfoReviewForm({
  generation,
  onGeneration,
  isGenConfirmed = false,          // 2026-10-29T08:03:00+07:00 1.1.3-Change "Đời gốc trên sổ" - Của 1&2
  onGenConfirmedChange,            // 2026-10-29T08:03:00+07:00 1.1.3-Change "Đời gốc trên sổ" - Của 1&2
  items,
  delta,
  nodes,
  staging,
  decisions,
  notes,
  overall,
  onDecision,
  onNote,
  onOverall,
  canApprove,
  busy,
  busyAction,
  onApprove,
  onReturn,
  onOpenReturnToGate1Modal,
  showReturnToGate1,
  onReject,
  showReject,
}) {
  const [openReviewCard, setOpenReviewCard] = useState(false);
  const [open, setOpen] = useState({ 0: true });
  const [detailMember, setDetailMember] = useState(null);
  const familyData = buildFamilyGroupsByDepth({
    canvas_delta: delta || {},
    graph_snapshot: { nodes: Array.isArray(nodes) ? nodes : [] },
    smp_staging_data: staging || {},
  });

  return (
    <section className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <button
        type="button"
        className="flex w-full items-center justify-between bg-slate-50 p-3.5 text-left hover:bg-slate-100/80 transition-all"
        onClick={() => setOpenReviewCard((prev) => !prev)}
      >
        <h2 className="text-sm font-black text-slate-900">Thẩm định</h2>
        <span className="text-xs font-bold text-slate-700">{openReviewCard ? 'Thu lại' : 'Mở ra'}</span>
      </button>
      {openReviewCard && (
      <div className="border-t border-slate-100 p-3.5">
      {items.map((item) => {
        const accepted = decisions[item.item_id] === 'ACCEPT';
        const depthGroups = item.depth === 0 ? [] : (familyData.groupsByDepth[item.depth] || []);
        return (
          <article key={item.item_id} className={`mt-3 overflow-hidden rounded-2xl border ${accepted ? 'border-emerald-300' : 'border-slate-200'}`}>
            <button
              type="button"
              className={`flex min-h-12 w-full items-center justify-between px-3 text-left font-bold ${accepted ? 'bg-emerald-50 text-emerald-950' : 'bg-slate-50 text-slate-900'}`}
              onClick={() => setOpen((old) => ({ ...old, [item.depth]: !old[item.depth] }))}
            >
              <span>
                Đời {item.depth}{' '}
                <span className={`ml-1 text-xs font-bold ${accepted ? 'text-emerald-700' : 'text-slate-500'}`}>
                  ({accepted ? 'Đã duyệt' : 'Chưa duyệt'})
                </span>
              </span>
              <span className="text-sm">{open[item.depth] ? 'Thu lại' : 'Mở ra'}</span>
            </button>
            {open[item.depth] ? (
              <>
                <div className="space-y-2 px-3 py-2 text-sm">
                  <p className="font-bold">Người trình đã làm</p>
                  {item.depth === 0 ? (
                    <p className={familyData.depth0Lines.length ? 'text-slate-800' : 'text-slate-500'}>
                      {familyData.depth0Lines.length ? familyData.depth0Lines.join(' ') : 'Không thêm gì.'}
                    </p>
                  ) : depthGroups.length ? (
                    <div className="space-y-2">
                      {depthGroups.map((group) => (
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
                                        onClick={() => setDetailMember({ kind: 'Con', name: row.name, data: staging?.[row.id] || {} })}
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
                                              onClick={() => setDetailMember({ kind: 'Vợ hoặc chồng', name: sp.name, data: staging?.[sp.id] || {} })}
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
                  ) : (
                    <p className="text-slate-500">Không thêm gì.</p>
                  )}
                </div>
                <div className="border-t bg-slate-50 px-3 py-2">
                  <label className="flex min-h-11 items-center gap-2 font-bold">
                    <input
                      type="checkbox"
                      checked={accepted}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        onDecision(item.item_id, checked ? 'ACCEPT' : 'REJECT');
                        if (checked) {
                          setOpen((old) => ({ ...old, [item.depth]: false }));
                        }
                      }}
                    />
                    Duyệt đời này
                  </label>
                  <textarea className="mt-2 w-full rounded-xl border p-2 text-sm" rows={2} placeholder="Ý kiến đời này, có thể để trống" value={notes[item.item_id] || ''} onChange={(event) => onNote(item.item_id, event.target.value)} />
                </div>
              </>
            ) : null}
          </article>
        );
      })}
      {(() => {
        const noteEntries = items
          .map((it) => ({ depth: it.depth, text: String(notes[it.item_id] || '').trim() }))
          .filter((entry) => entry.text.length > 0);
        if (!noteEntries.length) return null;
        const combined = noteEntries.map((entry) => `Đời ${entry.depth}: ${entry.text}`).join('\n');
        return (
          <div className="mt-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-indigo-950">Tổng hợp ý kiến các đời</p>
              <button
                type="button"
                className="rounded-xl border border-indigo-300 bg-white px-2.5 py-1 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                onClick={() => onOverall(overall ? `${overall.trim()}\n${combined}` : combined)}
              >
                Chép vào bút phê tổng thể
              </button>
            </div>
            <ul className="mt-1.5 space-y-1 text-indigo-900">
              {noteEntries.map((entry) => (
                <li key={entry.depth}>
                  <span className="font-bold">Đời {entry.depth}:</span> {entry.text}
                </li>
              ))}
            </ul>
          </div>
        );
      })()}
      <div className="mt-3">
        <p className="font-bold">Bút phê tổng thể</p>
        <textarea className="mt-1 w-full rounded-xl border p-2 text-sm" rows={3} placeholder="Bắt buộc. Tóm tắt quyết định cả hồ sơ." value={overall} onChange={(event) => onOverall(event.target.value)} />
      </div>
      {/* 2026-10-17T09:40:00+07:00 Muc dich: Doi goc cung hang, rong bon so. Ly do: de ngay tren nut duyet. */}
      {/* 2026-10-29: Đổi tên thành Đời cao nhất trong nhánh theo sổ họ, thêm checkbox xác nhận */}
      {onGeneration ? (
        <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs font-black uppercase text-amber-950 tracking-tight">
              Đời cao nhất trong nhánh theo sổ họ
            </span>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min="1"
                max="9999"
                inputMode="numeric"
                className="w-20 rounded-xl border border-amber-300 bg-white p-2 text-center text-sm font-black text-amber-950 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-200"
                value={generation || ''}
                onChange={(event) => onGeneration(event.target.value)}
                disabled={busy}
              />
              <label className="flex items-center gap-1.5 cursor-pointer select-none text-xs font-bold text-slate-800">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  checked={Boolean(isGenConfirmed)}
                  onChange={(e) => onGenConfirmedChange && onGenConfirmedChange(e.target.checked)}
                  disabled={busy || !generation}
                />
                <span>Xác nhận</span>
              </label>
            </div>
          </div>
          {!isGenConfirmed && (
            <p className="mt-1.5 text-sm font-semibold text-amber-800 italic">
              * Tích chọn "Xác nhận" để mở nút Duyệt.
            </p>
          )}
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={!canApprove || busy} className="min-h-12 flex-1 rounded-2xl bg-indigo-600 px-3 font-black text-white disabled:bg-slate-400" onClick={onApprove}>
          {String(busyAction || '').startsWith('APPROVE') ? 'Đang duyệt…' : (showReturnToGate1 ? 'Duyệt & ghi sổ' : 'Duyệt nhánh')}
        </button>
        <button type="button" disabled={busy} className="min-h-12 flex-1 rounded-2xl border px-3 font-bold" onClick={onReturn}>
          {busyAction === 'RETURN_RESULT' || busyAction === 'RETURN_PLAN' ? 'Đang gửi lại…' : (showReturnToGate1 ? 'Cho sửa tờ khai' : 'Cho sửa nhánh')}
        </button>
        {showReturnToGate1 && onOpenReturnToGate1Modal ? (
          <button
            type="button"
            disabled={busy}
            data-testid="btn-return-to-gate1"
            className="min-h-12 flex-1 rounded-2xl border border-amber-300 bg-amber-50 px-3 font-bold text-amber-900 hover:bg-amber-100"
            onClick={onOpenReturnToGate1Modal}
          >
            {busyAction === 'RETURN_TO_GATE1' ? 'Đang xử lý…' : 'Làm lại từ đầu'}
          </button>
        ) : null}
        {showReject ? (
          <button type="button" disabled={busy} className="min-h-12 flex-1 rounded-2xl border border-rose-200 px-3 font-bold text-rose-700" onClick={onReject}>
            {String(busyAction || '').startsWith('REJECT') ? 'Đang xử lý…' : 'Bác bỏ hồ sơ'}
          </button>
        ) : null}
      </div>
      <div className="mt-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 space-y-1">
        <p className="font-bold text-slate-900">Chú thích các nút xử lý:</p>
        <p>• <span className="font-bold text-indigo-800">{showReturnToGate1 ? 'Duyệt & ghi sổ' : 'Duyệt nhánh'}:</span> {showReturnToGate1 ? 'Đồng ý toàn bộ thông tin, chính thức ghi vào sổ gia phả.' : 'Chấp nhận sơ đồ nhánh để người trình chuyển sang điền chi tiết.'}</p>
        <p>• <span className="font-bold text-slate-900">{showReturnToGate1 ? 'Cho sửa tờ khai' : 'Cho sửa nhánh'}:</span> {showReturnToGate1 ? 'Giữ nguyên sơ đồ nhánh, gửi lại để người trình sửa thông tin chi tiết.' : 'Gửi lại để người trình chỉnh sửa sơ đồ nhánh.'}</p>
        {showReturnToGate1 ? (
          <p>• <span className="font-bold text-amber-900">Làm lại từ đầu:</span> Hủy bước duyệt nhánh hiện tại, trả về bước vẽ lại sơ đồ &amp; chọn lại điểm neo.</p>
        ) : null}
        {showReject ? (
          <p>• <span className="font-bold text-rose-800">Bác bỏ hồ sơ:</span> Từ chối vĩnh viễn và đóng băng hồ sơ (không sửa/xóa được nữa).</p>
        ) : null}
      </div>
      </div>
      )}
      <MfoMemberDetailModal member={detailMember} onClose={() => setDetailMember(null)} />
    </section>
  );
}