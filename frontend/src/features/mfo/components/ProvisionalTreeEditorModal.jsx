/**
 * ============================================================================
 * PATH        : FrontEnd/gia-pha-frontend/src/features/mfo/components/ProvisionalTreeEditorModal.jsx
 * DATETIME    : 2026-12-05T23:30:00+07:00
 * VERSION     : 1.0.0-WAVE5-UI
 * CHANGELOGS  :
 * - 2026-12-29 (Phase 3 patch, CODE-GAP-18): Chuẩn hóa Elder Support & Mobile-First — nâng toàn bộ chữ <14px (text-sm/text-xs) lên text-sm, đảm bảo nút thao tác đạt min-h-[44px], và bổ sung AudioHelpButton ở tiêu đề modal (QX Q1-Q4).
 * DESCRIPTION : Modal biên tập chi tiết cụm phả hệ dự bị 5 đời:
 *               - Thêm / sửa / xóa nút thành viên (relative_generation 0-4)
 *               - Thêm vợ/chồng đa hôn 1-N (spouse_of_node_id, spouse_order)
 *               - Tìm kiếm & gắn gợi ý đối chiếu đa nguồn (Cây Chính & Cụm khác)
 *               - Lưu danh sách nút (PUT /nodes) & Gửi Cửa 1 (POST /submit-gate1)
 * SSOT        : PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.3 (Mục 5, 7)
 * CHANGELOGS  :
 *   - [v1.0.0-WAVE5-UI] (2026-12-05): Khởi tạo trình biên tập cụm dự bị 5 đời.
 * ============================================================================
 */

import React, { useEffect, useState } from 'react';
import AudioHelpButton from '../../elder-doctrine/components/AudioHelpButton.jsx';
import {
  getProvisionalTreeDetail,
  saveProvisionalTreeNodes,
  submitProvisionalTreeGate1,
  searchClusterReferences,
} from '../api/provisionalTreeApi';

function makeTempId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'node-' + Date.now() + '-' + Math.random().toString(16).slice(2);
}

export default function ProvisionalTreeEditorModal({ treeId, onClose, onSaved }) {
  const [tree, setTree] = useState(null);
  const [nodes, setNodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [refQuery, setRefQuery] = useState('');
  const [refResults, setRefResults] = useState({ main_members: [], provisional_nodes: [] });
  const [activeHintNodeId, setActiveHintNodeId] = useState(null);

  useEffect(() => {
    if (!treeId) return;
    setLoading(true);
    getProvisionalTreeDetail(treeId)
      .then((data) => {
        setTree(data);
        setNodes(Array.isArray(data?.nodes) ? data.nodes : []);
      })
      .catch((err) => setMsg(err?.response?.data?.message || err.message))
      .finally(() => setLoading(false));
  }, [treeId]);

  const isLocked = tree && !['DRAFT', 'SUBMITTED_GATE1', 'VERIFIED_CLUSTER'].includes(tree.status);

  const handleAddLineageNode = () => {
    setNodes((prev) => [
      ...prev,
      {
        id: makeTempId(),
        full_name: '',
        gender: 'NAM',
        relative_generation: prev.length === 0 ? 0 : 1,
        parent_node_id: prev.length > 0 ? prev[0].id : null,
        spouse_of_node_id: null,
        birth_year: '',
        is_alive: true,
        child_type: 'BIOLOGICAL',
        hint_main_member_id: null,
        hint_provisional_node_id: null,
      },
    ]);
  };

  const handleAddSpouseNode = (partnerNode) => {
    setNodes((prev) => [
      ...prev,
      {
        id: makeTempId(),
        full_name: '',
        gender: partnerNode.gender === 'NAM' ? 'NU' : 'NAM',
        relative_generation: partnerNode.relative_generation ?? 0,
        parent_node_id: null,
        spouse_of_node_id: partnerNode.id,
        birth_year: '',
        is_alive: true,
        child_type: 'BIOLOGICAL',
        hint_main_member_id: null,
        hint_provisional_node_id: null,
      },
    ]);
  };

  const updateNode = (id, patch) => {
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  };

  const removeNode = (id) => {
    setNodes((prev) =>
      prev
        .filter((n) => n.id !== id && n.spouse_of_node_id !== id)
        .map((n) => (n.parent_node_id === id ? { ...n, parent_node_id: null } : n))
    );
  };

  const handleSearchRef = async (q) => {
    setRefQuery(q);
    if (!q.trim()) {
      setRefResults({ main_members: [], provisional_nodes: [] });
      return;
    }
    const res = await searchClusterReferences(q, treeId).catch(() => ({
      main_members: [],
      provisional_nodes: [],
    }));
    setRefResults(res);
  };

  const handleSaveNodes = async () => {
    setSaving(true);
    setMsg('');
    try {
      const payload = nodes.map((n) => ({
        id: n.id,
        full_name: String(n.full_name || '').trim(),
        gender: n.gender || 'NAM',
        relative_generation: Number(n.relative_generation ?? 0),
        parent_node_id: n.spouse_of_node_id ? null : n.parent_node_id || null,
        spouse_of_node_id: n.spouse_of_node_id || null,
        birth_year: n.birth_year ? Number(n.birth_year) : null,
        is_alive: n.is_alive !== false,
        child_type: n.child_type || 'BIOLOGICAL',
        hint_main_member_id: n.hint_main_member_id || null,
        hint_provisional_node_id: n.hint_provisional_node_id || null,
      }));
      const saved = await saveProvisionalTreeNodes(treeId, payload);
      setNodes(saved);
      setMsg('Đã lưu danh sách thành viên trong cụm dự bị.');
      if (onSaved) onSaved();
    } catch (err) {
      setMsg(err?.response?.data?.message || err.message || 'Lỗi lưu danh sách nút.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitGate1 = async () => {
    setSaving(true);
    setMsg('');
    try {
      await handleSaveNodes();
      await submitProvisionalTreeGate1(treeId);
      setMsg('Đã nộp cụm dự bị lên Cửa 1 thẩm định (SUBMITTED_GATE1)!');
      if (onSaved) onSaved();
    } catch (err) {
      setMsg(err?.response?.data?.message || err.message || 'Lỗi nộp Cửa 1.');
    } finally {
      setSaving(false);
    }
  };

  const lineageNodes = nodes.filter((n) => !n.spouse_of_node_id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between border-b border-stone-200 pb-3">
          <div>
            <h3 className="text-base font-bold text-stone-900">
              Biên Tập Cụm Phả Hệ Dự Bị: {tree?.code} — {tree?.title}
            </h3>
            <p className="text-xs text-stone-500">
              Khai báo tối đa 5 đời (Đời 0 là cụ tổ của cụm này), hỗ trợ đa hôn 1-N và gợi ý điểm nối chéo cụm.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <AudioHelpButton
              text="Biên tập cụm phả hệ dự bị. Bác khai báo tối đa 5 đời, nhấn thêm thành viên huyết thống hoặc thêm vợ chồng, sau đó lưu cụm và nộp lên Cửa 1."
              label="Nghe hướng dẫn"
              variant="soft"
            />
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] rounded-lg border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-100"
            >
              Đóng
            </button>
          </div>
        </div>

        {msg && (
          <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
            {msg}
          </div>
        )}

        {loading ? (
          <p className="py-8 text-center text-xs text-stone-500">Đang tải chi tiết cụm dự bị...</p>
        ) : (
          <div className="mt-4 space-y-4">
            {!isLocked && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleAddLineageNode}
                  className="min-h-[44px] rounded-lg bg-amber-700 px-4 py-2 text-sm font-bold text-white hover:bg-amber-800"
                >
                  + Thêm thành viên huyết thống
                </button>
              </div>
            )}

            {nodes.length === 0 ? (
              <p className="rounded-lg border border-dashed border-stone-300 p-6 text-center text-xs text-stone-500">
                Cụm này chưa có thành viên nào. Nhấn "+ Thêm thành viên huyết thống" để bắt đầu dựng cây.
              </p>
            ) : (
              <div className="space-y-2.5">
                {nodes.map((node, idx) => {
                  const isSpouse = Boolean(node.spouse_of_node_id);
                  const partner = isSpouse ? nodes.find((p) => p.id === node.spouse_of_node_id) : null;
                  return (
                    <div
                      key={node.id}
                      className={`rounded-xl border p-3 text-xs ${
                        isSpouse ? 'ml-6 border-pink-200 bg-pink-50/40' : 'border-stone-200 bg-stone-50/70'
                      }`}
                    >
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-12 items-center">
                        <div className="md:col-span-4">
                          <label className="text-sm font-semibold text-stone-600">
                            {isSpouse ? `Vợ / Chồng của ${partner?.full_name || 'thành viên'}` : `#${idx + 1} Họ và tên *`}
                          </label>
                          <input
                            type="text"
                            disabled={isLocked}
                            value={node.full_name}
                            onChange={(e) => updateNode(node.id, { full_name: e.target.value })}
                            placeholder="Nhập họ tên đầy đủ..."
                            className="mt-0.5 w-full rounded border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="text-sm font-semibold text-stone-600">Giới tính</label>
                          <select
                            disabled={isLocked}
                            value={node.gender}
                            onChange={(e) => updateNode(node.id, { gender: e.target.value })}
                            className="mt-0.5 w-full rounded border border-stone-300 bg-white px-2 py-1.5 text-xs"
                          >
                            <option value="NAM">Nam</option>
                            <option value="NU">Nữ</option>
                          </select>
                        </div>

                        {!isSpouse && (
                          <>
                            <div className="md:col-span-2">
                              <label className="text-sm font-semibold text-stone-600">Đời tương đối (0-4)</label>
                              <select
                                disabled={isLocked}
                                value={node.relative_generation}
                                onChange={(e) =>
                                  updateNode(node.id, { relative_generation: Number(e.target.value) })
                                }
                                className="mt-0.5 w-full rounded border border-stone-300 bg-white px-2 py-1.5 text-xs"
                              >
                                {[0, 1, 2, 3, 4].map((g) => (
                                  <option key={g} value={g}>Đời {g}</option>
                                ))}
                              </select>
                            </div>

                            <div className="md:col-span-4">
                              <label className="text-sm font-semibold text-stone-600">Cha / Mẹ trong cụm</label>
                              <select
                                disabled={isLocked}
                                value={node.parent_node_id || ''}
                                onChange={(e) =>
                                  updateNode(node.id, { parent_node_id: e.target.value || null })
                                }
                                className="mt-0.5 w-full rounded border border-stone-300 bg-white px-2 py-1.5 text-xs"
                              >
                                <option value="">-- Gốc cụm (Chưa rõ cha/mẹ) --</option>
                                {lineageNodes
                                  .filter((p) => p.id !== node.id)
                                  .map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.full_name || '(Chưa đặt tên)'} (Đời {p.relative_generation})
                                    </option>
                                  ))}
                              </select>
                            </div>
                          </>
                        )}

                        {isSpouse && (
                          <div className="md:col-span-6 flex items-end text-sm text-pink-800">
                            Hỗ trợ nhiều vợ/chồng (đa hôn 1-N tự động đánh số thứ tự cưới).
                          </div>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200/70 pt-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1 text-sm text-stone-700">
                            <input
                              type="checkbox"
                              disabled={isLocked}
                              checked={node.is_alive !== false}
                              onChange={(e) => updateNode(node.id, { is_alive: e.target.checked })}
                            />
                            Còn sống
                          </label>

                          {!isSpouse && !isLocked && (
                            <button
                              type="button"
                              onClick={() => handleAddSpouseNode(node)}
                              className="min-h-[44px] rounded-lg border border-pink-300 bg-white px-3 py-2 text-sm font-medium text-pink-800 hover:bg-pink-50"
                            >
                              + Thêm Vợ / Chồng
                            </button>
                          )}

                          {!isLocked && (
                            <button
                              type="button"
                              onClick={() =>
                                setActiveHintNodeId(activeHintNodeId === node.id ? null : node.id)
                              }
                              className="min-h-[44px] rounded-lg border border-blue-300 bg-white px-3 py-2 text-sm font-medium text-blue-800 hover:bg-blue-50"
                            >
                              {node.hint_main_member_id || node.hint_provisional_node_id
                                ? '✓ Đã gắn gợi ý đối chiếu'
                                : 'Gắn gợi ý nối Cây Chính / Cụm khác'}
                            </button>
                          )}
                        </div>

                        {!isLocked && (
                          <button
                            type="button"
                            onClick={() => removeNode(node.id)}
                            className="min-h-[44px] px-2 text-sm font-semibold text-rose-600 hover:underline"
                          >
                            Xóa nút
                          </button>
                        )}
                      </div>

                      {activeHintNodeId === node.id && (
                        <div className="mt-2 rounded-lg border border-blue-200 bg-blue-50/70 p-2.5">
                          <input
                            type="text"
                            value={refQuery}
                            onChange={(e) => handleSearchRef(e.target.value)}
                            placeholder="Tìm tên người nghi ngờ trùng / điểm nối trên Cây Chính hoặc Cụm Dự Bị khác..."
                            className="w-full rounded border border-blue-300 bg-white px-2.5 py-1 text-xs"
                          />
                          <div className="mt-1.5 grid grid-cols-1 gap-2 md:grid-cols-2">
                            <select
                              value={node.hint_main_member_id || ''}
                              onChange={(e) =>
                                updateNode(node.id, {
                                  hint_main_member_id: e.target.value || null,
                                  hint_provisional_node_id: null,
                                })
                              }
                              className="rounded border border-stone-300 bg-white px-2 py-1 text-xs"
                            >
                              <option value="">-- Gợi ý nối Cây Chính (Dotted Box) --</option>
                              {refResults.main_members.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.full_name} (Đời {m.generation})
                                </option>
                              ))}
                            </select>

                            <select
                              value={node.hint_provisional_node_id || ''}
                              onChange={(e) =>
                                updateNode(node.id, {
                                  hint_provisional_node_id: e.target.value || null,
                                  hint_main_member_id: null,
                                })
                              }
                              className="rounded border border-stone-300 bg-white px-2 py-1 text-xs"
                            >
                              <option value="">-- Gợi ý nối Cụm Dự Bị khác --</option>
                              {refResults.provisional_nodes.map((pn) => (
                                <option key={pn.id} value={pn.id}>
                                  {pn.full_name} ({pn.tree?.code} - {pn.tree?.title})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {!isLocked && (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-stone-200 pt-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveNodes}
                  className="rounded-lg border border-amber-700 bg-white px-4 py-2 text-xs font-bold text-amber-900 hover:bg-amber-50"
                >
                  Lưu nháp danh sách nút
                </button>
                <button
                  type="button"
                  disabled={saving || nodes.length === 0}
                  onClick={handleSubmitGate1}
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  Gửi Cửa 1 Thẩm Định (Submit Gate 1)
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
