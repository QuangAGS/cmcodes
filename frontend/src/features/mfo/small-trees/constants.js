/**
 * =============================================================================
 * PATH        : src/features/mfo/small-trees/constants.js
 * DATETIME    : 2026-11-27T10:02:00+07:00
 * VERSION     : 1.5.1-PHASE15-HARDENED
 * DESCRIPTION : Định nghĩa các hằng số trạng thái vòng đời Cây Nhỏ (Small Tree),
 *               nhãn hiển thị thân thiện với người cao tuổi (Từ điển Nhãn V2.0),
 *               nhãn lý do hủy/rút yêu cầu (USER_WITHDRAWN), độ dài ghi chú tối thiểu
 *               Cửa 1 (15 ký tự) và vai trò thẩm định Cửa 1.
 * CHANGELOGS  :
 * - 2026-11-26T08:00:00+07:00 | v1.0.0-FE02 | Khởi tạo SMALL_TREE_STATUS_LABELS & getStatusLabel.
 * - 2026-11-27T09:52:00+07:00 | v1.5.0-PHASE15 | Bổ sung trạng thái NHAP, lọc 5 tab, GATE1_ELIGIBLE_ROLES.
 * - 2026-11-27T10:02:00+07:00 | v1.5.1-PHASE15-HARDENED |
 *   1. Bổ sung SMALL_TREE_CANCEL_REASON_LABELS (gồm USER_WITHDRAWN -> "Người gửi đã rút yêu cầu")
 *      và ánh xạ dự phòng trong SMALL_TREE_STATUS_LABELS + getCancelReasonLabel() để không bao giờ
 *      fallback về "Chưa rõ" hoặc hiển thị chuỗi kỹ thuật thô.
 *   2. Chuẩn hóa GATE1_MIN_NOTE_LENGTH = 15 đồng nhất giữa SmallTreeMergePanel và EntityResolutionWizard.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4. Bảo toàn getStatusLabel & SMALL_TREE_STATUS_LABELS.
 */

export const SMALL_TREE_STATUS = {
  NHAP: 'NHAP',
  CHO_GHEP: 'CHO_GHEP',
  DA_GHEP: 'DA_GHEP',
  HUY: 'HUY',
};

export const SMALL_TREE_WITHDRAW_REASON = 'USER_WITHDRAWN';

/** Độ dài ghi chú đối chứng Cửa 1 tối thiểu 15 ký tự (đồng nhất toàn hệ thống MFO) */
export const GATE1_MIN_NOTE_LENGTH = 15;

export const SMALL_TREE_STATUS_LABELS = {
  NHAP: 'Bản nháp đang soạn',
  CHO_GHEP: 'Chờ thẩm định & ghép',
  DA_GHEP: 'Đã ghép vào phả đồ chính',
  HUY: 'Đã hủy / Từ chối',
  USER_WITHDRAWN: 'Người gửi đã rút yêu cầu',
};

export const SMALL_TREE_CANCEL_REASON_LABELS = {
  USER_WITHDRAWN: 'Người gửi đã rút yêu cầu',
  ADMIN_REJECTED: 'Quản trị viên từ chối / Hủy',
  GATE1_REJECTED: 'Trưởng chi / Elder không xác nhận vai vế',
};

export const SMALL_TREE_FILTER_TABS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: SMALL_TREE_STATUS.NHAP, label: 'Bản nháp' },
  { key: SMALL_TREE_STATUS.CHO_GHEP, label: 'Chờ ghép' },
  { key: SMALL_TREE_STATUS.DA_GHEP, label: 'Đã ghép' },
  { key: SMALL_TREE_STATUS.HUY, label: 'Đã hủy' },
];

export const GATE1_ELIGIBLE_ROLES = [
  'SYSTEM_ADMIN',
  'CLAN_ADMIN',
  'ELDER',
  'BRANCH_HEAD',
  'TRUONG_HO',
  'TRUONG_TOC',
  'TRUONG_NGANH',
  'TRUONG_CHI',
];

/**
 * Trả về nhãn tiếng Việt chuẩn cho trạng thái Cây Nhỏ (kết hợp phân biệt lý do rút yêu cầu nếu có).
 * Mục đích: Không bao giờ hiển thị chuỗi kỹ thuật thô (HUY / USER_WITHDRAWN / N/A).
 */
export function getStatusLabel(status, cancelReason) {
  if (
    status === SMALL_TREE_STATUS.HUY &&
    cancelReason === SMALL_TREE_WITHDRAW_REASON
  ) {
    return SMALL_TREE_CANCEL_REASON_LABELS.USER_WITHDRAWN;
  }
  return SMALL_TREE_STATUS_LABELS[status] || status || 'Chưa rõ';
}

/**
 * Trả về nhãn tiếng Việt chuẩn cho lý do hủy / rút yêu cầu.
 */
export function getCancelReasonLabel(reason) {
  if (!reason) return 'Chưa có thông tin';
  return SMALL_TREE_CANCEL_REASON_LABELS[reason] || reason;
}
