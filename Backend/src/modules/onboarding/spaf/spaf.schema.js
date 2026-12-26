/**
 * ============================================================================
 * PATH       : src/modules/onboarding/spaf/spaf.schema.js
 * DATETIME   : 2026-12-14T11:40:00+07:00
 * VERSION    : 1.0.1-NOP-V3.1-SLICE1
 * DESCRIPTION:
 * - Định nghĩa JSON Schema & bộ kiểm tra hợp lệ cho SPF (12 trường chuẩn SAMF)
 *   và SPAF v2.0-NOP (Standard Person Application Format).
 * - Hỗ trợ 5 vai trò thân nhân trung tính (CHA, ME, ONG, BA, VO_CHONG) kèm
 *   cờ is_unknown và người đã mất không có tài khoản.
 * - Kiểm tra ràng buộc kép Phone + Email đối với CLAN_SETUP (CTX-05).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T11:10:00+07:00: Khởi tạo spaf.schema.js cho NOP v3.1.0 Slice 1 (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T11:40:00+07:00: Chuẩn hóa biến thông báo lỗi trước khi push vào mảng errors để tránh rủi ro mất ngoặc mở (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-26T23:45:00+07:00: [AMEND-MFO-2026-02-NOP-HANDOFF-GATE-Frozen V1.2] Bổ sung ANC-ROOT và các alias điểm neo (UNANCHORED_5L, SELF_ANCHOR, SPOUSE_ANCHOR, PARENT_ANCHOR, ANCESTOR_ANCHOR, CLAN_SETUP) vào VALID_ANCHOR_TYPES để khớp SPAF hiện hành; việc kiểm tra hợp lệ cuối cùng do resolveMfoFlowFromNop thực hiện Fail-Closed (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

const SPAF_SCHEMA_VERSION = '2.0-NOP';

const NEUTRAL_RELATIVE_ROLES = Object.freeze([
  'CHA',
  'ME',
  'ONG',
  'BA',
  'VO_CHONG',
]);

const VALID_CONTEXT_CODES = Object.freeze([
  'CTX-01', // Gia nhập mới vào nhánh đã có trên cây
  'CTX-02', // Tự nhận hồ sơ có sẵn trên cây (Self-Claim)
  'CTX-03', // Khai hộ thành viên (EEU Proxy - chỉ dành cho EEU đã có >= 1 active link)
  'CTX-04', // Gia nhập chưa xác định điểm neo (ANC-0)
  'CTX-05', // Khởi tạo dòng họ mới (CLAN_SETUP)
  'CTX-06', // Khôi phục / Tranh chấp quyền quản trị
]);

const VALID_ANCHOR_TYPES = Object.freeze([
  'ANC-0',
  'ANC-1',
  'ANC-2',
  'ANC-3',
  'ANC-4',
  'ANC-ROOT', // [AMEND-MFO-2026-02 V1.2] CLAN_SETUP (CTX-05) khai báo anchor_level = 'ANC-ROOT'
  // [AMEND-MFO-2026-02 V1.2] Alias điểm neo -> được map sang ANC-x bởi resolveMfoFlowFromNop
  'UNANCHORED_5L',
  'SELF_ANCHOR',
  'SPOUSE_ANCHOR',
  'PARENT_ANCHOR',
  'ANCESTOR_ANCHOR',
  'CLAN_SETUP',
]);

/**
 * 12 trường SPF lõi khớp với StandardMemberForm (SAMF) + định danh liên hệ
 */
const SPF_CORE_FIELDS = Object.freeze([
  'full_name',
  'gender',
  'is_alive',
  'birth_date',
  'death_date',
  'is_clan',
  'child_type',
  'alias',
  'origin_address',
  'residence_address',
  'contact',
  'note',
]);

/**
 * - Mục đích: Kiểm tra tính hợp lệ của khối dữ liệu SPAF v2.0-NOP trước khi lưu nháp hoặc nộp duyệt.
 * - Lý do: Đảm bảo toàn vẹn dữ liệu SPAF lưu trong onboarding_cases.metadata.spaf và ngăn chặn
 *          sai lệch định dạng khi bàn giao sang MFO (MFO_BOOTSTRAP_SEED).
 * - Cách giải quyết: Kiểm tra schema_version, 12 trường SPF lõi, danh sách 5 nhãn thân nhân trung tính
 *                   và điều kiện kép Phone + Email bắt buộc đối với CTX-05 (CLAN_SETUP).
 *
 * @param {object} spaf
 * @param {{ strict?: boolean }} [options={}]
 * @returns {{ valid: boolean, errors: string[] }}
 */
function validateSpafPayload(spaf, options = {}) {
  const { strict = false } = options;
  const errors = [];

  if (!spaf || typeof spaf !== 'object' || Array.isArray(spaf)) {
    return { valid: false, errors: ['Dữ liệu SPAF phải là một đối tượng hợp lệ.'] };
  }

  if (spaf.schema_version !== SPAF_SCHEMA_VERSION) {
    const versionMsg = 'Phiên bản schema SPAF không hợp lệ: yêu cầu ' + SPAF_SCHEMA_VERSION + '.';
    errors.push(versionMsg);
  }

  if (!spaf.spf || typeof spaf.spf !== 'object') {
    errors.push('Thiếu khối dữ liệu lõi spf (12 trường).');
  } else {
    for (const field of SPF_CORE_FIELDS) {
      if (!(field in spaf.spf)) {
        const missingFieldMsg = 'Thiếu trường SPF bắt buộc: ' + field + '.';
        errors.push(missingFieldMsg);
      }
    }

    if (strict) {
      const fullName = String(spaf.spf.full_name || '').trim();
      if (fullName.length < 2) {
        errors.push('Họ và tên khai sinh phải có ít nhất 2 ký tự.');
      }

      if (!['NAM', 'NU', 'KHAC'].includes(spaf.spf.gender)) {
        errors.push('Giới tính không hợp lệ (chỉ nhận NAM, NU, KHAC).');
      }

      if (spaf.context_code === 'CTX-05') {
        const phone = String(spaf.spf.contact?.phone || '').trim();
        const email = String(spaf.spf.contact?.email || '').trim();
        if (!phone || !email) {
          errors.push(
            'Khởi tạo dòng họ mới (CLAN_SETUP) bắt buộc cung cấp đầy đủ cả Số điện thoại và Email.'
          );
        }
      }
    }
  }

  if (spaf.context_code && !VALID_CONTEXT_CODES.includes(spaf.context_code)) {
    const invalidCtxMsg = 'Mã ngữ cảnh không hợp lệ: ' + spaf.context_code + '.';
    errors.push(invalidCtxMsg);
  }

  if (spaf.anchor_type && !VALID_ANCHOR_TYPES.includes(spaf.anchor_type)) {
    const invalidAnchorMsg = 'Loại điểm neo không hợp lệ: ' + spaf.anchor_type + '.';
    errors.push(invalidAnchorMsg);
  }

  if (!Array.isArray(spaf.relatives)) {
    errors.push('Danh sách thân nhân (relatives) phải là một mảng.');
  } else {
    spaf.relatives.forEach((rel, index) => {
      if (!rel || typeof rel !== 'object') {
        const invalidRelMsg = 'Bản ghi thân nhân tại vị trí ' + index + ' không hợp lệ.';
        errors.push(invalidRelMsg);
        return;
      }
      if (!NEUTRAL_RELATIVE_ROLES.includes(rel.role)) {
        const invalidRoleMsg =
          'Thân nhân tại vị trí ' +
          index +
          ' dùng nhãn vai trò không hợp lệ (' +
          rel.role +
          '). Chỉ chấp nhận: ' +
          NEUTRAL_RELATIVE_ROLES.join(', ') +
          '.';
        errors.push(invalidRoleMsg);
      }
      if (strict && !rel.is_unknown && !String(rel.full_name || '').trim()) {
        const missingNameMsg =
          'Vui lòng nhập họ tên cho thân nhân (' + rel.role + ') hoặc đánh dấu Không biết.';
        errors.push(missingNameMsg);
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

module.exports = {
  SPAF_SCHEMA_VERSION,
  NEUTRAL_RELATIVE_ROLES,
  VALID_CONTEXT_CODES,
  VALID_ANCHOR_TYPES,
  SPF_CORE_FIELDS,
  validateSpafPayload,
};
