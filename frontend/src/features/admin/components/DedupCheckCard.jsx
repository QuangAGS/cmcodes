/**
 * PATH       : src/features/admin/components/DedupCheckCard.jsx
 * DESCRIPTION:
 * - Card độc lập "Kiểm tra & Gộp hồ sơ trùng" theo Card Chuẩn SSOT (Smoke-bug2):
 *   1) Header chuẩn: Tiêu đề + Icon trạng thái + nút Nghe + nút Đóng lại/Mở ra.
 *   2) State kiểm soát hoàn thành: isComplete, subDecision ('CHECKED' | 'NEED_EXPLAIN'), subNote.
 *   3) Tích hợp nút "Hoàn tác gộp" (Unmerge) & lắng nghe BroadcastChannel ('nop-dedup-sync').
 */

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  RotateCcw,
  RefreshCw,
  Volume2,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import { useUnmerge } from '../../mfo/entity-resolution/hooks/useEntityResolution';
import AdminDoublePersonAnchorComparator from './AdminDoublePersonAnchorComparator.jsx';

const MIN_REASON_LEN = 15;

export default function DedupCheckCard({
  dedupCheck,
  dedupStatus = 'COMPLETED',
  mergedCanonicalMemberId = '',
  mergeLogId = '',
  unmergeExpiresAt = null,
  tenantId = '',
  applicant = null,
  onConfirmMergeMember,
  onOpenDpfDedup,
  onUnmergeSuccess,
  onSyncNeeded,
  onStatusChange,
}) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [subDecision, setSubDecision] = useState(null); // null | 'CHECKED' | 'NEED_EXPLAIN'
  const [subNote, setSubNote] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [syncBanner, setSyncBanner] = useState(false);
  const unmergeMutation = useUnmerge();

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const ch = new BroadcastChannel('nop-dedup-sync');
    ch.onmessage = (event) => {
      if (event?.data?.type === 'USER_UNLINKED') {
        setSyncBanner(true);
        if (typeof onSyncNeeded === 'function') onSyncNeeded(event.data);
      }
    };
    return () => ch.close();
  }, [onSyncNeeded]);

  const maxScore = Number(dedupCheck?.maxScore || 0);
  const candidates = Array.isArray(dedupCheck?.candidates) ? dedupCheck.candidates : [];
  const isMerged = Boolean(mergedCanonicalMemberId);
  const isComplete = isMerged || Boolean(subDecision);

  const canUnmerge =
    isMerged &&
    Boolean(mergeLogId) &&
    (!unmergeExpiresAt || new Date() <= new Date(unmergeExpiresAt));

  const trimmedReason = reason.trim();
  const isReasonValid = trimmedReason.length >= MIN_REASON_LEN;

  const handleToggleSubDecision = (next) => {
    const value = subDecision === next ? null : next;
    setSubDecision(value);
    if (value === 'CHECKED') {
      setIsExpanded(false);
    }
    if (typeof onStatusChange === 'function') {
      onStatusChange({ isComplete: isMerged || Boolean(value), decision: value, note: subNote });
    }
  };

  const handleSpeak = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(
        `Kiểm tra và Gộp hồ sơ trùng. Điểm kiểm tra đối chiếu trùng lặp: ${maxScore} điểm.`
      );
      utter.lang = 'vi-VN';
      window.speechSynthesis.speak(utter);
    }
  };

  const handleConfirmUnmerge = async () => {
    if (!isReasonValid) {
      setErrorMsg(`Lý do hoàn tác gộp bắt buộc phải có ít nhất ${MIN_REASON_LEN} ký tự.`);
      return;
    }
    setErrorMsg('');
    try {
      await unmergeMutation.mutateAsync({
        mergeLogId,
        reason: trimmedReason,
      });
      setModalOpen(false);
      setReason('');
      if (typeof onUnmergeSuccess === 'function') onUnmergeSuccess();
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.message || err?.message || 'Không thể hoàn tác gộp lúc này.'
      );
    }
  };

  const borderCls = isComplete ? 'border-emerald-400' : 'border-amber-300';
  const iconBoxCls = isComplete
    ? 'border-emerald-400 bg-emerald-50 text-emerald-700'
    : 'border-amber-400 bg-amber-50 text-amber-700';

  return (
    <section className={`rounded-2xl border-2 ${borderCls} bg-white shadow-sm overflow-hidden`}>
      <div className="p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[18px] font-extrabold text-slate-900 leading-snug">
            Kiểm tra &amp; Gộp hồ sơ trùng
          </h2>
          {dedupStatus === 'PENDING_SCORING' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[12px] font-bold text-amber-900 shrink-0">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              Đang đối chiếu...
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className={`w-10 h-10 rounded-xl border-2 ${iconBoxCls} flex items-center justify-center shrink-0`}>
            {isComplete ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : (
              <span className="block w-4 h-4 rounded-full border-2 border-dashed border-amber-600" />
            )}
          </div>
          <button
            type="button"
            onClick={handleSpeak}
            className="min-h-[42px] flex-1 rounded-xl border border-blue-200 bg-blue-50 active:bg-blue-100 text-blue-700 font-bold text-[15px] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Volume2 className="w-4 h-4 shrink-0" />
            <span>Nghe</span>
          </button>
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="min-h-[42px] flex-1 rounded-xl border border-slate-300 bg-white active:bg-slate-100 text-slate-800 font-bold text-[15px] flex items-center justify-center gap-1 cursor-pointer"
          >
            <span>{isExpanded ? 'Đóng lại' : 'Mở ra'}</span>
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="border-t border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
          {syncBanner && (
            <div className="rounded-xl border border-blue-300 bg-blue-50 px-3 py-2 text-[14px] font-semibold text-blue-900 flex items-center justify-between gap-2">
              <span>Liên kết tài khoản vừa được gỡ ở tab khác.</span>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="underline font-bold cursor-pointer"
              >
                Tải lại
              </button>
            </div>
          )}

          {isMerged ? (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 space-y-2.5">
              <p className="text-[14px] font-semibold text-emerald-950">
                Hồ sơ này đã được gộp vào bản ghi gốc{' '}
                <strong className="font-mono">{mergedCanonicalMemberId}</strong>.
              </p>
              {canUnmerge && (
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-400 bg-amber-50 hover:bg-amber-100 px-3.5 py-2 text-[14px] font-bold text-amber-950 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Hoàn tác gộp
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-rose-300 bg-rose-50/80 p-3.5 space-y-2.5">
              <div className="inline-flex rounded-full bg-rose-600 px-3 py-1 text-[12px] font-extrabold text-white uppercase tracking-wide">
                {maxScore >= 75
                  ? `Chấm điểm tự động: ${maxScore} điểm (Nghi trùng cao)`
                  : `Điểm Kiểm tra & Đối chiếu trùng lặp: ${maxScore} điểm`}
              </div>
              <p className="text-[15px] font-semibold text-rose-950 leading-snug">
                {candidates.length > 0
                  ? `Phát hiện ${candidates.length} hồ sơ nghi ngờ trùng trên Cây Chính. Admin cần mở DPF để soi kỹ đủ 10 chỉ tiêu trước khi quyết định gộp:`
                  : 'Nếu phát hiện người xin gia nhập bị trùng hồ sơ thành viên trên Cây Chính, hãy mở DPF để soi kỹ đủ 10 chỉ tiêu trước khi quyết định gộp:'}
              </p>
              {applicant ? (
                <AdminDoublePersonAnchorComparator
                  mode="DEDUP"
                  tenantId={tenantId}
                  declaredRole="SELF"
                  guestRelativeEntry={{
                    codeLabel: 'Đối chiếu trùng lặp • Người đăng ký',
                    samfValue: (() => {
                      const cm =
                        applicant?.caseMetadata && typeof applicant.caseMetadata === 'object'
                          ? applicant.caseMetadata
                          : {};
                      const rawReg =
                        cm.registration_profile && typeof cm.registration_profile === 'object'
                          ? cm.registration_profile
                          : applicant?.registration_profile && typeof applicant.registration_profile === 'object'
                            ? applicant.registration_profile
                            : {};
                      const appProfile =
                        rawReg.applicant && typeof rawReg.applicant === 'object'
                          ? rawReg.applicant
                          : {};
                      const snap =
                        applicant?.temp_snapshot && typeof applicant.temp_snapshot === 'object'
                          ? applicant.temp_snapshot
                          : {};
                      const merged = { ...applicant, ...rawReg, ...snap, ...appProfile };
                      return {
                        ...merged,
                        full_name: merged.full_name || merged.name || '',
                        gender: merged.gender || '',
                        birth_year: merged.birth_year || merged.birthYear || '',
                        death_year: merged.death_year || merged.deathYear || '',
                        birth_date: merged.birth_date || merged.birthDate || '',
                        birth_place: merged.birth_place || merged.hometown || '',
                        current_address: merged.current_address || merged.address || '',
                        is_alive: merged.is_alive !== false,
                        is_clan: merged.is_clan,
                        child_type: merged.child_type || '',
                        generation: merged.generation || '',
                        branch_name: merged.branch_name || '',
                      };
                    })(),
                  }}
                  resolutionStatus={
                    subDecision === 'CHECKED'
                      ? 'CONFIRMED_ANCHOR'
                      : subDecision === 'NEED_EXPLAIN'
                        ? 'NEED_EXPLAIN'
                        : 'PENDING_ADMIN_VERIFY'
                  }
                  anchorNote={subNote}
                  onConfirmAnchorMember={(member, note) => {
                    setSubDecision('CHECKED');
                    if (note) setSubNote(note);
                    if (typeof onConfirmMergeMember === 'function') {
                      onConfirmMergeMember(member, note);
                    } else if (typeof onOpenDpfDedup === 'function') {
                      onOpenDpfDedup(member);
                    }
                  }}
                  onRequestRevisionWithDraftNote={(note) => {
                    setSubDecision('NEED_EXPLAIN');
                    setSubNote(note || '');
                    if (typeof onStatusChange === 'function') {
                      onStatusChange({ isComplete: true, decision: 'NEED_EXPLAIN', note: note || '' });
                    }
                  }}
                  onDowngradeToAnc0={(note) => {
                    setSubDecision('CHECKED');
                    setSubNote(note || '');
                    if (typeof onStatusChange === 'function') {
                      onStatusChange({ isComplete: true, decision: 'CHECKED', note: note || '' });
                    }
                  }}
                />
              ) : (
                typeof onOpenDpfDedup === 'function' && (
                  <button
                    type="button"
                    onClick={() => onOpenDpfDedup()}
                    className="w-full min-h-[48px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-[15px] cursor-pointer"
                  >
                    Mở đối chiếu DPF (Soi kỹ 10 chỉ tiêu)
                  </button>
                )
              )}
            </div>
          )}

          {!isMerged && (
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleSubDecision('CHECKED')}
                  className={`min-h-[46px] px-2.5 rounded-xl border-2 font-bold text-[15px] flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    subDecision === 'CHECKED'
                      ? 'border-emerald-700 bg-emerald-700 text-white shadow-sm'
                      : 'border-slate-300 bg-white text-slate-800 active:bg-slate-100'
                  }`}
                >
                  <span>{subDecision === 'CHECKED' ? '✓ ' : ''}Đã kiểm tra</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleSubDecision('NEED_EXPLAIN')}
                  className={`min-h-[46px] px-2.5 rounded-xl border-2 font-bold text-[15px] flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    subDecision === 'NEED_EXPLAIN'
                      ? 'border-amber-600 bg-amber-600 text-white shadow-sm'
                      : 'border-slate-300 bg-white text-slate-800 active:bg-slate-100'
                  }`}
                >
                  <span>Cần giải trình</span>
                </button>
              </div>
              {subDecision === 'NEED_EXPLAIN' && (
                <textarea
                  rows={2}
                  value={subNote}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSubNote(val);
                    if (typeof onStatusChange === 'function') {
                      onStatusChange({ isComplete: true, decision: 'NEED_EXPLAIN', note: val });
                    }
                  }}
                  placeholder="Ghi rõ lý do nếu yêu cầu giải trình về trùng lặp danh tính..."
                  className="w-full rounded-xl border-2 border-amber-400 focus:border-amber-600 focus:outline-none bg-white p-3 text-[15px] text-slate-900 leading-snug"
                />
              )}
            </div>
          )}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <h3 className="text-[18px] font-extrabold text-slate-900">
              Xác nhận hoàn tác gộp (Unmerge)
            </h3>
            <p className="text-[14px] text-slate-600">
              Hồ sơ tạm sẽ được mở lại và giữ nguyên lịch sử audit. Vui lòng nhập lý do hoàn tác (tối thiểu {MIN_REASON_LEN} ký tự).
            </p>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Nhập lý do hoàn tác gộp..."
              className="w-full rounded-xl border-2 border-slate-300 focus:border-amber-600 focus:outline-none p-3 text-[14px]"
            />
            <div className="text-[12px] font-semibold text-slate-500">
              {trimmedReason.length}/{MIN_REASON_LEN} ký tự
            </div>
            {errorMsg && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-[13px] font-semibold text-rose-800">
                {errorMsg}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setErrorMsg('');
                }}
                className="rounded-xl border border-slate-300 px-4 py-2 text-[14px] font-bold text-slate-700 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={!isReasonValid || unmergeMutation.isPending}
                onClick={handleConfirmUnmerge}
                className={`rounded-xl px-4 py-2 text-[14px] font-bold text-white ${
                  isReasonValid && !unmergeMutation.isPending
                    ? 'bg-amber-600 hover:bg-amber-700 cursor-pointer'
                    : 'bg-slate-300 cursor-not-allowed'
                }`}
              >
                {unmergeMutation.isPending ? 'Đang xử lý...' : 'Xác nhận hoàn tác'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
