/**
 * =============================================================================
 * PATH        : src/features/mfo/entity-resolution/EntityResolutionWizard.jsx
 * DATETIME    : 2026-11-27T10:02:00+07:00
 * VERSION     : 1.5.1-PHASE15-HARDENED
 * DESCRIPTION : Component chính cho Admin Wizard Entity Resolution (/admin/entity-resolution):
 *               - Sử dụng hằng số chung GATE1_MIN_NOTE_LENGTH (15 ký tự) đồng nhất toàn hệ thống.
 *               - Hiển thị CollapsibleCard (defaultOpen=true) cho cảnh báo lệch đời & xung đột.
 *               - Xác nhận Cửa 1 bắt buộc (checkbox + ghi chú >= 15 ký tự).
 *               - Liên thông hai chiều với Join Clan (fromJoinRequest -> mergedTargetId).
 * CHANGELOGS  :
 * - 2026-11-26T07:40:00+07:00 | v1.0.0-FE01 | Khởi tạo EntityResolutionWizard.
 * - 2026-11-27T09:52:00+07:00 | v1.5.0-PHASE15 | Bổ sung Cửa 1 & callback fromJoinRequest.
 * - 2026-11-27T10:02:00+07:00 | v1.5.1-PHASE15-HARDENED | Đồng bộ GATE1_MIN_NOTE_LENGTH từ constants.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  GitMerge,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { GenerationOffsetWarning } from '../components/GenerationOffsetWarning';
import { ConflictCitationList } from '../components/ConflictCitationList';
import CollapsibleCard from '../components/shared/CollapsibleCard';
import StickyActionLayout from '../components/shared/StickyActionLayout';
import ElderAlertOverlay, {
  InlineNoticeBanner,
} from '../components/shared/ElderAlertOverlay';
import { formatDisplayValue } from '../utils/formatDisplayValue';
import { GATE1_MIN_NOTE_LENGTH } from '../small-trees/constants';
import {
  usePreviewMerge,
  useExecuteMerge,
  useWizardSummary,
} from './hooks/useEntityResolution';

export function EntityResolutionWizard({ tenantId }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const initialSourceId = searchParams.get('sourceId') || '';
  const initialTargetId = searchParams.get('targetId') || '';
  const fromJoinRequest = searchParams.get('fromJoinRequest') || '';

  const [sourceMemberId, setSourceMemberId] = useState(initialSourceId);
  const [targetMemberId, setTargetMemberId] = useState(initialTargetId);
  const [previewResult, setPreviewResult] = useState(null);
  const [previewedPair, setPreviewedPair] = useState(null);

  const [gate1Confirmed, setGate1Confirmed] = useState(false);
  const [gate1Note, setGate1Note] = useState('');

  const [inlineBanner, setInlineBanner] = useState({ variant: 'info', message: '' });
  const [alertModal, setAlertModal] = useState({
    open: false,
    variant: 'success',
    title: '',
    message: '',
    mergedCanonicalId: '',
  });

  const previewMutation = usePreviewMerge();
  const mergeMutation = useExecuteMerge();

  useEffect(() => {
    if (initialSourceId) setSourceMemberId(initialSourceId);
    if (initialTargetId) setTargetMemberId(initialTargetId);
  }, [initialSourceId, initialTargetId]);

  const summaryParams =
    sourceMemberId && targetMemberId
      ? {
          tenant_id: tenantId,
          source_member_id: sourceMemberId,
          target_member_id: targetMemberId,
        }
      : null;

  const { data: summary } = useWizardSummary(summaryParams);

  const handleReturnToJoinRequest = (canonicalId = '') => {
    if (!fromJoinRequest) {
      navigate('/admin/approval');
      return;
    }
    const query = new URLSearchParams();
    query.set('joinRequestId', fromJoinRequest);
    if (canonicalId) {
      query.set('mergedTargetId', canonicalId);
    }
    navigate(`/admin/approval?${query.toString()}`);
  };

  const handlePreview = async () => {
    setInlineBanner({ variant: 'info', message: '' });
    const cleanSource = sourceMemberId.trim();
    const cleanTarget = targetMemberId.trim();

    if (!cleanSource || !cleanTarget) {
      setInlineBanner({
        variant: 'warning',
        message: 'Vui lòng nhập đầy đủ mã Hồ sơ cũ (Nguồn) và Hồ sơ chính thức (Đích).',
      });
      return;
    }
    if (cleanSource === cleanTarget) {
      setInlineBanner({
        variant: 'danger',
        message: 'Không thể tự gộp một hồ sơ vào chính nó. Vui lòng chọn hai hồ sơ khác nhau.',
      });
      return;
    }

    if (cleanSource !== sourceMemberId) setSourceMemberId(cleanSource);
    if (cleanTarget !== targetMemberId) setTargetMemberId(cleanTarget);

    try {
      const result = await previewMutation.mutateAsync({
        tenantId,
        sourceMemberId: cleanSource,
        targetMemberId: cleanTarget,
      });
      setPreviewResult(result);
      setPreviewedPair({ source: cleanSource, target: cleanTarget });
      setGate1Confirmed(false);
    } catch (err) {
      setInlineBanner({
        variant: 'danger',
        message:
          err?.response?.data?.message ||
          err?.message ||
          'Không thể kiểm tra đối chiếu hai hồ sơ lúc này. Vui lòng thử lại.',
      });
    }
  };

  const trimmedGate1Note = gate1Note.trim();
  const isGate1Valid =
    gate1Confirmed && trimmedGate1Note.length >= GATE1_MIN_NOTE_LENGTH;

  const handleMerge = async () => {
    setInlineBanner({ variant: 'info', message: '' });
    const cleanSource = sourceMemberId.trim();
    const cleanTarget = targetMemberId.trim();

    if (!previewResult?.can_merge) {
      setInlineBanner({
        variant: 'danger',
        message: 'Hai hồ sơ này chưa đủ điều kiện kỹ thuật để gộp theo kết quả kiểm tra.',
      });
      return;
    }
    if (
      !previewedPair ||
      previewedPair.source !== cleanSource ||
      previewedPair.target !== cleanTarget
    ) {
      setInlineBanner({
        variant: 'warning',
        message: 'Bạn vừa thay đổi mã hồ sơ. Vui lòng bấm "Kiểm tra đối chiếu" lại trước khi gộp.',
      });
      return;
    }
    if (!gate1Confirmed) {
      setInlineBanner({
        variant: 'warning',
        message:
          'Vui lòng tích chọn ô xác nhận đã tham vấn Elder / Trưởng chi (Cửa 1) trước khi gộp.',
      });
      return;
    }
    if (trimmedGate1Note.length < GATE1_MIN_NOTE_LENGTH) {
      setInlineBanner({
        variant: 'warning',
        message: `Vui lòng nhập ghi chú đối chứng với Trưởng chi tối thiểu ${GATE1_MIN_NOTE_LENGTH} ký tự.`,
      });
      return;
    }

    try {
      const mergeRes = await mergeMutation.mutateAsync({
        tenantId,
        sourceMemberId: cleanSource,
        targetMemberId: cleanTarget,
        gate1Confirmed: true,
        gate1Note: trimmedGate1Note,
        fromJoinRequest: fromJoinRequest || undefined,
      });

      const canonicalId =
        mergeRes?.canonical_id ||
        mergeRes?.canonicalId ||
        mergeRes?.target_member_id ||
        cleanTarget;

      queryClient.invalidateQueries({ queryKey: ['wizard-summary'] });

      setAlertModal({
        open: true,
        variant: 'success',
        title: 'Đã gộp hồ sơ trùng lặp thành công',
        message: fromJoinRequest
          ? 'Hai hồ sơ đã được hợp nhất thành một bản chuẩn duy nhất. Hệ thống sẽ đưa bạn quay lại yêu cầu gia nhập và tự động điền sẵn hồ sơ chuẩn.'
          : 'Hai hồ sơ đã được hợp nhất thành một bản chuẩn duy nhất. Mọi truy cập vào hồ sơ cũ sẽ tự động chuyển sang hồ sơ chính thức.',
        mergedCanonicalId: canonicalId,
      });
    } catch (err) {
      setInlineBanner({
        variant: 'danger',
        message:
          err?.response?.data?.message ||
          err?.message ||
          'Không thể thực thi gộp hồ sơ lúc này. Dữ liệu hai hồ sơ vẫn được giữ nguyên.',
      });
    }
  };

  useEffect(() => {
    setPreviewResult(null);
    setPreviewedPair(null);
    setGate1Confirmed(false);
    setGate1Note('');
  }, [tenantId]);

  const softWarning = previewResult?.soft_warning;
  const conflicts = previewResult?.potential_conflicts || [];
  const hasGenerationOffset =
    typeof softWarning?.root_generation_offset !== 'boolean' &&
    Number.isFinite(Number(softWarning?.root_generation_offset)) &&
    Number(softWarning?.root_generation_offset) !== 0;
  const hasAnyWarning = hasGenerationOffset || conflicts.length > 0;

  const canSubmitMerge =
    Boolean(previewResult?.can_merge) &&
    isGate1Valid &&
    !mergeMutation.isPending;

  return (
    <StickyActionLayout
      title="Gộp hồ sơ trùng lặp"
      subtitle="Quy trình kiểm soát 2 Cửa (Thẩm định Elder + Phê duyệt Admin)"
      onBack={
        fromJoinRequest
          ? () => handleReturnToJoinRequest('')
          : () => navigate(-1)
      }
      backLabel={fromJoinRequest ? 'Quay lại yêu cầu gia nhập' : 'Quay lại'}
      pageVoiceText="Màn hình gộp hồ sơ trùng lặp. Bước 1 nhập mã hồ sơ cũ và hồ sơ chính thức rồi bấm Kiểm tra đối chiếu. Bước 2 xác nhận đã tham vấn Elder hoặc Trưởng chi, nhập ghi chú ít nhất 15 ký tự rồi bấm Xác nhận gộp hồ sơ."
      footerActions={
        <>
          {fromJoinRequest ? (
            <button
              type="button"
              onClick={() => handleReturnToJoinRequest('')}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-[15px] font-medium text-slate-700 active:bg-slate-100"
            >
              <ArrowLeft className="h-5 w-5 shrink-0" />
              <span>Quay lại yêu cầu gia nhập</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setPreviewResult(null);
                setPreviewedPair(null);
                setGate1Confirmed(false);
                setGate1Note('');
              }}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-[15px] font-medium text-slate-700 active:bg-slate-100"
            >
              Làm lại
            </button>
          )}

          <button
            type="button"
            disabled={!canSubmitMerge}
            onClick={handleMerge}
            className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-[15px] font-semibold text-white active:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <GitMerge className="h-5 w-5 shrink-0" />
            <span>
              {mergeMutation.isPending ? 'Đang gộp hồ sơ...' : 'Xác nhận gộp hồ sơ'}
            </span>
          </button>
        </>
      }
    >
      {fromJoinRequest && (
        <InlineNoticeBanner
          variant="info"
          message={`Đang kiểm tra hồ sơ trùng phục vụ yêu cầu gia nhập #${fromJoinRequest}. Sau khi gộp xong, hệ thống sẽ tự động quay lại màn hình duyệt yêu cầu.`}
        />
      )}

      {inlineBanner.message && (
        <InlineNoticeBanner
          variant={inlineBanner.variant}
          message={inlineBanner.message}
          onClose={() => setInlineBanner({ variant: 'info', message: '' })}
        />
      )}

      <CollapsibleCard
        title="Bước 1: Chọn hai hồ sơ cần đối chiếu"
        summary={
          sourceMemberId && targetMemberId
            ? `Hồ sơ cũ: ${sourceMemberId} → Chính thức: ${targetMemberId}`
            : 'Nhập mã Hồ sơ cũ (sẽ gộp) và Hồ sơ chính thức (giữ lại)'
        }
        icon={<Search className="h-5 w-5 text-slate-700" />}
        defaultOpen={true}
        voiceText="Bước 1: Nhập mã Hồ sơ cũ sẽ gộp và mã Hồ sơ chính thức giữ lại, sau đó bấm Kiểm tra đối chiếu."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label
                htmlFor="er-source-id"
                className="mb-1.5 block text-base font-medium text-slate-900"
              >
                Hồ sơ cũ (sẽ gộp & chuyển hướng)
              </label>
              <input
                id="er-source-id"
                type="text"
                value={sourceMemberId}
                onChange={(e) => {
                  setSourceMemberId(e.target.value);
                  setPreviewResult(null);
                  setPreviewedPair(null);
                }}
                onBlur={(e) => setSourceMemberId(e.target.value.trim())}
                placeholder="Nhập mã ID hồ sơ cũ"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="er-target-id"
                className="mb-1.5 block text-base font-medium text-slate-900"
              >
                Hồ sơ chính thức (giữ lại trên phả đồ)
              </label>
              <input
                id="er-target-id"
                type="text"
                value={targetMemberId}
                onChange={(e) => {
                  setTargetMemberId(e.target.value);
                  setPreviewResult(null);
                  setPreviewedPair(null);
                }}
                onBlur={(e) => setTargetMemberId(e.target.value.trim())}
                placeholder="Nhập mã ID hồ sơ chính thức"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handlePreview}
            disabled={previewMutation.isPending}
            className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-slate-800 px-5 text-[15px] font-medium text-white active:bg-slate-900 disabled:opacity-50"
          >
            <Search className="h-5 w-5 shrink-0" />
            <span>
              {previewMutation.isPending
                ? 'Đang kiểm tra đối chiếu...'
                : 'Kiểm tra đối chiếu (Preview)'}
            </span>
          </button>

          {summary && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-base text-slate-700 space-y-1">
              <div className="font-semibold text-slate-900">
                Tóm tắt kiểm tra nhanh
              </div>
              <div>
                Điều kiện kỹ thuật:{' '}
                <strong>
                  {summary.can_merge === true
                    ? 'Có thể gộp'
                    : summary.can_merge === false
                    ? 'Chưa đủ điều kiện'
                    : 'Chưa rõ'}
                </strong>
              </div>
              <div>
                Cảnh báo mềm:{' '}
                <strong>
                  {formatDisplayValue(
                    summary.soft_warning_only != null
                      ? summary.soft_warning_only
                        ? 'Có lưu ý lệch đời'
                        : 'Không có'
                      : null,
                    'short'
                  )}
                </strong>
              </div>
            </div>
          )}
        </div>
      </CollapsibleCard>

      {previewResult && hasAnyWarning && (
        <CollapsibleCard
          title="Lưu ý quan trọng: Phát hiện lệch đời hoặc khác biệt thông tin"
          summary="Mở sẵn để đối chiếu trước khi quyết định"
          icon={<AlertTriangle className="h-5 w-5 text-amber-700" />}
          tone="warning"
          defaultOpen={true}
          forceOpen={true}
          voiceText="Lưu ý quan trọng: Hai hồ sơ có sự chênh lệch số đời hoặc khác nhau thông tin giữa các nguồn ghi chép. Vui lòng đối chiếu kỹ với Trưởng chi trước khi gộp."
        >
          <div className="space-y-3">
            <GenerationOffsetWarning
              offset={softWarning?.root_generation_offset}
              sourceTitle={softWarning?.source_title}
            />
            <ConflictCitationList conflicts={conflicts} />
          </div>
        </CollapsibleCard>
      )}

      {previewResult && (
        <CollapsibleCard
          title="Bước 2: Xác nhận Cửa 1 (Tham vấn Elder / Trưởng chi)"
          summary={
            isGate1Valid
              ? 'Đã đủ xác nhận Cửa 1 — Sẵn sàng bấm Xác nhận gộp hồ sơ'
              : `Bắt buộc tích xác nhận & nhập ghi chú >= ${GATE1_MIN_NOTE_LENGTH} ký tự để mở khóa nút Gộp`
          }
          icon={<ShieldCheck className="h-5 w-5 text-amber-700" />}
          badge={
            isGate1Valid ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Đủ điều kiện Cửa 1
              </span>
            ) : null
          }
          tone={previewResult.can_merge ? 'warning' : 'danger'}
          defaultOpen={true}
          forceOpen={true}
          voiceText={`Bước 2 Xác nhận Cửa 1: Bạn cần tích chọn ô xác nhận đã tham vấn Elder hoặc Trưởng chi và nhập ghi chú đối chứng ít nhất ${GATE1_MIN_NOTE_LENGTH} ký tự để mở khóa nút Xác nhận gộp hồ sơ.`}
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3 text-base">
              Kết quả kiểm tra kỹ thuật:{' '}
              <strong
                className={
                  previewResult.can_merge ? 'text-emerald-700' : 'text-red-700'
                }
              >
                {previewResult.can_merge
                  ? 'Hợp lệ, có thể tiến hành gộp'
                  : 'Không thể gộp (vướng ràng buộc dữ liệu hoặc tài khoản)'}
              </strong>
            </div>

            {previewResult.can_merge && (
              <>
                <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-amber-300 bg-white p-3.5">
                  <input
                    type="checkbox"
                    checked={gate1Confirmed}
                    onChange={(e) => setGate1Confirmed(e.target.checked)}
                    className="mt-1 h-6 w-6 shrink-0 rounded border-slate-400 text-amber-600 focus:ring-amber-600"
                  />
                  <span className="text-base font-medium leading-relaxed text-slate-900">
                    Tôi xác nhận đã tham vấn <strong>Elder / Trưởng chi</strong>{' '}
                    và hai hồ sơ này là cùng một người trong dòng họ.
                  </span>
                </label>

                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="er-gate1-note"
                      className="text-base font-medium text-slate-900"
                    >
                      Ghi chú đối chứng Cửa 1 (Tối thiểu {GATE1_MIN_NOTE_LENGTH}{' '}
                      ký tự) <span className="text-red-600">*</span>
                    </label>
                    <span
                      className={`text-sm font-semibold ${
                        trimmedGate1Note.length >= GATE1_MIN_NOTE_LENGTH
                          ? 'text-emerald-700'
                          : 'text-amber-800'
                      }`}
                    >
                      ({trimmedGate1Note.length}/{GATE1_MIN_NOTE_LENGTH} ký tự)
                    </span>
                  </div>

                  <textarea
                    id="er-gate1-note"
                    rows={3}
                    value={gate1Note}
                    onChange={(e) => setGate1Note(e.target.value)}
                    placeholder="Ví dụ: Bác Trưởng chi 2 xác nhận qua điện thoại ngày 27/11 hai hồ sơ là cùng cụ Nguyễn Văn X..."
                    className="w-full rounded-xl border border-slate-300 bg-white p-3 text-base text-slate-900 focus:border-amber-600 focus:outline-none"
                  />
                  <p className="mt-1 text-sm text-slate-600">
                    Ghi chú này sẽ được lưu vĩnh viễn vào nhật ký kiểm toán
                    (Audit Log) của dòng họ.
                  </p>
                </div>
              </>
            )}
          </div>
        </CollapsibleCard>
      )}

      <ElderAlertOverlay
        open={alertModal.open}
        variant={alertModal.variant}
        title={alertModal.title}
        message={alertModal.message}
        acknowledgeLabel={
          fromJoinRequest ? 'Quay lại hoàn tất duyệt gia nhập' : 'Đã hiểu'
        }
        onAcknowledge={() => {
          const canonicalId = alertModal.mergedCanonicalId;
          setAlertModal((prev) => ({ ...prev, open: false }));
          setPreviewResult(null);
          setPreviewedPair(null);
          setGate1Confirmed(false);
          setGate1Note('');
          setSourceMemberId('');
          setTargetMemberId('');
          if (fromJoinRequest) {
            handleReturnToJoinRequest(canonicalId);
          }
        }}
      />
    </StickyActionLayout>
  );
}

export default EntityResolutionWizard;
