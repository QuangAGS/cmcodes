/**
 * =============================================================================
 * PATH        : src/features/mfo/small-trees/SmallTreeMergePanel.jsx
 * DATETIME    : 2026-11-27T10:02:00+07:00
 * VERSION     : 1.5.2-PHASE15-UAT-BUG1-FIX
 * DESCRIPTION : Panel chi tiết thẩm định & phê duyệt 2 Cửa cho Nhánh Cây nhỏ:
 *               - Cửa 1 (Thẩm định nội dung): Dành cho Elder / Trưởng chi / Admin bấm xác nhận
 *                 đúng vai vế & thế thứ, bật huy hiệu "Đã qua Cửa 1".
 *               - Cửa 2 (Phê duyệt chính thức): Dành cho CLAN_ADMIN, nút "Ghép vào phả đồ chính"
 *                 chỉ mở khóa khi đã có xác nhận Cửa 1.
 *               - Ngoại lệ chủ sở hữu: Cho phép chủ sở hữu bấm "Rút yêu cầu" khi đang CHO_GHEP
 *                 (chuyển HUY với reason = USER_WITHDRAWN).
 * CHANGELOGS  :
 * - 2026-11-26T08:10:00+07:00 | v1.0.0-FE02 | Khởi tạo panel duyệt ghép cơ bản.
 * - 2026-11-27T09:52:00+07:00 | v1.5.0-PHASE15 | Bổ sung quy trình 2 cửa (verify-gate1 + khóa
 *   nút Ghép Cửa 2), nút Rút yêu cầu cho chủ sở hữu, CollapsibleCard và ElderAlertOverlay.
 * - 2026-11-27T10:02:00+07:00 | v1.5.1-PHASE15-HARDENED |
 *   1. Thống nhất độ dài ghi chú tối thiểu GATE1_MIN_NOTE_LENGTH = 15 ký tự (thay vì 10 ký tự)
 *      khi Quản trị viên xác nhận thay Cửa 1, đồng bộ 100% với EntityResolutionWizard.
 *   2. Hiển thị rõ trạng thái "Người gửi đã rút yêu cầu" khi localCancelReason === 'USER_WITHDRAWN'.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  GitMerge,
  ShieldCheck,
  Edit3,
  Undo2,
  Users,
  XCircle,
} from 'lucide-react';
import { ConflictCitationList } from '../components/ConflictCitationList';
import CollapsibleCard from '../components/shared/CollapsibleCard';
import ElderAlertOverlay, {
  InlineNoticeBanner,
} from '../components/shared/ElderAlertOverlay';
import {
  formatDisplayValue,
  formatDisplayYear,
} from '../utils/formatDisplayValue';
import {
  useMergeSmallTree,
  useCancelSmallTree,
  useVerifySmallTreeGate1,
} from './hooks/useSmallTrees';
import {
  GATE1_ELIGIBLE_ROLES,
  GATE1_MIN_NOTE_LENGTH,
  getStatusLabel,
  SMALL_TREE_STATUS,
  SMALL_TREE_WITHDRAW_REASON,
} from './constants';

export function SmallTreeMergePanel({
  smallTree,
  isAdmin,
  currentUserId,
  currentUserRole,
  onStatusChange,
}) {
  const navigate = useNavigate();
  const [mergeResult, setMergeResult] = useState(null);
  const [localStatus, setLocalStatus] = useState(smallTree?.status);
  const [localCancelReason, setLocalCancelReason] = useState(
    smallTree?.cancel_reason || smallTree?.cancelReason || ''
  );
  const [localGate1Verified, setLocalGate1Verified] = useState(
    Boolean(
      smallTree?.gate1_verified_at ||
        smallTree?.gate1VerifiedAt ||
        smallTree?.gate1_verified_by
    )
  );
  const [gate1Note, setGate1Note] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [inlineError, setInlineError] = useState('');
  const [alertModal, setAlertModal] = useState({
    open: false,
    variant: 'success',
    title: '',
    message: '',
    nextStatus: null,
  });

  const verifyGate1Mutation = useVerifySmallTreeGate1();
  const mergeMutation = useMergeSmallTree();
  const cancelMutation = useCancelSmallTree();

  useEffect(() => {
    setLocalStatus(smallTree?.status);
    setLocalCancelReason(
      smallTree?.cancel_reason || smallTree?.cancelReason || ''
    );
    setLocalGate1Verified(
      Boolean(
        smallTree?.gate1_verified_at ||
          smallTree?.gate1VerifiedAt ||
          smallTree?.gate1_verified_by
      )
    );
    setMergeResult(null);
    setGate1Note('');
    setRejectReason('');
    setShowRejectInput(false);
    setInlineError('');
  }, [
    smallTree?.id,
    smallTree?.status,
    smallTree?.cancel_reason,
    smallTree?.cancelReason,
    smallTree?.gate1_verified_at,
    smallTree?.gate1VerifiedAt,
  ]);

  if (!smallTree) return null;

  const resolvedOwnerId =
    smallTree.owner_user_id ||
    smallTree.ownerUserId ||
    smallTree.created_by_user_id ||
    smallTree.createdByUserId ||
    smallTree.created_by ||
    smallTree.user_id ||
    smallTree.userId ||
    smallTree.owner?.id;
  const isOwner =
    Boolean(currentUserId) &&
    (!resolvedOwnerId || String(resolvedOwnerId) === String(currentUserId));

  const normalizedRole = String(
    currentUserRole || (isAdmin ? 'CLAN_ADMIN' : 'EEU')
  ).toUpperCase();
  const canVerifyGate1 =
    Boolean(isAdmin) || GATE1_ELIGIBLE_ROLES.includes(normalizedRole);
  const isClanAdmin =
    Boolean(isAdmin) ||
    normalizedRole === 'CLAN_ADMIN' ||
    normalizedRole === 'SYSTEM_ADMIN';

  const isPending = localStatus === SMALL_TREE_STATUS.CHO_GHEP;
  const canMerge = isPending && isClanAdmin && localGate1Verified;
  const canAdminReject = isPending && isClanAdmin;
  const canOwnerWithdraw = isPending && isOwner;

  const isBusy =
    verifyGate1Mutation.isPending ||
    mergeMutation.isPending ||
    cancelMutation.isPending;

  const titleText = formatDisplayValue(
    smallTree.title || smallTree.name,
    'short',
    'Nhánh đóng góp phả đồ'
  );
  const rootName = formatDisplayValue(
    smallTree.rootMemberName ||
      smallTree.root_member_name ||
      smallTree.rootMember?.fullName ||
      smallTree.rootMember?.full_name,
    'short'
  );
  const rawMembersList = Array.isArray(smallTree.members)
    ? smallTree.members
    : Array.isArray(smallTree.nodes)
    ? smallTree.nodes
    : [];
  const membersList = rawMembersList.filter(
    (m) => m && !m.deleted_at && !m.deletedAt
  );
  const conflicts =
    mergeResult?.potential_conflicts || mergeResult?.conflicts || [];

  const trimmedGate1Note = gate1Note.trim();
  const isAdminProxyGate1 =
    normalizedRole === 'CLAN_ADMIN' || normalizedRole === 'SYSTEM_ADMIN';

  /**
   * Bước 1 (Cửa 1): Elder / Trưởng chi / Admin bấm xác nhận đúng vai vế & thế thứ.
   * Quy chuẩn thống nhất: Ghi chú tối thiểu GATE1_MIN_NOTE_LENGTH (15 ký tự) khi Admin xác nhận thay.
   */
  const handleVerifyGate1 = async () => {
    setInlineError('');
    if (isAdminProxyGate1 && trimmedGate1Note.length < GATE1_MIN_NOTE_LENGTH) {
      setInlineError(
        `Khi Quản trị viên xác nhận thay Cửa 1, vui lòng nhập ghi chú đối chứng với Trưởng chi tối thiểu ${GATE1_MIN_NOTE_LENGTH} ký tự.`
      );
      return;
    }

    try {
      await verifyGate1Mutation.mutateAsync({
        id: smallTree.id,
        payload: {
          verifiedByRole: normalizedRole,
          note: trimmedGate1Note || undefined,
        },
      });
      setLocalGate1Verified(true);
      setAlertModal({
        open: true,
        variant: 'success',
        title: 'Đã xác nhận thẩm định Cửa 1',
        message: `Nhánh "${titleText}" đã được bật huy hiệu "Đã qua Cửa 1". Nút ghép vào phả đồ chính ở Bước 2 đã được mở khóa.`,
        nextStatus: null,
      });
    } catch (err) {
      setInlineError(
        err?.response?.data?.message ||
          err?.message ||
          'Không thể xác nhận thẩm định Cửa 1. Vui lòng thử lại.'
      );
    }
  };

  /**
   * Bước 2 (Cửa 2): CLAN_ADMIN phê duyệt ghép nhánh vào Cây Chính.
   */
  const handleMerge = async () => {
    setInlineError('');
    if (!localGate1Verified) {
      setInlineError(
        'Cần xác nhận Cửa 1 (Trưởng chi / Elder thẩm định) để mở khóa nút Ghép.'
      );
      return;
    }

    try {
      const result = await mergeMutation.mutateAsync({
        id: smallTree.id,
        payload: {},
      });
      setMergeResult(result);
      setLocalStatus(SMALL_TREE_STATUS.DA_GHEP);
      setAlertModal({
        open: true,
        variant: 'success',
        title: 'Đã ghép nhánh vào phả đồ chính',
        message: `Nhánh "${titleText}" đã được hợp nhất thành công vào Cây Chính và ghi nhận nguồn đóng góp thành viên.`,
        nextStatus: SMALL_TREE_STATUS.DA_GHEP,
      });
    } catch (err) {
      setInlineError(
        err?.response?.data?.message ||
          err?.message ||
          'Không thể ghép nhánh vào phả đồ chính. Vui lòng thử lại.'
      );
    }
  };

  /**
   * Chủ sở hữu chủ động rút yêu cầu khi đang ở trạng thái CHO_GHEP (reason = USER_WITHDRAWN).
   */
  const handleOwnerWithdraw = async () => {
    setInlineError('');
    try {
      await cancelMutation.mutateAsync({
        id: smallTree.id,
        payload: { reason: SMALL_TREE_WITHDRAW_REASON },
      });
      setLocalStatus(SMALL_TREE_STATUS.HUY);
      setLocalCancelReason(SMALL_TREE_WITHDRAW_REASON);
      setAlertModal({
        open: true,
        variant: 'info',
        title: 'Đã rút yêu cầu ghép nhánh',
        message: `Yêu cầu ghép nhánh "${titleText}" đã được rút lại thành công.`,
        nextStatus: SMALL_TREE_STATUS.HUY,
      });
    } catch (err) {
      setInlineError(
        err?.response?.data?.message ||
          err?.message ||
          'Không thể rút yêu cầu lúc này. Vui lòng thử lại.'
      );
    }
  };

  /**
   * Admin từ chối / hủy yêu cầu ghép.
   */
  const handleAdminReject = async () => {
    setInlineError('');
    const reasonValue = rejectReason.trim() || 'ADMIN_REJECTED';
    try {
      await cancelMutation.mutateAsync({
        id: smallTree.id,
        payload: { reason: reasonValue },
      });
      setLocalStatus(SMALL_TREE_STATUS.HUY);
      setLocalCancelReason(reasonValue);
      setAlertModal({
        open: true,
        variant: 'warning',
        title: 'Đã từ chối yêu cầu ghép nhánh',
        message: `Nhánh "${titleText}" đã được chuyển sang trạng thái Đã hủy / Từ chối.`,
        nextStatus: SMALL_TREE_STATUS.HUY,
      });
    } catch (err) {
      setInlineError(
        err?.response?.data?.message ||
          err?.message ||
          'Không thể từ chối yêu cầu lúc này. Vui lòng thử lại.'
      );
    }
  };

  const statusDisplayLabel = getStatusLabel(localStatus, localCancelReason);

  return (
    <div className="space-y-4">
      {inlineError && (
        <InlineNoticeBanner
          variant="danger"
          message={inlineError}
          onClose={() => setInlineError('')}
        />
      )}

      <CollapsibleCard
        title={`Chi tiết: ${titleText}`}
        summary={`Điểm nối: ${rootName} • Trạng thái: ${statusDisplayLabel}`}
        icon={<Users className="h-5 w-5 text-slate-700" />}
        defaultOpen={true}
        voiceText={`Chi tiết nhánh ${titleText}. Trạng thái hiện tại: ${statusDisplayLabel}. Điểm nối trên cây chính là ${rootName}.`}
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-slate-50 p-3 text-base space-y-1.5">
            <div>
              <span className="text-slate-600">Trạng thái: </span>
              <span className="font-semibold text-slate-900">
                {statusDisplayLabel}
              </span>
            </div>
            <div>
              <span className="text-slate-600">Điểm nối trên Cây Chính: </span>
              <span className="font-semibold text-slate-900">{rootName}</span>
            </div>
          </div>

          {isOwner &&
            (localStatus === SMALL_TREE_STATUS.NHAP ||
              (isPending && !localGate1Verified && membersList.length === 0)) && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/op/mfo/small-trees/${smallTree.id}/edit`)
                  }
                  className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-[15px] font-semibold text-white active:bg-emerald-800"
                >
                  <Edit3 className="h-5 w-5 shrink-0" />
                  <span>
                    {membersList.length === 0
                      ? '+ Thêm vợ/chồng, con cháu vào nhánh'
                      : 'Mở trang soạn thảo nhánh'}
                  </span>
                </button>
              </div>
            )}

          {membersList.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-base font-semibold text-slate-900">
                Thành viên trong nhánh ({membersList.length} người)
              </h4>
              <ul className="space-y-2">
                {membersList.map((m, idx) => (
                  <li
                    key={m.id || idx}
                    className="rounded-xl border border-slate-200 bg-white p-3 text-base"
                  >
                    <div className="font-semibold text-slate-900">
                      {formatDisplayValue(
                        m.fullName || m.full_name || m.name,
                        'short'
                      )}
                    </div>
                    <div className="mt-0.5 text-sm sm:text-base text-slate-600">
                      Vai vế:{' '}
                      {formatDisplayValue(
                        m.relationLabel || m.relation || m.roleInBranch,
                        'short',
                        'Thành viên nhánh'
                      )}{' '}
                      • Năm sinh:{' '}
                      {formatDisplayYear(
                        m.birthYear ||
                          m.birth_year ||
                          m.birthDate ||
                          m.birth_date
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </CollapsibleCard>

      {/* BƯỚC 1 (CỬA 1): THẨM ĐỊNH NỘI DUNG (ELDER / TRƯỞNG CHI) */}
      <CollapsibleCard
        title="Bước 1 (Cửa 1): Thẩm định nội dung"
        summary={
          localGate1Verified
            ? 'Đã qua Cửa 1 (Trưởng chi xác nhận)'
            : 'Chờ Trưởng chi / Elder xác nhận đúng vai vế & thế thứ'
        }
        icon={<ShieldCheck className="h-5 w-5 text-amber-700" />}
        badge={
          localGate1Verified ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Đã qua Cửa 1
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
              <Clock className="h-3.5 w-3.5" />
              Chưa xác nhận
            </span>
          )
        }
        tone={localGate1Verified ? 'success' : 'warning'}
        defaultOpen={true}
        voiceText="Bước 1 Cửa 1: Thẩm định nội dung dành cho Trưởng chi hoặc Elder. Xác nhận đúng vai vế và thế thứ để mở khóa nút ghép của Quản trị viên."
      >
        <div className="space-y-3">
          <p className="text-base text-slate-700">
            Dành cho: <strong>Trưởng chi / Elder</strong> kiểm tra tính xác thực
            về vai vế, thế thứ và điểm nối trên gia phả.
          </p>

          {localGate1Verified ? (
            <div className="rounded-xl border border-emerald-200 bg-white p-3.5 text-base space-y-1">
              <div className="flex items-center gap-2 font-semibold text-emerald-900">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
                <span>Đã qua Cửa 1 (Trưởng chi xác nhận)</span>
              </div>
              <p className="text-slate-700">
                Ghi chú thẩm định:{' '}
                {formatDisplayValue(
                  smallTree.gate1_note || smallTree.gate1Note || trimmedGate1Note,
                  'long'
                )}
              </p>
            </div>
          ) : isPending && canVerifyGate1 ? (
            <div className="space-y-3">
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="smalltree-gate1-note"
                    className="text-base font-medium text-slate-900"
                  >
                    Ghi chú thẩm định Cửa 1{' '}
                    {isAdminProxyGate1
                      ? `(Bắt buộc >= ${GATE1_MIN_NOTE_LENGTH} ký tự khi Admin xác nhận thay)`
                      : '(Tùy chọn)'}
                  </label>
                  {isAdminProxyGate1 && (
                    <span
                      className={`text-sm font-semibold ${
                        trimmedGate1Note.length >= GATE1_MIN_NOTE_LENGTH
                          ? 'text-emerald-700'
                          : 'text-amber-800'
                      }`}
                    >
                      ({trimmedGate1Note.length}/{GATE1_MIN_NOTE_LENGTH} ký tự)
                    </span>
                  )}
                </div>
                <textarea
                  id="smalltree-gate1-note"
                  rows={2}
                  value={gate1Note}
                  onChange={(e) => setGate1Note(e.target.value)}
                  placeholder="Ví dụ: Đúng vai vế con thứ 2 chi Giáp, bác Trưởng chi 2 đã xác nhận..."
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-base text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={handleVerifyGate1}
                className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 text-[15px] font-medium text-white active:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <span>
                  {verifyGate1Mutation.isPending
                    ? 'Đang xác nhận...'
                    : 'Xác nhận đúng vai vế & thế thứ (Cửa 1)'}
                </span>
              </button>
            </div>
          ) : (
            <p className="rounded-xl border border-amber-200 bg-white p-3 text-base text-amber-950">
              Đang chờ tài khoản <strong>Trưởng chi</strong> hoặc{' '}
              <strong>Elder</strong> bấm xác nhận thẩm định nội dung ở Cửa 1.
            </p>
          )}
        </div>
      </CollapsibleCard>

      {/* BƯỚC 2 (CỬA 2): PHÊ DUYỆT GHÉP VÀO PHẢ ĐỒ (CLAN_ADMIN) */}
      <CollapsibleCard
        title="Bước 2 (Cửa 2): Phê duyệt ghép vào phả đồ"
        summary={
          localGate1Verified
            ? 'Sẵn sàng ghép vào Cây Chính'
            : 'Đang khóa: Cần xác nhận Cửa 1 để mở khóa nút Ghép'
        }
        icon={<GitMerge className="h-5 w-5 text-blue-700" />}
        tone="info"
        defaultOpen={true}
        voiceText="Bước 2 Cửa 2: Phê duyệt ghép vào phả đồ dành cho Quản trị viên dòng họ. Nút ghép chỉ mở khi đã có xác nhận Cửa 1."
      >
        <div className="space-y-3">
          <p className="text-base text-slate-700">
            Dành cho: <strong>Quản trị viên dòng họ (CLAN_ADMIN)</strong> ghi
            nhận chính thức nhánh đóng góp lên Cây Chính.
          </p>

          {isPending && isClanAdmin ? (
            <div className="space-y-3">
              {!localGate1Verified && (
                <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-base font-medium text-amber-950">
                  Cần xác nhận Cửa 1 để mở khóa nút &ldquo;Ghép vào phả đồ
                  chính&rdquo;.
                </p>
              )}

              {showRejectInput && (
                <div className="space-y-2 rounded-xl border border-red-200 bg-red-50/70 p-3">
                  <label
                    htmlFor="smalltree-reject-reason"
                    className="block text-base font-medium text-red-950"
                  >
                    Lý do từ chối / hủy yêu cầu:
                  </label>
                  <input
                    id="smalltree-reject-reason"
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Nhập lý do để người gửi biết và chỉnh sửa..."
                    className="min-h-[44px] w-full rounded-xl border border-red-300 bg-white px-3 text-base text-slate-900"
                  />
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={handleAdminReject}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-red-700 px-4 text-[15px] font-medium text-white active:bg-red-800 disabled:opacity-50"
                    >
                      Xác nhận từ chối
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRejectInput(false)}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-[15px] font-medium text-slate-700"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                {canAdminReject && !showRejectInput && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setShowRejectInput(true)}
                    className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 text-[15px] font-medium text-red-700 active:bg-red-100 disabled:opacity-50"
                  >
                    <XCircle className="h-5 w-5 shrink-0" />
                    <span>Từ chối / Hủy</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!canMerge || isBusy}
                  onClick={handleMerge}
                  className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-[15px] font-medium text-white active:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <GitMerge className="h-5 w-5 shrink-0" />
                  <span>
                    {mergeMutation.isPending
                      ? 'Đang ghép...'
                      : 'Ghép vào phả đồ chính'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <p className="text-base text-slate-600">
              {localStatus === SMALL_TREE_STATUS.DA_GHEP
                ? 'Nhánh này đã được Quản trị viên phê duyệt và ghép vào Cây Chính.'
                : localStatus === SMALL_TREE_STATUS.HUY
                ? localCancelReason === SMALL_TREE_WITHDRAW_REASON
                  ? 'Người gửi đã chủ động rút yêu cầu ghép nhánh này.'
                  : 'Yêu cầu ghép nhánh này đã bị hủy hoặc từ chối.'
                : 'Chỉ Quản trị viên dòng họ (CLAN_ADMIN) mới có quyền bấm ghép ở Cửa 2.'}
            </p>
          )}
        </div>
      </CollapsibleCard>

      {canOwnerWithdraw && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          <p className="text-base text-slate-700">
            Bạn là người gửi nhánh đóng góp này. Nếu cần chỉnh sửa lại thông
            tin, bạn có thể rút yêu cầu trước khi được ghép:
          </p>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleOwnerWithdraw}
            className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 text-[15px] font-medium text-red-700 active:bg-red-100 disabled:opacity-50"
          >
            <Undo2 className="h-5 w-5 shrink-0" />
            <span>Rút yêu cầu ghép</span>
          </button>
        </div>
      )}

      {conflicts.length > 0 && (
        <CollapsibleCard
          title="Thông tin khác nhau giữa các nguồn ghi chép"
          summary={`Phát hiện ${conflicts.length} điểm cần đối chiếu`}
          tone="danger"
          defaultOpen={true}
          forceOpen={true}
        >
          <ConflictCitationList conflicts={conflicts} />
        </CollapsibleCard>
      )}

      <ElderAlertOverlay
        open={alertModal.open}
        variant={alertModal.variant}
        title={alertModal.title}
        message={alertModal.message}
        onAcknowledge={() => {
          const next = alertModal.nextStatus;
          setAlertModal((prev) => ({ ...prev, open: false }));
          if (next) {
            onStatusChange?.(next);
          }
        }}
      />
    </div>
  );
}

export default SmallTreeMergePanel;
