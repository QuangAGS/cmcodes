/**
 * =============================================================================
 * PATH        : src/features/mfo/small-trees/CreateSmallTreeForm.jsx
 * DATETIME    : 2026-11-27T16:40:00+07:00
 * VERSION     : 1.5.0-PHASE15-UAT-BUG1-FIX
 * DESCRIPTION : Form tạo Cây Nhỏ (Small Tree) mới với tìm kiếm thành viên gốc trên sổ Họ:
 *               - Bảo toàn logic tìm kiếm searchMembers / unwrapMembers từ FE-02.
 *               - Khởi tạo bản ghi mới ở trạng thái NHAP (Bản nháp đang soạn) theo BPMN V1.4.
 *               - Sau khi tạo Gốc thành công, trích xuất ID bản nháp mới tạo và kích hoạt
 *                 điều hướng trực tiếp sang màn hình soạn thảo /op/mfo/small-trees/:id/edit
 *                 để người dùng thêm vợ/chồng, con cháu ngay lập tức (Fix UAT-Bug1).
 *               - Tuân thủ No Toast Policy: Dùng InlineNoticeBanner thay cho sonner toast.
 * CHANGELOGS  :
 * - 2026-11-26T17:10:00+07:00 | v1.2.0-FE02-SEARCH | Khởi tạo form tạo cây nhỏ FE-02.
 * - 2026-11-27T16:40:00+07:00 | v1.5.0-PHASE15-UAT-BUG1-FIX | Khởi tạo ở trạng thái NHAP,
 *   trả về createdId qua onCreated(result, createdId) để chuyển thẳng sang SmallTreeEditPage,
 *   và chuẩn hóa vùng chạm >= 44px + InlineNoticeBanner.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4. Bảo toàn props { tenantId, ownerUserId, onCreated }.
 */

import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Edit3, GitBranch, Plus } from 'lucide-react';
import { useCreateSmallTree } from './hooks/useSmallTrees';
import { searchMembers, unwrapMembers } from '../../member/api/memberSearchApi';
import { InlineNoticeBanner } from '../components/shared/ElderAlertOverlay';
import { SMALL_TREE_STATUS } from './constants';

/**
 * Trích xuất an toàn ID của Cây Nhỏ vừa tạo từ nhiều cấu trúc response API khác nhau.
 * Mục đích: Đảm bảo luôn lấy được ID để điều hướng sang /op/mfo/small-trees/:id/edit.
 */
function extractCreatedTreeId(res) {
  if (!res || typeof res !== 'object') return null;
  return (
    res.id ||
    res._id ||
    res.smallTreeId ||
    res.small_tree_id ||
    res.data?.id ||
    res.data?._id ||
    res.smallTree?.id ||
    res.small_tree?.id ||
    null
  );
}

export function CreateSmallTreeForm({
  tenantId,
  ownerUserId,
  onCreated,
  autoNavigateToEdit = true,
}) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [searching, setSearching] = useState(false);
  const [banner, setBanner] = useState({ variant: 'info', message: '' });
  const [lastCreatedTree, setLastCreatedTree] = useState(null);

  const createMutation = useCreateSmallTree();
  const timerRef = useRef(null);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    timerRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchMembers({ q: q.trim(), limit: 10 });
        setResults(unwrapMembers(res));
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timerRef.current);
  }, [q]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBanner({ variant: 'info', message: '' });

    const rootMemberId = selected?.id;
    if (!rootMemberId) {
      setBanner({
        variant: 'warning',
        message: 'Vui lòng gõ tên và chọn một thành viên gốc trên sổ Họ từ danh sách gợi ý.',
      });
      return;
    }
    if (!tenantId || !ownerUserId) {
      setBanner({
        variant: 'danger',
        message: 'Thiếu thông tin dòng họ hoặc tài khoản người dùng. Vui lòng tải lại trang.',
      });
      return;
    }

    const rootDisplayName =
      selected.full_name || selected.fullName || selected.name || 'Thành viên gốc';

    try {
      const result = await createMutation.mutateAsync({
        tenantId,
        ownerUserId,
        rootMemberId,
        rootMemberName: rootDisplayName,
        title: `Nhánh ${rootDisplayName}`,
        status: SMALL_TREE_STATUS.NHAP,
      });

      const createdId = extractCreatedTreeId(result);
      setQ('');
      setSelected(null);
      setResults([]);

      if (createdId) {
        setLastCreatedTree({ id: createdId, rootName: rootDisplayName });
      }

      onCreated?.(result, createdId);

      // [UAT-Bug1 Fix] Tự động chuyển thẳng sang màn hình soạn thảo thêm vợ/chồng, con cháu
      if (autoNavigateToEdit && createdId) {
        navigate(`/op/mfo/small-trees/${createdId}/edit`);
        return;
      }

      setBanner({
        variant: 'success',
        message: `Đã khởi tạo gốc nhánh "${rootDisplayName}". Hãy bấm nút bên dưới để thêm vợ/chồng và con cháu.`,
      });
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể tạo gốc cây nhỏ lúc này. Vui lòng thử lại.';
      setBanner({ variant: 'danger', message: msg });
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="flex items-center gap-2">
        <GitBranch className="h-5 w-5 text-emerald-700 shrink-0" />
        <h3 className="text-base sm:text-lg font-bold text-slate-900">
          Bước 1: Tạo gốc nhánh Cây nhỏ mới
        </h3>
      </div>

      <p className="text-sm sm:text-base text-slate-600">
        Chọn một người đã có trên phả đồ chính làm điểm nối gốc, sau đó hệ
        thống sẽ mở trang soạn thảo để bạn thêm vợ/chồng và con cái.
      </p>

      {banner.message && (
        <InlineNoticeBanner
          variant={banner.variant}
          message={banner.message}
          onClose={() => setBanner({ variant: 'info', message: '' })}
          actionNode={
            lastCreatedTree?.id ? (
              <button
                type="button"
                onClick={() =>
                  navigate(`/op/mfo/small-trees/${lastCreatedTree.id}/edit`)
                }
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 text-[15px] font-semibold text-white active:bg-slate-900"
              >
                <Edit3 className="h-5 w-5 shrink-0" />
                <span>Soạn thêm vợ/chồng, con cháu ngay →</span>
              </button>
            ) : null
          }
        />
      )}

      <div>
        <label
          htmlFor="small-tree-root-search"
          className="mb-1.5 block text-base font-medium text-slate-900"
        >
          Thành viên gốc trên sổ Họ
        </label>
        <input
          id="small-tree-root-search"
          type="text"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSelected(null);
          }}
          placeholder="Gõ tối thiểu 2 ký tự để tìm tên trên sổ..."
          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 focus:border-slate-800 focus:outline-none"
        />
        {searching && (
          <p className="mt-1.5 text-sm text-slate-500">Đang tìm trên sổ Họ...</p>
        )}

        {results.length > 0 && !selected && (
          <ul className="mt-2 max-h-56 divide-y divide-slate-100 overflow-auto rounded-xl border border-slate-300 bg-white shadow-sm">
            {results.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(m);
                    setQ(m.full_name || m.name || m.id);
                    setResults([]);
                  }}
                  className="min-h-[44px] w-full px-3.5 py-2.5 text-left text-base text-slate-900 hover:bg-slate-50 active:bg-slate-100"
                >
                  <span className="font-semibold">
                    {m.full_name || m.name || m.id}
                  </span>
                  {m.birth_year ? (
                    <span className="text-slate-600"> (Sinh năm {m.birth_year})</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}

        {selected && (
          <p className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm sm:text-base font-medium text-emerald-900">
            Đã chọn điểm gốc:{' '}
            <strong>{selected.full_name || selected.name || selected.id}</strong>
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={createMutation.isPending || !selected}
        className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-slate-800 px-5 text-[15px] font-semibold text-white active:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Plus className="h-5 w-5 shrink-0" />
        <span>
          {createMutation.isPending
            ? 'Đang khởi tạo nhánh...'
            : 'Tạo gốc & Tiếp tục thêm thành viên →'}
        </span>
      </button>
    </form>
  );
}

export default CreateSmallTreeForm;
