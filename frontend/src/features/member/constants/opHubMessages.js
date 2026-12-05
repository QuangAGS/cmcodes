/**
 * ============================================================================
 * PATH       : src/features/member/constants/opHubMessages.js
 * DATETIME   : 2026-12-04T10:05:00+07:00
 * VERSION    : 1.1.0-ISO29148-UAT-IMP1
 * DESCRIPTION:
 * - Từ điển thông báo & nội dung hướng dẫn bằng giọng nói cục bộ (Local UI Messages)
 *   cho trang /op (OpHubPage), tách bạch hoàn toàn với thông báo lỗi tập trung
 *   từ Backend (BE -> FE qua PersistentMessageBanner).
 * - Thống nhất thuật ngữ "Nhánh phả hệ" cho người dùng cuối (EU).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-04T09:40:00+07:00 (1.0.0): Khởi tạo từ điển thông báo cục bộ /op.
 * - 2026-12-04T10:05:00+07:00 (1.1.0): Thống nhất thuật ngữ "Ghi chép nhánh phả hệ"
 *   và loại bỏ khối nút trùng lặp dư thừa.
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

export const OP_HUB_CARDS = {
  MFO_CONTRIBUTION: {
    title: 'Ghi chép nhánh phả hệ',
    statusReadyLabel: 'Sẵn sàng ghi chép',
    voiceText:
      'Mục ghi chép nhánh phả hệ. Bác bấm Mở ra để tạo mới hồ sơ nhánh phả hệ trong phạm vi năm đời trực hệ, hoặc xem lại tiến độ và tiếp tục chỉnh sửa hồ sơ nhánh phả hệ đang làm dở.',
    adminShortcutLabel: 'Mở khu vực Ban Quản trị dòng họ',
  },
  PERSONAL_PROFILE: {
    title: 'Hồ sơ cá nhân & tiểu sử của tôi',
    statusCompleteLabel: 'Đã có thông tin cơ bản',
    statusIncompleteLabel: 'Cần bổ sung thêm thông tin',
    voiceText:
      'Mục hồ sơ cá nhân và tiểu sử của tôi. Bác bấm Mở ra, sau đó chọn từng mục như Họ tên, Ngày sinh, Liên lạc, Địa chỉ, Tiểu sử hoặc Thành tựu để xem và cập nhật thông tin của mình.',
    selectLabel: 'Chọn mục thông tin muốn xem hoặc sửa',
    selectPlaceholder: 'Bấm để chọn mục...',
    saveButtonIdle: 'Lưu thông tin mục này',
    saveButtonBusy: 'Đang lưu thông tin...',
  },
};

export const OP_HUB_LOCAL_ALERTS = {
  PROFILE_SAVED: {
    type: 'success',
    mode: 'inline',
    title: 'Đã lưu thông tin hồ sơ',
    message: 'Thông tin của bác đã được cập nhật vào sổ dòng họ.',
  },
  ACHIEVEMENT_MISSING_REQUIRED: {
    type: 'warning',
    mode: 'inline',
    title: 'Còn thiếu thông tin bắt buộc',
    message: 'Bác vui lòng nhập tên thành tích và năm đạt được trước khi lưu.',
  },
  ACHIEVEMENT_UPDATED: {
    type: 'success',
    mode: 'inline',
    title: 'Đã cập nhật thành tích',
    message: 'Nội dung thành tích của bác đã được lưu lại.',
  },
  ACHIEVEMENT_CREATED: {
    type: 'success',
    mode: 'inline',
    title: 'Đã thêm thành tích mới',
    message: 'Thành tích mới đã được ghi nhận vào hồ sơ của bác.',
  },
  ACHIEVEMENT_DELETED: {
    type: 'success',
    mode: 'inline',
    title: 'Đã gỡ thành tích',
    message: 'Thành tích đã được xóa khỏi hồ sơ của bác.',
  },
  ACHIEVEMENT_CONFIRM_DELETE: 'Bác có chắc muốn xóa thành tích này không?',
};
