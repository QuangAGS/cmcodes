/**
 * ============================================================================
 * PATH        : FrontEnd/gia-pha-frontend/src/features/mfo/components/ProvisionalClusterPanel.jsx
 * DATETIME    : 2026-12-05T22:25:00+07:00
 * VERSION     : 1.0.0-WAVE5-L3
 * DESCRIPTION : Bảng quản lý Kho Cụm Phả hệ Dự bị (provisional_trees) dùng
 *               chung cho cả màn hình người khai (OpMfoPlanPage) và màn hình
 *               thẩm định Cửa 1 / Cửa 2 (AdminMfoPlanPage).
 * SSOT        : PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.3 & IMPL-V2.3-FINAL (Lát 2-3)
 * CHANGELOGS  :
 *   - [v1.0.0-WAVE5-L3] (2026-12-05): Khởi tạo mới trong Wave 5.3 (Lát 3).
 * ============================================================================
 */

import React, { useEffect, useState } from 'react';
import {
  listProvisionalTrees,
  createProvisionalTree,
  verifyProvisionalTreeGate1,
  attachAnchorToProvisionalTree,
  commitProvisionalTreeGate2,
  searchClusterReferences,
} from '../api/provisionalTreeApi';
import SubmitterProvenanceBadge from './SubmitterProvenanceBadge';
import ProvisionalTreeEditorModal from './ProvisionalTreeEditorModal';

const STATUS_BADGES = {
  DRAFT: { text: 'Bản nháp', cls: 'bg-slate-100 text-slate-700' },
  SUBMITTED_GATE1: { text: 'Chờ Cửa 1 thẩm định', cls: 'bg-blue-100 text-blue-800' },
  VERIFIED_CLUSTER: { text: 'Đã lưu Kho Dự bị (Chờ EP)', cls: 'bg-teal-100 text-teal-800' },
  READY_FOR_GATE2: { text: 'Đã chốt Solid Box • Chờ Cửa 2', cls: 'bg-amber-100 text-amber-900' },
  MERGED: { text: 'Đã hợp nhất Cây Chính', cls: 'bg-emerald-100 text-emerald-800' },
  REJECTED: { text: 'Từ chối', cls: 'bg-rose-100 text-rose-800' },
};

export default function ProvisionalClusterPanel({ isAdminView = false }) {
  const [clusters, setClusters] = useState([]);
  const [loading, setLoading] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [anchorQuery, setAnchorQuery] = useState('');
  const [anchorCandidates, setAnchorCandidates] = useState([]);
  const [selectedAnchorByTree, setSelectedAnchorByTree] = useState({});
  const [reviewNoteByTree, setReviewNoteByTree] = useState({});
  const [feedback, setFeedback] = useState('');
  const [editingTreeId, setEditingTreeId] = useState(null);

  const loadClusters = async () => {
    setLoading(true);
    try {
      const items = await listProvisionalTrees();
      setClusters(Array.isArray(items) ? items : []);
    } catch (err) {
      setFeedback(err?.response?.data?.message || err.message || 'Không tải được danh sách cụm dự bị.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClusters();
  }, []);

  const handleCreateCluster = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      await createProvisionalTree({ title: newTitle.trim() });
      setNewTitle('');
      setFeedback('Đã tạo cụm phả hệ dự bị mới trong kho.');
      await loadClusters();
    } catch (err) {
      setFeedback(err?.response?.data?.message || err.message || 'Lỗi tạo cụm dự bị.');
    }
  };

  const handleSearchAnchor = async (q) => {
    setAnchorQuery(q);
    if (!q.trim()) {
      setAnchorCandidates([]);
      return;
    }
    try {
      const res = await searchClusterReferences(q);
      setAnchorCandidates(res.main_members || []);
    } catch {
      setAnchorCandidates([]);
    }
  };

  const handleGate1Verify = async (treeId) => {
    try {
      await verifyProvisionalTreeGate1(treeId, {
        review_note: reviewNoteByTree[treeId] || 'Cửa 1 xác nhận tư liệu cụm hợp lệ, lưu kho chờ điểm nối EP.',
      });
      setFeedback('Cửa 1 đã xác nhận lưu kho VERIFIED_CLUSTER (không đẩy sang Cửa 2).');
      await loadClusters();
    } catch (err) {
      setFeedback(err?.response?.data?.message || err.message);
    }
  };

  const handleAttachAnchor = async (treeId) => {
    const anchorId = selectedAnchorByTree[treeId];
    if (!anchorId) {
      setFeedback('Vui lòng chọn thành viên điểm neo (Solid Box) trên Cây Chính trước.');
      return;
    }
    try {
      await attachAnchorToProvisionalTree(treeId, {
        resolved_anchor_member_id: anchorId,
        note: reviewNoteByTree[treeId] || 'Chốt điểm neo Solid Box đẩy lên Cửa 2.',
      });
      setFeedback('Đã chốt Solid Box và chuyển cụm sang hàng đợi Cửa 2 (READY_FOR_GATE2).');
      await loadClusters();
    } catch (err) {
      setFeedback(err?.response?.data?.message || err.message);
    }
  };

  const handleGate2Commit = async (treeId) => {
    try {
      const res = await commitProvisionalTreeGate2(treeId, {
        review_note: reviewNoteByTree[treeId] || 'Cửa 2 phê duyệt và ghi sổ hợp nhất vào Cây Chính.',
      });
      setFeedback(
        `Cửa 2 đã ghi sổ thành công ${res?.materialized_members_count || 0} thành viên và ${res?.created_parentages_count || 0} quan hệ vào Cây Chính.`
      );
      await loadClusters();
    } catch (err) {
      setFeedback(err?.response?.data?.message || err.message);
    }
  };

  return (
    <section className="mt-6 rounded-xl border border-amber-200 bg-amber-50/40 p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 pb-3">
        <div>
          <h3 className="text-base font-bold text-amber-950">
            Kho Cụm Phả Hệ Dự Bị (UN_EP / Multi-Cluster Provisional Trees)
          </h3>
          <p className="text-xs text-amber-800">
            Lưu trữ cô lập các cụm chưa rõ điểm nối lên Thủy tổ; chỉ đẩy sang Cửa 2 khi đã chốt Solid Box.
          </p>
        </div>
        <button
          type="button"
          onClick={loadClusters}
          className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
        >
          Làm mới danh sách
        </button>
      </div>

      {feedback && (
        <div className="mt-3 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs text-slate-800">
          {feedback}
        </div>
      )}

      {!isAdminView && (
        <form onSubmit={handleCreateCluster} className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Nhập tên cụm dự bị mới (VD: Nhánh cụ Đồ Chiểu - Chưa rõ nối đời 4)..."
            className="flex-1 min-w-[240px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800"
          >
            + Tạo cụm dự bị
          </button>
        </form>
      )}

      <div className="mt-4 space-y-3">
        {loading ? (
          <p className="text-xs text-slate-500">Đang tải dữ liệu kho cụm dự bị...</p>
        ) : clusters.length === 0 ? (
          <p className="text-xs text-slate-500">Chưa có cụm phả hệ dự bị nào trong kho.</p>
        ) : (
          clusters.map((tree) => {
            const badge = STATUS_BADGES[tree.status] || { text: tree.status, cls: 'bg-slate-100 text-slate-700' };
            return (
              <div key={tree.id} className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-amber-800">{tree.code}</span>
                      <span className="font-semibold text-slate-900">{tree.title}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.cls}`}>
                        {badge.text}
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <SubmitterProvenanceBadge
                        source={tree.source}
                        submitterName={tree.createdByMember?.full_name || tree.createdByUser?.name}
                      />
                    </div>
                  </div>
                  <div className="text-xs text-slate-600">
                    Số nút trong cụm: <strong>{tree._count?.nodes ?? 0}</strong>
                    <button
                      type="button"
                      onClick={() => setEditingTreeId(tree.id)}
                      className="ml-2 rounded border border-amber-400 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      {isAdminView ? 'Xem chi tiết nút' : 'Biên tập nút & Nộp Cửa 1'}
                    </button>
                  </div>
                </div>

                {tree.resolvedAnchor && (
                  <div className="mt-2 rounded bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-900">
                    Điểm neo Solid Box đã chốt: <strong>{tree.resolvedAnchor.full_name}</strong> (Đời {tree.resolvedAnchor.generation})
                  </div>
                )}

                {isAdminView && tree.status !== 'MERGED' && (
                  <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={reviewNoteByTree[tree.id] || ''}
                        onChange={(e) =>
                          setReviewNoteByTree((prev) => ({ ...prev, [tree.id]: e.target.value }))
                        }
                        placeholder="Ghi chú thẩm định Cửa 1 / Cửa 2..."
                        className="flex-1 min-w-[200px] rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                      />

                      {['SUBMITTED_GATE1', 'DRAFT'].includes(tree.status) && (
                        <button
                          type="button"
                          onClick={() => handleGate1Verify(tree.id)}
                          className="rounded bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                        >
                          Cửa 1: Xác nhận lưu Kho Dự Bị (VERIFIED_CLUSTER)
                        </button>
                      )}
                    </div>

                    {['VERIFIED_CLUSTER', 'SUBMITTED_GATE1'].includes(tree.status) && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={anchorQuery}
                          onChange={(e) => handleSearchAnchor(e.target.value)}
                          placeholder="Tìm thành viên Cây Chính làm Solid Box..."
                          className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                        />
                        <select
                          value={selectedAnchorByTree[tree.id] || ''}
                          onChange={(e) =>
                            setSelectedAnchorByTree((prev) => ({ ...prev, [tree.id]: e.target.value }))
                          }
                          className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                        >
                          <option value="">-- Chọn Solid Box --</option>
                          {anchorCandidates.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.full_name} (Đời {m.generation})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleAttachAnchor(tree.id)}
                          className="rounded bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                        >
                          Chốt Solid Box & Đẩy Cửa 2
                        </button>
                      </div>
                    )}

                    {tree.status === 'READY_FOR_GATE2' && (
                      <div>
                        <button
                          type="button"
                          onClick={() => handleGate2Commit(tree.id)}
                          className="rounded bg-emerald-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                        >
                          Cửa 2: Phê duyệt & Ghi sổ vào Cây Chính
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    {editingTreeId && (
        <ProvisionalTreeEditorModal
          treeId={editingTreeId}
          onClose={() => setEditingTreeId(null)}
          onSaved={loadClusters}
        />
      )}
    </section>
  );
}
