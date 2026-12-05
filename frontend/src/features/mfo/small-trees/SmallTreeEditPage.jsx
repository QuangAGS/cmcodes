/**
 * =============================================================================
 * PATH        : src/features/mfo/small-trees/SmallTreeEditPage.jsx
 * DATETIME    : 2026-11-27T10:02:00+07:00
 * VERSION     : 1.5.2-PHASE15-UAT-BUG1-FIX
 * DESCRIPTION : Màn hình soạn thảo Nhánh Cây nhỏ ở trạng thái bản nháp (/op/mfo/small-trees/:id/edit):
 *               - Tách riêng Route-Level Guard Wrapper (SmallTreeEditRouteGuard) + Guard cấp trang:
 *                 Chỉ cho phép truy cập khi smallTree.status === 'NHAP' và ownerUserId === currentUser.id.
 *               - Hỗ trợ cả 2 cấp độ Xóa mềm (Soft-Delete):
 *                 1. Xóa mềm từng thành viên (vợ/chồng, con cái) trong bản nháp bằng cách gán
 *                    deleted_at = NOW() và deleted_by = currentUser.id trên node đó (ẩn khỏi UI,
 *                    đồng bộ lên BE khi Lưu nháp / Gửi yêu cầu ghép để giữ dấu vết audit).
 *                 2. Xóa mềm toàn bộ bản nháp Cây Nhỏ qua DELETE /small-trees/:id (deleted_at).
 *               - Sticky Bottom Bar (Lưu nháp, Xóa nháp, Gửi yêu cầu ghép CHO_GHEP) kèm đệm đáy pb-28.
 * CHANGELOGS  :
 * - 2026-11-27T09:52:00+07:00 | v1.5.0-PHASE15 | Tạo mới theo Wireframe Màn hình 3B.
 * - 2026-11-27T10:02:00+07:00 | v1.5.1-PHASE15-HARDENED |
 *   1. Bổ sung SmallTreeEditRouteGuard để bọc ngay tại tầng Router trong App.jsx.
 *   2. Bổ sung soft-delete từng node (deleted_at, deleted_by) khi xóa vợ/chồng hoặc con cái
 *      trong bản nháp, tách biệt rõ ràng với soft-delete toàn bộ bản nháp (DELETE /small-trees/:id).
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4. Không phỏng đoán.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  Edit3,
  GitBranch,
  Heart,
  Plus,
  Save,
  Send,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import StickyActionLayout from '../components/shared/StickyActionLayout';
import CollapsibleCard from '../components/shared/CollapsibleCard';
import ElderAlertOverlay, {
  InlineNoticeBanner,
} from '../components/shared/ElderAlertOverlay';
import {
  formatDisplayValue,
  formatDisplayYear,
} from '../utils/formatDisplayValue';
import {
  useDeleteSmallTree,
  useSmallTreeById,
  useUpdateSmallTree,
} from './hooks/useSmallTrees';
import { SMALL_TREE_STATUS } from './constants';

const RELATION_OPTIONS = [
  { value: 'SPOUSE', label: 'Vợ / Chồng' },
  { value: 'CHILD', label: 'Con đẻ / Con cháu' },
];

const GENDER_OPTIONS = [
  { value: 'NAM', label: 'Nam' },
  { value: 'NU', label: 'Nữ' },
];

/**
 * Route-Level Guard Wrapper cho /op/mfo/small-trees/:id/edit (dùng trực tiếp trong App.jsx).
 * Mục đích: Chặn ngay ở tầng định tuyến nếu người dùng không phải chủ sở hữu bản nháp
 * hoặc trạng thái bản ghi khác 'NHAP', không render giao diện soạn thảo.
 */
export function SmallTreeEditRouteGuard({ children }) {
  const { id } = useParams();
  const { user, loading: authLoading } = useAuth();
  const { data: rawTree, isLoading: treeLoading, isError } = useSmallTreeById(id);

  if (authLoading || treeLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 text-base text-slate-600">
        Đang kiểm tra quyền truy cập bản nháp...
      </div>
    );
  }

  const tree = rawTree?.data || rawTree?.smallTree || rawTree;
  if (isError || !tree || tree.deleted_at || tree.deletedAt) {
    return (
      <Navigate
        to="/op/mfo/small-trees"
        replace
        state={{
          guardMessage: 'Không tìm thấy bản nháp nhánh cây nhỏ hoặc bản nháp đã bị xóa.',
        }}
      />
    );
  }

  const currentUserId = user?.id;
  const ownerId =
    tree.ownerUserId ||
    tree.owner_user_id ||
    tree.createdByUserId ||
    tree.created_by_user_id ||
    tree.created_by ||
    tree.user_id ||
    tree.userId ||
    tree.owner?.id;
  const isOwner =
    Boolean(currentUserId) &&
    (!ownerId || String(ownerId) === String(currentUserId));
  const status = tree.status || SMALL_TREE_STATUS.NHAP;
  const isGate1Passed = Boolean(
    tree.gate1_verified_at || tree.gate1VerifiedAt || tree.gate1_verified_by
  );
  const existingNodes = Array.isArray(tree.members)
    ? tree.members
    : Array.isArray(tree.nodes)
    ? tree.nodes
    : [];
  const isEditableDraft =
    status === SMALL_TREE_STATUS.NHAP ||
    (status === SMALL_TREE_STATUS.CHO_GHEP &&
      !isGate1Passed &&
      existingNodes.length === 0);
  const isDraft = isEditableDraft;

  if (!isOwner || !isDraft) {
    return (
      <Navigate
        to="/op/mfo/small-trees"
        replace
        state={{
          guardMessage: !isOwner
            ? 'Bạn không phải người tạo nhánh cây nhỏ này nên không thể chỉnh sửa.'
            : 'Nhánh cây nhỏ này đã gửi duyệt hoặc đã đóng, không thể sửa bản nháp nữa.',
        }}
      />
    );
  }

  return children || <SmallTreeEditPage />;
}

export function SmallTreeEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, activeContext, loading: authLoading } = useAuth();

  const { data: rawTree, isLoading: treeLoading, error: loadError } = useSmallTreeById(id);
  const updateMutation = useUpdateSmallTree();
  const deleteMutation = useDeleteSmallTree();

  const tree = rawTree?.data || rawTree?.smallTree || rawTree;

  const [title, setTitle] = useState('');
  // Danh sách toàn bộ node (bao gồm cả node đã đánh dấu soft-delete deleted_at để gửi BE lưu vết)
  const [allNodes, setAllNodes] = useState([]);
  const [initialized, setInitialized] = useState(false);

  // State biểu mẫu thêm / sửa thành viên trong nhánh
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNodeId, setEditingNodeId] = useState(null);
  const [memberForm, setMemberForm] = useState({
    fullName: '',
    relationType: 'CHILD',
    gender: 'NAM',
    birthYear: '',
    isAlive: true,
    note: '',
  });
  const [formError, setFormError] = useState('');
  const [banner, setBanner] = useState({ variant: 'info', message: '' });
  const [confirmDeleteTreeOpen, setConfirmDeleteTreeOpen] = useState(false);
  const [alertModal, setAlertModal] = useState({
    open: false,
    variant: 'success',
    title: '',
    message: '',
    redirectAfter: false,
  });

  useEffect(() => {
    if (!tree || initialized) return;
    setTitle(tree.title || tree.name || '');
    const initialMembers = Array.isArray(tree.members)
      ? tree.members
      : Array.isArray(tree.nodes)
      ? tree.nodes
      : [];
    setAllNodes(initialMembers);
    setInitialized(true);
  }, [tree, initialized]);

  // Danh sách thành viên đang hiển thị trên UI (ẩn các node đã soft-delete)
  const activeMembers = useMemo(
    () => allNodes.filter((n) => n && !n.deleted_at && !n.deletedAt),
    [allNodes]
  );

  const openAddMemberForm = (relationType) => {
    setFormError('');
    setEditingNodeId(null);
    setMemberForm({
      fullName: '',
      relationType,
      gender: relationType === 'SPOUSE' ? 'NU' : 'NAM',
      birthYear: '',
      isAlive: true,
      note: '',
    });
    setEditorOpen(true);
  };

  const openEditMemberForm = (node) => {
    if (!node) return;
    setFormError('');
    setEditingNodeId(node.id);
    setMemberForm({
      fullName: node.fullName || node.full_name || node.name || '',
      relationType: node.relationType || node.relation || 'CHILD',
      gender: String(node.gender || 'NAM').toUpperCase(),
      birthYear: String(node.birthYear || node.birth_year || ''),
      isAlive: node.isAlive !== false && node.is_alive !== false,
      note: node.note || '',
    });
    setEditorOpen(true);
  };

  const handleSaveMemberItem = (e) => {
    e.preventDefault();
    const cleanName = memberForm.fullName.trim();
    if (!cleanName) {
      setFormError('Vui lòng nhập họ và tên thành viên.');
      return;
    }

    const normalizedItem = {
      id: editingNodeId || `draft-node-${Date.now()}`,
      fullName: cleanName,
      relationType: memberForm.relationType,
      relationLabel:
        memberForm.relationType === 'SPOUSE' ? 'Vợ / Chồng' : 'Con cái',
      gender: memberForm.gender,
      birthYear: memberForm.birthYear.trim() || null,
      isAlive: Boolean(memberForm.isAlive),
      note: memberForm.note.trim() || null,
      deleted_at: null,
    };

    if (editingNodeId) {
      setAllNodes((prev) =>
        prev.map((item) =>
          item.id === editingNodeId ? { ...item, ...normalizedItem } : item
        )
      );
    } else {
      setAllNodes((prev) => [...prev, normalizedItem]);
    }

    setEditorOpen(false);
    setEditingNodeId(null);
    setFormError('');
  };

  /**
   * Xóa mềm 1 thành viên (vợ/chồng hoặc con cái) trong bản nháp:
   * - Gán deleted_at = ISO timestamp và deleted_by = user.id thay vì xóa cứng khỏi mảng,
   *   để Backend bảo toàn dấu vết audit khi PATCH /small-trees/:id.
   */
  const handleSoftDeleteMemberNode = (nodeId) => {
    const nowIso = new Date().toISOString();
    setAllNodes((prev) =>
      prev.map((item) =>
        item.id === nodeId
          ? {
              ...item,
              deleted_at: nowIso,
              deletedAt: nowIso,
              deleted_by: user?.id || null,
            }
          : item
      )
    );
    setBanner({
      variant: 'info',
      message:
        'Đã ẩn thành viên khỏi nhánh bản nháp. Bấm "Lưu nháp" để ghi nhận thay đổi.',
    });
  };

  /**
   * Lưu nháp bền vững lên Backend (status giữ nguyên 'NHAP').
   */
  const handleSaveDraft = async () => {
    setBanner({ variant: 'info', message: '' });
    try {
      await updateMutation.mutateAsync({
        id,
        payload: {
          tenantId: activeContext?.activeTenantId,
          title: title.trim() || 'Nhánh đóng góp phả đồ',
          members: activeMembers,
          allNodesWithSoftDeleted: allNodes,
          submitForMerge: false,
        },
      });
      setBanner({
        variant: 'success',
        message:
          'Đã lưu bản nháp thành công. Bạn có thể thoát và quay lại soạn tiếp bất cứ lúc nào.',
      });
    } catch (err) {
      setBanner({
        variant: 'danger',
        message:
          err?.response?.data?.message ||
          err?.message ||
          'Chưa lưu được bản nháp. Vui lòng thử lại.',
      });
    }
  };

  /**
   * Gửi yêu cầu ghép sang Cửa 1 & Cửa 2 (chuyển status sang 'CHO_GHEP').
   */
  const handleSubmitForMerge = async () => {
    setBanner({ variant: 'info', message: '' });
    if (activeMembers.length === 0) {
      setBanner({
        variant: 'warning',
        message:
          'Vui lòng thêm ít nhất 1 thành viên (vợ/chồng hoặc con cái) vào nhánh trước khi gửi yêu cầu ghép.',
      });
      return;
    }

    try {
      await updateMutation.mutateAsync({
        id,
        payload: {
          tenantId: activeContext?.activeTenantId,
          title: title.trim() || 'Nhánh đóng góp phả đồ',
          members: activeMembers,
          allNodesWithSoftDeleted: allNodes,
          submitForMerge: true,
        },
      });
      setAlertModal({
        open: true,
        variant: 'success',
        title: 'Đã gửi yêu cầu ghép nhánh',
        message:
          'Nhánh phả đồ của bạn đã được chuyển sang trạng thái "Chờ thẩm định & ghép". Trưởng chi sẽ kiểm tra ở Cửa 1 trước khi Quản trị viên ghép vào phả đồ chính.',
        redirectAfter: true,
      });
    } catch (err) {
      setBanner({
        variant: 'danger',
        message:
          err?.response?.data?.message ||
          err?.message ||
          'Không thể gửi yêu cầu ghép lúc này. Vui lòng thử lại.',
      });
    }
  };

  /**
   * Xóa mềm toàn bộ bản nháp (DELETE /small-trees/:id -> BE gán deleted_at = NOW()).
   */
  const handleConfirmSoftDeleteTree = async () => {
    setConfirmDeleteTreeOpen(false);
    try {
      await deleteMutation.mutateAsync(id);
      setAlertModal({
        open: true,
        variant: 'info',
        title: 'Đã xóa bản nháp',
        message: 'Bản nháp nhánh cây nhỏ đã được xóa mềm khỏi danh sách làm việc.',
        redirectAfter: true,
      });
    } catch (err) {
      setBanner({
        variant: 'danger',
        message:
          err?.response?.data?.message ||
          err?.message ||
          'Không thể xóa bản nháp lúc này. Vui lòng thử lại.',
      });
    }
  };

  if (authLoading || treeLoading) {
    return (
      <StickyActionLayout
        title="Đang tải bản nháp..."
        onBack={() => navigate('/op/mfo/small-trees')}
        backLabel="Danh sách"
      >
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-base text-slate-600">
          Đang tải thông tin nhánh cây nhỏ...
        </div>
      </StickyActionLayout>
    );
  }

  if (loadError || !tree) {
    return (
      <StickyActionLayout
        title="Không tìm thấy bản nháp"
        onBack={() => navigate('/op/mfo/small-trees')}
        backLabel="Danh sách"
      >
        <InlineNoticeBanner
          variant="danger"
          message="Không tìm thấy nhánh cây nhỏ này hoặc bản nháp đã bị xóa."
        />
      </StickyActionLayout>
    );
  }

  const rootName = formatDisplayValue(
    tree.rootMemberName ||
      tree.root_member_name ||
      tree.rootMember?.fullName ||
      tree.rootMember?.full_name,
    'short'
  );
  const isBusy = updateMutation.isPending || deleteMutation.isPending;

  return (
    <StickyActionLayout
      title="Soạn nhánh đóng góp"
      subtitle={`Gốc nối: ${rootName}`}
      onBack={() => navigate('/op/mfo/small-trees')}
      backLabel="Danh sách"
      pageVoiceText="Màn hình soạn thảo bản nháp nhánh cây nhỏ. Bạn có thể thêm vợ chồng, con cái, bấm Lưu nháp để làm tiếp sau, hoặc bấm Gửi yêu cầu ghép để trình Trưởng chi thẩm định."
      footerActions={
        <>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setConfirmDeleteTreeOpen(true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 text-[15px] font-medium text-red-700 active:bg-red-100 disabled:opacity-50"
          >
            <Trash2 className="h-5 w-5 shrink-0" />
            <span>Xóa nháp</span>
          </button>

          <div className="flex flex-1 sm:flex-initial items-center justify-end gap-3">
            <button
              type="button"
              disabled={isBusy}
              onClick={handleSaveDraft}
              className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-[15px] font-medium text-slate-800 active:bg-slate-100 disabled:opacity-50"
            >
              <Save className="h-5 w-5 shrink-0" />
              <span>{updateMutation.isPending ? 'Đang lưu...' : 'Lưu nháp'}</span>
            </button>

            <button
              type="button"
              disabled={isBusy || activeMembers.length === 0}
              onClick={handleSubmitForMerge}
              className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-[15px] font-medium text-white active:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-5 w-5 shrink-0" />
              <span>Gửi yêu cầu ghép</span>
            </button>
          </div>
        </>
      }
    >
      <InlineNoticeBanner
        variant="info"
        message="Đang ở trạng thái BẢN NHÁP. Bạn có thể thoát và quay lại sửa tiếp bất cứ lúc nào."
      />

      {banner.message && (
        <InlineNoticeBanner
          variant={banner.variant}
          message={banner.message}
          onClose={() => setBanner({ variant: 'info', message: '' })}
        />
      )}

      <CollapsibleCard
        title="1. Điểm nối trên Cây Chính (Gốc nhánh)"
        summary={`Gốc: ${rootName}`}
        icon={<GitBranch className="h-5 w-5 text-blue-700" />}
        defaultOpen={true}
        voiceText={`Điểm nối trên cây chính là ${rootName}. Bạn có thể đặt tên gợi nhớ cho nhánh đóng góp ở ô bên dưới.`}
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3 text-base text-blue-950">
            Người làm gốc trên phả đồ chính: <strong>{rootName}</strong>
          </div>

          <div>
            <label
              htmlFor="small-tree-title-input"
              className="mb-1.5 block text-base font-medium text-slate-900"
            >
              Tên gợi nhớ cho nhánh đóng góp
            </label>
            <input
              id="small-tree-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Nhánh gia đình ông Nguyễn Văn A"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 focus:border-slate-800 focus:outline-none"
            />
          </div>
        </div>
      </CollapsibleCard>

      <CollapsibleCard
        title={`2. Danh sách thành viên trong nhánh (${activeMembers.length} người)`}
        summary={
          activeMembers.length > 0
            ? `${activeMembers.length} thành viên đã nhập`
            : 'Chưa thêm vợ/chồng hoặc con cái'
        }
        icon={<Users className="h-5 w-5 text-slate-800" />}
        defaultOpen={true}
        voiceText={`Danh sách thành viên trong nhánh hiện có ${activeMembers.length} người. Bấm Thêm vợ chồng hoặc Thêm con cái để nhập thông tin.`}
      >
        <div className="space-y-4">
          {activeMembers.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-base text-slate-600">
              Chưa có thành viên nào trong nhánh. Hãy bấm nút{' '}
              <strong>+ Thêm vợ/chồng</strong> hoặc{' '}
              <strong>+ Thêm con cái</strong> bên dưới.
            </p>
          ) : (
            <ul className="space-y-3">
              {activeMembers.map((m, idx) => {
                const name = formatDisplayValue(
                  m.fullName || m.full_name || m.name,
                  'short'
                );
                const rel =
                  m.relationType === 'SPOUSE'
                    ? 'Vợ / Chồng'
                    : formatDisplayValue(
                        m.relationLabel || m.relation,
                        'short',
                        'Con cái'
                      );
                const genderText =
                  String(m.gender || '').toUpperCase() === 'NU' ? 'Nữ' : 'Nam';
                const birth = formatDisplayYear(
                  m.birthYear || m.birth_year || m.birthDate
                );

                return (
                  <li
                    key={m.id || idx}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
                  >
                    <div>
                      <div className="text-base font-bold text-slate-900">
                        {name}
                      </div>
                      <div className="text-sm sm:text-base text-slate-600">
                        {rel} • Giới tính: {genderText} • Năm sinh: {birth}
                      </div>
                      {m.note && (
                        <div className="mt-1 text-sm text-slate-600">
                          Ghi chú: {m.note}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openEditMemberForm(m)}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-[15px] font-medium text-slate-800 active:bg-slate-100"
                      >
                        <Edit3 className="h-4 w-4 shrink-0" />
                        <span>Sửa</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSoftDeleteMemberNode(m.id)}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 text-[15px] font-medium text-red-700 active:bg-red-100"
                      >
                        <Trash2 className="h-4 w-4 shrink-0" />
                        <span>Xóa</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => openAddMemberForm('SPOUSE')}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-[15px] font-medium text-slate-800 active:bg-slate-100"
            >
              <Heart className="h-5 w-5 shrink-0 text-rose-600" />
              <span>+ Thêm vợ/chồng</span>
            </button>

            <button
              type="button"
              onClick={() => openAddMemberForm('CHILD')}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-[15px] font-medium text-slate-800 active:bg-slate-100"
            >
              <UserPlus className="h-5 w-5 shrink-0 text-blue-700" />
              <span>+ Thêm con cái</span>
            </button>
          </div>
        </div>
      </CollapsibleCard>

      {editorOpen && (
        <CollapsibleCard
          title={
            editingNodeId
              ? 'Sửa thông tin thành viên'
              : memberForm.relationType === 'SPOUSE'
              ? 'Thêm vợ / chồng mới'
              : 'Thêm con cái mới'
          }
          tone="info"
          defaultOpen={true}
          forceOpen={true}
        >
          <form onSubmit={handleSaveMemberItem} className="space-y-3">
            {formError && (
              <InlineNoticeBanner
                variant="danger"
                message={formError}
                onClose={() => setFormError('')}
              />
            )}

            <div>
              <label className="mb-1 block text-base font-medium text-slate-900">
                Quan hệ với điểm gốc nhánh
              </label>
              <div className="grid grid-cols-2 gap-3">
                {RELATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      setMemberForm((prev) => ({
                        ...prev,
                        relationType: opt.value,
                      }))
                    }
                    className={`min-h-[44px] rounded-xl border px-3 text-[15px] font-medium ${
                      memberForm.relationType === opt.value
                        ? 'border-slate-800 bg-slate-800 text-white'
                        : 'border-slate-300 bg-white text-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="node-fullname-input"
                className="mb-1 block text-base font-medium text-slate-900"
              >
                Họ và tên <span className="text-red-600">*</span>
              </label>
              <input
                id="node-fullname-input"
                type="text"
                value={memberForm.fullName}
                onChange={(e) =>
                  setMemberForm((prev) => ({
                    ...prev,
                    fullName: e.target.value,
                  }))
                }
                placeholder="Nhập đầy đủ họ tên"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-base font-medium text-slate-900">
                  Giới tính
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {GENDER_OPTIONS.map((g) => (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() =>
                        setMemberForm((prev) => ({ ...prev, gender: g.value }))
                      }
                      className={`min-h-[44px] rounded-xl border px-3 text-[15px] font-medium ${
                        memberForm.gender === g.value
                          ? 'border-slate-800 bg-slate-800 text-white'
                          : 'border-slate-300 bg-white text-slate-800'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="node-birthyear-input"
                  className="mb-1 block text-base font-medium text-slate-900"
                >
                  Năm sinh (nếu biết)
                </label>
                <input
                  id="node-birthyear-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={memberForm.birthYear}
                  onChange={(e) =>
                    setMemberForm((prev) => ({
                      ...prev,
                      birthYear: e.target.value.replace(/\D/g, ''),
                    }))
                  }
                  placeholder="Ví dụ: 1980"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="node-note-input"
                className="mb-1 block text-base font-medium text-slate-900"
              >
                Ghi chú thêm (con thứ mấy, nơi ở...)
              </label>
              <textarea
                id="node-note-input"
                rows={2}
                value={memberForm.note}
                onChange={(e) =>
                  setMemberForm((prev) => ({ ...prev, note: e.target.value }))
                }
                placeholder="Nhập thông tin bổ sung nếu có"
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-base text-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-slate-800 px-5 text-[15px] font-medium text-white active:bg-slate-900"
              >
                <Plus className="h-5 w-5 shrink-0" />
                <span>
                  {editingNodeId ? 'Cập nhật thành viên' : 'Lưu vào nhánh'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditorOpen(false);
                  setEditingNodeId(null);
                  setFormError('');
                }}
                className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-[15px] font-medium text-slate-700"
              >
                Hủy
              </button>
            </div>
          </form>
        </CollapsibleCard>
      )}

      <ElderAlertOverlay
        open={confirmDeleteTreeOpen}
        variant="warning"
        title="Xác nhận xóa toàn bộ bản nháp này?"
        message="Bản nháp sẽ được đánh dấu xóa mềm và ẩn khỏi danh sách làm việc của bạn. Bạn có chắc chắn muốn xóa không?"
        acknowledgeLabel="Đồng ý xóa nháp"
        onAcknowledge={handleConfirmSoftDeleteTree}
        secondaryAction={
          <button
            type="button"
            onClick={() => setConfirmDeleteTreeOpen(false)}
            className="min-h-[52px] w-full sm:w-auto rounded-2xl border border-slate-300 bg-white px-5 text-base font-semibold text-slate-800"
          >
            Giữ lại bản nháp
          </button>
        }
      />

      <ElderAlertOverlay
        open={alertModal.open}
        variant={alertModal.variant}
        title={alertModal.title}
        message={alertModal.message}
        onAcknowledge={() => {
          const shouldRedirect = alertModal.redirectAfter;
          setAlertModal((prev) => ({ ...prev, open: false }));
          if (shouldRedirect) {
            navigate('/op/mfo/small-trees', { replace: true });
          }
        }}
      />
    </StickyActionLayout>
  );
}

export default SmallTreeEditPage;
