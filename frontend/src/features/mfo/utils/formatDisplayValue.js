/**
 * =============================================================================
 * PATH        : src/features/mfo/utils/formatDisplayValue.js
 * DATETIME    : 2026-11-27T10:02:00+07:00
 * VERSION     : 1.0.1-PHASE15
 * DESCRIPTION : Bộ tiện ích chuẩn hóa nhãn hiển thị thân thiện với người cao tuổi (EEU / Elder).
 *               Cấm tuyệt đối hiển thị giá trị thô null, undefined, N/A trên toàn bộ phân hệ MFO.
 * CHANGELOGS  :
 * - 2026-11-27T09:52:00+07:00 | v1.0.0-PHASE15 | Khởi tạo theo Từ điển Nhãn Hiển thị UI
 *   (PLAN-MFO-2026-SCREEN-DESIGN V2.0 Mục 4).
 * - 2026-11-27T10:02:00+07:00 | v1.0.1-PHASE15 | Cập nhật timestamp đồng bộ gói bàn giao v2.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4. Không phỏng đoán.
 */

export function formatDisplayValue(value, variant = 'short', customFallback) {
  const fallbackMap = {
    short: 'Chưa rõ',
    long: 'Chưa có thông tin',
    table: '—',
  };
  const fallback = customFallback ?? fallbackMap[variant] ?? 'Chưa rõ';

  if (value === null || value === undefined) {
    return fallback;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (
      trimmed === '' ||
      trimmed.toLowerCase() === 'null' ||
      trimmed.toLowerCase() === 'undefined' ||
      trimmed.toLowerCase() === 'n/a'
    ) {
      return fallback;
    }
    return trimmed;
  }

  if (typeof value === 'number') {
    return Number.isNaN(value) ? fallback : String(value);
  }

  return String(value);
}

export function formatDisplayYear(rawDateOrYear) {
  if (rawDateOrYear === null || rawDateOrYear === undefined || rawDateOrYear === '') {
    return 'Chưa rõ';
  }
  const str = String(rawDateOrYear).trim();
  const yearMatch = str.match(/^(\d{4})/);
  if (yearMatch) {
    return yearMatch[1];
  }
  return formatDisplayValue(str, 'short');
}
