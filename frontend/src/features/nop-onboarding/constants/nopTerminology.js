/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/constants/nopTerminology.js
 * DATETIME   : 2026-12-14T17:45:00+07:00
 * VERSION    : 1.2.0-NOP-V3.1-CTX01-06
 * DESCRIPTION:
 * - Từ điển nguyên văn 100% theo NOP-UXD-001 v3.1.0-FINAL-FROZEN, NOP-DA-001
 *   v3.1.0-FINAL-FROZEN, NOP-BPA-001 v3.1.0-FINAL-FROZEN & Prototype v2.2.
 * - Hỗ trợ đầy đủ 6 ngữ cảnh CTX-01..06 & 5 cấp điểm neo ANC-0..4 / ANC-ROOT.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-29 (Phase 0 blocker patch, CODE-GAP-01 / G-01): Đồng bộ ANCHOR_LEVEL_OPTIONS theo Baseline Hybrid G-01: ANC-2 = SPOUSE_ANCHOR (Nối qua Vợ hoặc Chồng), ANC-3 = PARENT_ANCHOR (Nối dưới Cha hoặc Mẹ) (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T12:05:00+07:00: Khởi tạo nopTerminology.js (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T15:30:00+07:00: Cập nhật nguyên văn Câu 0 -> Câu n (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T17:45:00+07:00: Bổ sung đầy đủ mapping CTX-01..06 và ANCHOR_LEVEL_OPTIONS (ANC-0..4) (Tuân thủ nghiêm ngặt QX Q1-Q4).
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

export const PRE_NOP_Q0_QUESTION =
  'Bác biết đến hệ thống Gia phả số myclan.com.vn này từ đâu ạ?';

export const PRE_NOP_Q0_CHANNEL_OPTIONS = Object.freeze([
  { code: 'a', letter: 'a', label: 'Từ truyền thông (Báo chí, mạng xã hội...) hoặc từ bạn bè' },
  { code: 'c', letter: 'b', label: 'Từ người trong họ' },
  { code: 'd', letter: 'c', label: 'Từ nguồn khác' },
]);

export const PRE_NOP_Q1_QUESTION =
  'Hôm nay Bác vào hệ thống để thực hiện việc gì ạ?';

export const PRE_NOP_Q1_PURPOSE_OPTIONS = Object.freeze([
  {
    code: 'join',
    letter: 'a',
    label: 'Tôi muốn xin gia nhập vào một dòng họ đã có trên hệ thống',
  },
  {
    code: 'setup',
    letter: 'b',
    label: 'Tôi muốn lập một cây gia phả hoàn toàn mới cho dòng họ của mình',
  },
  {
    code: 'proxy',
    letter: 'c',
    label:
      'Tôi khai hộ hồ sơ cho người thân cao tuổi (Dành cho thành viên đã có trong hệ thống)',
  },
]);

export const PRE_NOP_Q1_PROXY_LOCKED_NOTICE =
  'ℹ️ Lưu ý: Chức năng Khai hộ chỉ mở khi Bác đăng nhập bằng tài khoản thành viên đã gắn với một dòng họ.';

export const PRE_NOP_Q2_QUESTION =
  'Dòng họ mà Bác đang muốn gia nhập (hoặc lập mới) có quan hệ thế nào với Bác ạ?';

export const PRE_NOP_Q2_SUBTITLE =
  'Câu trả lời giúp hệ thống gợi ý đúng vị trí nối cây gia phả cho Bác:';

export const PRE_NOP_Q2_RELATION_OPTIONS = Object.freeze([
  { code: 'noi', letter: 'a', label: 'Dòng họ bên Nội (Họ của Cha / Ông nội)' },
  { code: 'ngoai', letter: 'b', label: 'Dòng họ bên Ngoại (Họ của Mẹ / Ông ngoại)' },
  { code: 'vo_chong', letter: 'c', label: 'Dòng họ bên Vợ / Chồng (Nhà chồng / Nhà vợ)' },
]);

export const CLAN_RELATION_LABELS = Object.freeze({
  noi: 'Dòng họ bên Nội (Họ của Cha / Ông nội)',
  ngoai: 'Dòng họ bên Ngoại (Họ của Mẹ / Ông ngoại)',
  vo_chong: 'Dòng họ bên Vợ / Chồng (Nhà chồng / Nhà vợ)',
  dau_re: 'Dòng họ của Con dâu / Con rể (Họ thông gia)',
});

export const PRE_NOP_Q3_QUESTION =
  'Bác đã thấy tên mình có sẵn trên cây gia phả của dòng họ này chưa ạ?';

export const PRE_NOP_Q3_TREE_PRESENCE_OPTIONS = Object.freeze([
  {
    code: 'on_tree',
    letter: 'a',
    label: 'Đã thấy tên tôi có sẵn trên cây rồi, tôi muốn nhận lại hồ sơ của mình',
  },
  {
    code: 'not_on_tree',
    letter: 'b',
    label: 'Chưa thấy tên tôi trên cây, tôi muốn khai báo hồ sơ mới',
  },
]);

export const PRE_NOP_QN_TITLE = 'Xác nhận Quy chế của hệ thống myclan.com.vn';

export const PRE_NOP_QN_CHECKBOX_LABEL =
  'Bác xác nhận đã đọc Quy chế của hệ thống và xác nhận đã hiểu và cam kết tuân thủ vô điều kiện.';

export const PRE_NOP_QN_TERMS_SUMMARY = Object.freeze([
  '1. Mọi thông tin khai báo trên hệ thống phải trung thực, tôn trọng truyền thống và pháp luật.',
  '2. Không mạo danh hoặc xâm phạm quyền riêng tư của thành viên khác.',
  '3. Ban Quản trị từng dòng họ có quyền thẩm định hồ sơ gia nhập dòng họ mình.',
]);

/**
 * Các lựa chọn cách nối cây gia phả (ANC-0, ANC-2, ANC-3, ANC-4) theo NOP-BPA-001 Mục 2
 */
export const ANCHOR_LEVEL_OPTIONS = Object.freeze([
  {
    code: 'ANC-2',
    label: 'Nối qua Vợ hoặc Chồng đã có trên cây gia phả',
    description: 'Dành cho Con dâu / Con rể nối vào họ nhà Chồng hoặc nhà Vợ.',
  },
  {
    code: 'ANC-3',
    label: 'Nối dưới Cha hoặc Mẹ đã có trên cây gia phả',
    description: 'Đã biết Cha hoặc Mẹ có tên trong sổ họ.',
  },
  {
    code: 'ANC-4',
    label: 'Nối qua Ông hoặc Bà đời trên đã có trên cây gia phả',
    description: 'Nhớ tên Ông hoặc Bà ở đời trên để Ban Quản trị nối cầu trung gian.',
  },
  {
    code: 'ANC-0',
    label: 'Chưa tìm thấy người thân trong sổ họ để nối vào cây gia phả',
    description: 'Ban Quản trị sẽ tạo cụm gia đình độc lập tối đa 5 đời để bác tự nối sau.',
  },
]);

/**
 * Ánh xạ câu trả lời Pre-NOP sang đầy đủ 6 ngữ cảnh CTX-01..06 theo NOP-DA-001 & NOP-BPA-001
 */
export function resolveTriageContext(answers = {}, flags = {}) {
  const { purpose, treePresence, clanRelation } = answers;
  const { isAuthenticatedEeu = false, isRevision = false } = flags;

  if (isRevision) {
    return {
      contextCode: 'CTX-06',
      anchorType: treePresence === 'on_tree' ? 'ANC-1' : 'ANC-0',
      caseType: purpose === 'setup' ? 'CLAN_SETUP' : 'MEMBER_JOIN',
      mode: purpose === 'setup' ? 'ROOT_INIT' : 'NEW_PROFILE',
      naturalTitle: 'Bổ sung hồ sơ theo góp ý của Ban Quản trị',
      relationLabel: CLAN_RELATION_LABELS[clanRelation] || '',
    };
  }

  if (purpose === 'setup') {
    return {
      contextCode: 'CTX-05',
      anchorType: 'ANC-ROOT',
      caseType: 'CLAN_SETUP',
      mode: 'ROOT_INIT',
      naturalTitle: 'Sáng lập dòng họ mới',
      relationLabel: CLAN_RELATION_LABELS[clanRelation] || '',
    };
  }

  if (purpose === 'proxy') {
    return {
      contextCode: 'CTX-03',
      anchorType: treePresence === 'on_tree' ? 'ANC-1' : 'ANC-0',
      caseType: 'MEMBER_JOIN',
      mode: 'PROXY_REGISTER',
      naturalTitle: 'Khai hộ hồ sơ cho người thân cao tuổi',
      relationLabel: CLAN_RELATION_LABELS[clanRelation] || '',
    };
  }

  if (isAuthenticatedEeu) {
    return {
      contextCode: 'CTX-04',
      anchorType: treePresence === 'on_tree' ? 'ANC-1' : 'ANC-0',
      caseType: 'MULTI_HOME_JOIN',
      mode: treePresence === 'on_tree' ? 'SELF_CLAIM' : 'NEW_PROFILE',
      naturalTitle: 'Thành viên xin gia nhập thêm dòng họ khác',
      relationLabel: CLAN_RELATION_LABELS[clanRelation] || '',
    };
  }

  if (treePresence === 'on_tree') {
    return {
      contextCode: 'CTX-02',
      anchorType: 'ANC-1',
      caseType: 'MEMBER_JOIN',
      mode: 'SELF_CLAIM',
      naturalTitle: 'Nhận lại hồ sơ có sẵn trên cây gia phả',
      relationLabel: CLAN_RELATION_LABELS[clanRelation] || '',
    };
  }

  return {
    contextCode: 'CTX-01',
    anchorType: 'ANC-0',
    caseType: 'MEMBER_JOIN',
    mode: 'NEW_PROFILE',
    naturalTitle: 'Xin gia nhập dòng họ (Khai báo hồ sơ mới)',
    relationLabel: CLAN_RELATION_LABELS[clanRelation] || '',
  };
}

export const NOP_NATURAL_ERROR_MESSAGES = Object.freeze({
  ACTIVE_CASE_LIMIT_EXCEEDED: {
    title: 'Bác đang có một hồ sơ chưa hoàn tất',
    message:
      'Bác hiện đang có một hồ sơ chưa hoàn tất xét duyệt. Mời Bác hoàn thành hoặc chờ Ban Quản trị xử lý xong hồ sơ này trước khi tạo hồ sơ mới.',
  },
  PROXY_REQUIRES_ACTIVE_EEU: {
    title: 'Chưa đủ điều kiện khai hộ người thân',
    message:
      'Chức năng Khai hộ chỉ mở khi Bác đăng nhập bằng tài khoản thành viên đã gắn với một dòng họ.',
  },
  CLAN_SETUP_PHONE_AND_EMAIL_REQUIRED: {
    title: 'Cần đủ cả Số điện thoại và Email',
    message:
      'Để đảm bảo an toàn cho người đứng đầu lập dòng họ mới, Bác vui lòng nhập đầy đủ cả Số điện thoại và địa chỉ Email.',
  },
  DRAFT_VERSION_CONFLICT: {
    title: 'Hồ sơ vừa được cập nhật ở nơi khác',
    message:
      'Nội dung hồ sơ nháp của Bác vừa có thay đổi từ một cửa sổ hoặc thiết bị khác. Bác có muốn ghi đè bằng thông tin hiện tại trên màn hình này không?',
  },
  ACCOUNT_NEEDS_REVISION_LOCK: {
    title: 'Ban Quản trị mời Bác bổ sung thông tin',
    message:
      'Hồ sơ gia nhập của Bác đang cần bổ sung thêm thông tin theo góp ý của Ban Quản trị dòng họ.',
  },
  ONBOARDING_PROFILE_INCOMPLETE: {
    title: 'Thông tin hồ sơ chưa đầy đủ',
    message:
      'Bác vui lòng kiểm tra và điền nốt các mục bắt buộc trước khi gửi hồ sơ.',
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

  const mapped =
    NOP_NATURAL_ERROR_MESSAGES[code] || NOP_NATURAL_ERROR_MESSAGES.DEFAULT;
  const serverFriendlyMsg =
    err?.response?.data?.error?.message ||
    err?.response?.data?.message ||
    '';

  const containsRawTechCode =
    /\b(HTTP|400|403|404|409|422|423|429|500|CTX-|ANC-|ERR_|SQL|PRISMA)\b/i.test(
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
