/**
 * PATH       : src/pages/AdminMemberDetailPage.jsx
 * DESCRIPTION:
 * - Trang chi tiết thành viên `/admin/members/:id`.
 * - Hiển thị khối "Liên kết tài khoản" và modal "Gỡ liên kết tài khoản" (POST /members/:id/unlink-user).
 * - Phát tín hiệu BroadcastChannel ('nop-dedup-sync') sau khi gỡ thành công.
 * - Hỗ trợ nút "Quay lại duyệt hồ sơ" theo query `?returnTo=...`.
 */

import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Link2Off, UserCheck } from 'lucide-react';
import { apiClient } from '../lib/apiClient';

const MIN_REASON_LEN = 15;

export default function AdminMemberDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get('returnTo') || '';

  const [member, setMember] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [unlinkedSuccess, setUnlinkedSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const res = await apiClient.get(`/members/${encodeURIComponent(id)}`);
        if (!active) return;
        setMember(res?.data?.data || res?.data || null);
      } catch (err) {
        if (!active) return;
        setLoadError(
          err?.response?.data?.message || err?.message || 'Không tải được thông tin thành viên.'
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    if (id) load();
    return () => {
      active = false;
    };
  }, [id]);

  const trimmedReason = reason.trim();
  const isReasonValid = trimmedReason.length >= MIN_REASON_LEN;

  const handleUnlinkUser = async () => {
    if (!isReasonValid) {
      setActionError(`Lý do gỡ liên kết bắt buộc phải có ít nhất ${MIN_REASON_LEN} ký tự.`);
      return;
    }
    setSubmitting(true);
    setActionError('');
    try {
      await apiClient.post(`/members/${encodeURIComponent(id)}/unlink-user`, {
        reason: trimmedReason,
      });
      setUnlinkedSuccess(true);
      setModalOpen(false);
      setReason('');
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('nop-dedup-sync');
        ch.postMessage({ type: 'USER_UNLINKED', memberId: id, returnTo });
        ch.close();
      }
    } catch (err) {
      setActionError(
        err?.response?.data?.message || err?.message || 'Không thể gỡ liên kết tài khoản.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => (returnTo ? navigate(returnTo) : navigate(-1))}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-[14px] font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại
        </button>
        {returnTo && unlinkedSuccess && (
          <button
            type="button"
            onClick={() => navigate(returnTo)}
            className="rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2 text-[14px] font-bold text-white cursor-pointer"
          >
            Quay lại duyệt hồ sơ
          </button>
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600">
          Đang tải hồ sơ thành viên...
        </div>
      ) : loadError ? (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-5 text-rose-900 font-semibold">
          {loadError}
        </div>
      ) : (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
            <h1 className="text-[22px] font-extrabold text-slate-900">
              {member?.full_name || 'Thành viên'}
            </h1>
            <p className="text-[14px] text-slate-600">
              Mã thành viên: <strong className="font-mono">{member?.id || id}</strong>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-[14px]">
              <div>
                <span className="text-slate-500">Giới tính: </span>
                <strong className="text-slate-900">{member?.gender || 'Chưa rõ'}</strong>
              </div>
              <div>
                <span className="text-slate-500">Năm sinh: </span>
                <strong className="text-slate-900">{member?.birth_year || 'Chưa ghi nhận'}</strong>
              </div>
              <div>
                <span className="text-slate-500">Đời thứ: </span>
                <strong className="text-slate-900">{member?.generation ?? 'Chưa rõ'}</strong>
              </div>
              <div>
                <span className="text-slate-500">Email: </span>
                <strong className="text-slate-900">{member?.email || 'Chưa có'}</strong>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-blue-700" />
              <h2 className="text-[18px] font-extrabold text-slate-900">
                Liên kết tài khoản
              </h2>
            </div>

            {unlinkedSuccess ? (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-[14px] font-semibold text-emerald-950">
                Đã gỡ liên kết tài khoản thành công. Thành viên hiện ở trạng thái: <strong>Chưa gắn tài khoản</strong>.
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-[14px] text-slate-600">
                  Nếu hồ sơ này bị gắn nhầm tài khoản người dùng (gây Hard Block khi gộp hồ sơ trùng), Quản trị viên có thể gỡ liên kết tại đây.
                </p>
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border-2 border-rose-300 bg-rose-50 hover:bg-rose-100 px-4 py-2.5 text-[14px] font-bold text-rose-800 cursor-pointer"
                >
                  <Link2Off className="w-4 h-4" />
                  Gỡ liên kết tài khoản
                </button>
              </div>
            )}
          </section>
        </>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <h3 className="text-[18px] font-extrabold text-slate-900">
              Xác nhận gỡ liên kết tài khoản
            </h3>
            <p className="text-[14px] text-slate-600">
              Người dùng sẽ mất quyền truy cập hồ sơ thành viên này ngay lập tức. Lưu ý: thao tác này không hoàn tác tự động.
            </p>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={`Nhập lý do gỡ liên kết (tối thiểu ${MIN_REASON_LEN} ký tự)...`}
              className="w-full rounded-xl border-2 border-slate-300 focus:border-rose-600 focus:outline-none p-3 text-[14px]"
            />
            <div className="text-[12px] font-semibold text-slate-500">
              {trimmedReason.length}/{MIN_REASON_LEN} ký tự
            </div>
            {actionError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-[13px] font-semibold text-rose-800">
                {actionError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setActionError('');
                }}
                className="rounded-xl border border-slate-300 px-4 py-2 text-[14px] font-bold text-slate-700 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={!isReasonValid || submitting}
                onClick={handleUnlinkUser}
                className={`rounded-xl px-4 py-2 text-[14px] font-bold text-white ${
                  isReasonValid && !submitting
                    ? 'bg-rose-600 hover:bg-rose-700 cursor-pointer'
                    : 'bg-slate-300 cursor-not-allowed'
                }`}
              >
                {submitting ? 'Đang gỡ...' : 'Xác nhận gỡ'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
