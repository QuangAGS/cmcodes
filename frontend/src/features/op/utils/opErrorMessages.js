/**
 * =============================================================================
 * PATH        : src/features/op/utils/opErrorMessages.js
 * DATETIME    : 2026-12-26T10:47:34+07:00
 * VERSION     : 1.0.0-OP-SSOT
 * DESCRIPTION : Trung tâm diễn dịch thông báo lỗi từ Backend cho khu vực /op/*.
 *               Không để lộ lỗi kỹ thuật (500, stacktrace, tên biến JS) ra màn hình.
 * =============================================================================
 */

const STATUS_FALLBACK_MAP = {
  400: 'Thông tin gửi lên chưa hợp lệ. Bác vui lòng kiểm tra lại.',
  401: 'Phiên đăng nhập đã hết hạn. Bác vui lòng đăng nhập lại.',
  403: 'Bác không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy dữ liệu yêu cầu hoặc dữ liệu đã được gỡ bỏ.',
  409: 'Dữ liệu đang được xử lý đồng thời. Bác vui lòng tải lại và thử lại.',
  422: 'Dữ liệu chưa đúng quy định. Bác vui lòng kiểm tra lại các trường bắt buộc.',
};

export function getOpErrorMessage(error, fallback = 'Không thể thực hiện thao tác lúc này. Vui lòng thử lại.') {
  const status = error?.response?.status ?? error?.status ?? 0;
  const serverMsg = String(error?.response?.data?.message || '').trim();

  if (status >= 500) {
    return 'Hệ thống đang gặp sự cố khi xử lý. Bác vui lòng thử lại sau ít phút.';
  }

  if (serverMsg && !/ReferenceError|TypeError|Prisma|undefined|null is not/i.test(serverMsg)) {
    return serverMsg;
  }

  if (STATUS_FALLBACK_MAP[status]) {
    return STATUS_FALLBACK_MAP[status];
  }

  return fallback;
}
