/**
 * PATH       : src/features/admin/constants/adminMessages.js
 * DATETIME   : 2026-12-25T16:17:03+07:00
 * VERSION    : 1.1.0-SMOKE-IMP11
 * CHANGELOGS:
 * - 2026-12-25T16:17:03+07:00 (1.1.0-SMOKE-IMP11): Bỏ cụm 'phê duyệt thành viên' khỏi ADMIN_PAGE_HELP để khớp danh sách /admin.
 * DESCRIPTION:
 * - Thông điệp elder (TTS / AudioHelp) cho trang /admin.
 */

export const ADMIN_PAGE_HELP =
  'Đây là trang chọn công việc quản trị. Bạn có thể chọn phê duyệt người dùng, cài đặt dòng họ, hoặc các việc khác hiển thị trên danh sách. Cuối trang có nút quay lại, trung tâm quản trị và đăng xuất.';

export const ADMIN_ZONE_WORK =
  'Danh sách công việc. Bấm vào một thẻ để mở việc đó. Mỗi thẻ có tiêu đề và mô tả ngắn.';

export const ADMIN_ZONE_TENANTS =
  'Danh sách dòng họ đang tạm ngưng, chờ kích hoạt. Bấm nút Kích hoạt trên từng dòng họ để chuyển sang hoạt động.';

export const ADMIN_APPROVAL_RP_HELP =
  'Trang phê duyệt người dùng. Tìm kiếm theo tên, điện thoại hoặc email. Bấm xét duyệt trên từng hồ sơ để duyệt, từ chối hoặc yêu cầu bổ sung.';

export const ADMIN_APPROVAL_OP_HELP =
  'Trang phê duyệt thành viên. Chọn hồ sơ để xem chi tiết rồi quyết định duyệt, trả sửa hoặc từ chối.';
