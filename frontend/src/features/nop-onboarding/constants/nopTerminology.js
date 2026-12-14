/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/constants/nopTerminology.js
 * DATETIME   : 2026-12-14T12:05:00+07:00
 * VERSION    : 1.0.0-NOP-V3.1-SLICE3
 * DESCRIPTION:
 * - Từ điển thuật ngữ tiếng Việt tự nhiên (EGAL-CED) cho toàn bộ luồng NOP v3.1.0.
 * - Tuyệt đối KHÔNG để lộ mã kỹ thuật (CTX-01..06, ANC-0..4) hay mã HTTP
 *   (400, 403, 409, 422, 423, 429) ra giao diện người cao tuổi.
 * - Định nghĩa đầy đủ Pre-NOP Triage (Câu 0 -> Câu n) và 5 nhãn vai trò thân
 *   nhân trung tính (Cha, Mẹ, Ông, Bà, Vợ / Chồng).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:05:00+07:00: Khởi tạo nopTerminology.js chuẩn tiếng Việt tự nhiên (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

export const NEUTRAL_RELATIVE_LABELS = Object.freeze({
  CHA: 'Cha',
  ME: 'Mẹ',
  ONG: 'Ông',
  BA: 'Bà',
  VO_CHONG: 'Vợ / Chồng',
});

export const NEUTRAL_RELATIVE_ITEMS = Object.freeze([
  { role: 'CHA', title: 'Thông tin của Cha', defaultGender: 'NAM' },
  { role: 'ME', title: 'Thông tin của Mẹ', defaultGender: 'NU' },
  { role: 'ONG', title: 'Thông tin của Ông', defaultGender: 'NAM' },
  { role: 'BA', title: 'Thông tin của Bà', defaultGender: 'NU' },
  { role: 'VO_CHONG', title: 'Thông tin của Vợ / Chồng', defaultGender: 'NU' },
]);

/**
 * Câu 0: Nguồn kênh biết tới hệ thống (a / b / c / d)
 */
export const PRE_NOP_Q0_CHANNEL_OPTIONS = Object.freeze([
  {
    code: 'a',
    label: 'Được người thân hoặc Ban Quản trị dòng họ giới thiệu',
    description: 'Bác nhận được lời mời, mã số dòng họ hoặc đường dẫn từ người trong họ.',
  },
  {
    code: 'b',
    label: 'Tự tìm kiếm thông tin dòng họ trên mạng / Zalo / Facebook',
    description: 'Bác chủ động tìm tên dòng họ hoặc quê quán trên trang Gia Phả Số.',
  },
  {
    code: 'c',
    label: 'Đại diện dòng họ muốn lập gia phả số mới cho họ mình',
    description: 'Bác là Trưởng họ, Trưởng chi hoặc người được giao lập sổ gia phả mới.',
  },
  {
    code: 'd',
    label: 'Kênh khác (họp họ, sự kiện truyền thống, tài liệu giấy)',
    description: 'Bác biết tới hệ thống qua buổi họp họ hoặc tờ hướng dẫn của dòng họ.',
  },
]);

/**
 * Câu 1: Mục đích thực hiện (join / setup / proxy)
 */
export const PRE_NOP_Q1_PURPOSE_OPTIONS = Object.freeze([
  {
    code: 'join',
    label: 'Xin gia nhập vào dòng họ đã có trên hệ thống',
    description: 'Dòng họ của bác đã được khởi tạo trên Gia Phả Số và bác muốn kết nối hồ sơ của mình.',
  },
  {
    code: 'setup',
    label: 'Khởi tạo không gian gia phả cho dòng họ mới',
    description: 'Dòng họ của bác chưa có trên hệ thống và bác đứng ra lập mới từ đầu.',
  },
  {
    code: 'proxy',
    label: 'Khai hộ hồ sơ cho người thân trong dòng họ',
    description: 'Bác đã là thành viên chính thức và muốn khai báo giúp cha mẹ, ông bà hoặc con cháu.',
  },
]);

/**
 * Câu 2: Quan hệ với dòng họ (noi / ngoai / vo_chong / dau_re)
 */
export const PRE_NOP_Q2_RELATION_OPTIONS = Object.freeze([
  {
    code: 'noi',
    label: 'Con cháu nội tộc (mang huyết thống chính của dòng họ)',
    description: 'Bác thuộc dòng dõi trực hệ bên nội của dòng họ này.',
  },
  {
    code: 'ngoai',
    label: 'Con cháu ngoại tộc (con của con gái trong họ)',
    description: 'Mẹ hoặc bà của bác là người thuộc dòng họ này.',
  },
  {
    code: 'vo_chong',
    label: 'Vợ hoặc Chồng của thành viên trong dòng họ',
    description: 'Bác kết hôn với người thuộc dòng họ và muốn gắn kết vào gia phả.',
  },
  {
    code: 'dau_re',
    label: 'Con dâu / Con rể hoặc thân nhân gia đình',
    description: 'Bác là dâu, rể trong đại gia đình của dòng họ.',
  },
]);

/**
 * Câu 3: Hiện trạng hồ sơ trên cây gia phả (on_tree / not_on_tree)
 */
export const PRE_NOP_Q3_TREE_PRESENCE_OPTIONS = Object.freeze([
  {
    code: 'on_tree',
    label: 'Tên của tôi đã được ghi trên cây gia phả của dòng họ',
    description: 'Ban Quản trị đã nhập sẵn tên bác trên cây và bác muốn nhận lại đúng hồ sơ đó.',
  },
  {
    code: 'not_on_tree',
    label: 'Tên của tôi chưa có trên cây gia phả (cần thêm mới)',
    description: 'Bác muốn khai báo mới thông tin bản thân và người thân để Ban Quản trị ghép vào cây.',
  },
]);

/**
 * Ánh xạ câu trả lời Pre-NOP (Câu 0 -> Câu 3) sang ngữ cảnh nội bộ & điểm neo (ẩn hoàn toàn với người dùng)
 */
export function resolveTriageContext(answers = {}) {
  const { purpose, treePresence } = answers;

  if (purpose === 'setup') {
    return {
      contextCode: 'CTX-05',
      anchorType: 'ANC-1',
      caseType: 'CLAN_SETUP',
      naturalTitle: 'Khởi tạo dòng họ mới',
    };
  }

  if (purpose === 'proxy') {
    return {
      contextCode: 'CTX-03',
      anchorType: treePresence === 'on_tree' ? 'ANC-1' : 'ANC-0',
      caseType: 'MEMBER_JOIN',
      naturalTitle: 'Khai hộ hồ sơ cho người thân',
    };
  }

  if (treePresence === 'on_tree') {
    return {
      contextCode: 'CTX-02',
      anchorType: 'ANC-1',
      caseType: 'MEMBER_JOIN',
      naturalTitle: 'Nhận hồ sơ có sẵn trên cây gia phả',
    };
  }

  return {
    contextCode: 'CTX-04',
    anchorType: 'ANC-0',
    caseType: 'MEMBER_JOIN',
    naturalTitle: 'Đăng ký gia nhập thành viên mới',
  };
}

/**
 * Từ điển ánh xạ mã lỗi sang ngôn ngữ tiếng Việt đời thường, không lộ mã HTTP/kỹ thuật
 */
export const NOP_NATURAL_ERROR_MESSAGES = Object.freeze({
  ACTIVE_CASE_LIMIT_EXCEEDED: {
    title: 'Bác đang có một hồ sơ chưa hoàn tất',
    message:
      'Hệ thống ghi nhận bác đang có một hồ sơ gia nhập hoặc lập dòng họ đang chờ xử lý. Bác vui lòng mở tiếp hồ sơ đó thay vì tạo thêm hồ sơ mới.',
  },
  PROXY_REQUIRES_ACTIVE_EEU: {
    title: 'Chưa đủ điều kiện khai hộ người thân',
    message:
      'Chức năng khai hộ chỉ mở cho thành viên đã được duyệt chính thức trong dòng họ. Nếu bác mới tham gia lần đầu, vui lòng chọn mục xin gia nhập cho chính mình trước.',
  },
  CLAN_SETUP_PHONE_AND_EMAIL_REQUIRED: {
    title: 'Cần đủ cả Số điện thoại và Email',
    message:
      'Để đảm bảo an toàn cho người đứng đầu lập dòng họ mới, bác vui lòng nhập đầy đủ cả Số điện thoại và địa chỉ Email.',
  },
  DRAFT_VERSION_CONFLICT: {
    title: 'Hồ sơ vừa được cập nhật ở nơi khác',
    message:
      'Nội dung hồ sơ nháp của bác vừa có thay đổi từ một cửa sổ hoặc thiết bị khác. Bác có muốn ghi đè bằng thông tin hiện tại trên màn hình này không?',
  },
  ACCOUNT_NEEDS_REVISION_LOCK: {
    title: 'Ban Quản trị mời bác bổ sung thông tin',
    message:
      'Hồ sơ của bác đã được Ban Quản trị xem qua và có lời nhắn bổ sung. Bác vui lòng cập nhật lại thông tin rồi gửi lại nhé.',
  },
  ONBOARDING_PROFILE_INCOMPLETE: {
    title: 'Thông tin hồ sơ chưa đầy đủ',
    message:
      'Bác vui lòng kiểm tra và điền nốt các mục có dấu sao đỏ bắt buộc trước khi gửi hồ sơ.',
  },
  DEFAULT: {
    title: 'Chưa thể thực hiện lúc này',
    message:
      'Hệ thống đang gặp gián đoạn nhẹ khi lưu thông tin. Bác vui lòng kiểm tra kết nối mạng và bấm thử lại.',
  },
});

export function mapNopErrorToNaturalText(err) {
  const code =
    err?.response?.data?.error?.code ||
    err?.response?.data?.code ||
    err?.code ||
    'DEFAULT';

  const mapped = NOP_NATURAL_ERROR_MESSAGES[code] || NOP_NATURAL_ERROR_MESSAGES.DEFAULT;
  const serverFriendlyMsg =
    err?.response?.data?.error?.message ||
    err?.response?.data?.message ||
    '';

  // Chỉ ưu tiên message từ server nếu là tiếng Việt rõ ràng và không chứa mã lỗi kỹ thuật thô
  const containsRawTechCode = /\b(HTTP|400|403|404|409|422|423|429|500|CTX-|ANC-|ERR_|SQL|PRISMA)\b/i.test(
    serverFriendlyMsg
  );

  return {
    title: mapped.title,
    message:
      serverFriendlyMsg && !containsRawTechCode
        ? serverFriendlyMsg
        : mapped.message,
    isVersionConflict: code === 'DRAFT_VERSION_CONFLICT',
  };
}
