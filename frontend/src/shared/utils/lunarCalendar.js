/**
 * PATH       : frontend/src/shared/utils/lunarCalendar.js
 * DATETIME   : 2026-12-09T17:15:00+07:00
 * VERSION    : v2.0.0-VN-LUNAR-MATH60-AUTO
 * DESCRIPTION:
 *   - Quy đổi Âm lịch <-> Dương lịch chuẩn múi giờ Việt Nam (UTC+7, thuật toán Hồ Ngọc Đức).
 *   - Công thức toán học Lục thập hoa giáp tự động sinh vòng 0..N_max theo thời gian thực
 *     (Mốc Vòng 0 = Giáp Tý 784 SCN; sang năm 2044 tự động tăng lên Vòng 21).
 */

const PI = Math.PI;

export const CYCLE_BASE_YEAR = 784; // Vòng 0: 784 - 843 (Khởi đầu Giáp Tý = 784 SCN)

export const ORDERED_STEMS = [
  { index: 0, name: 'Giáp', polarity: 0 },
  { index: 1, name: 'Ất', polarity: 1 },
  { index: 2, name: 'Bính', polarity: 0 },
  { index: 3, name: 'Đinh', polarity: 1 },
  { index: 4, name: 'Mậu', polarity: 0 },
  { index: 5, name: 'Kỷ', polarity: 1 },
  { index: 6, name: 'Canh', polarity: 0 },
  { index: 7, name: 'Tân', polarity: 1 },
  { index: 8, name: 'Nhâm', polarity: 0 },
  { index: 9, name: 'Quý', polarity: 1 },
];

export const ORDERED_BRANCHES = [
  { index: 0, chi: 'Tý', animal: 'Chuột', polarity: 0 },
  { index: 1, chi: 'Sửu', animal: 'Trâu', polarity: 1 },
  { index: 2, chi: 'Dần', animal: 'Hổ', polarity: 0 },
  { index: 3, chi: 'Mão', animal: 'Mèo', polarity: 1 },
  { index: 4, chi: 'Thìn', animal: 'Rồng', polarity: 0 },
  { index: 5, chi: 'Tỵ', animal: 'Rắn', polarity: 1 },
  { index: 6, chi: 'Ngọ', animal: 'Ngựa', polarity: 0 },
  { index: 7, chi: 'Mùi', animal: 'Dê', polarity: 1 },
  { index: 8, chi: 'Thân', animal: 'Khỉ', polarity: 0 },
  { index: 9, chi: 'Dậu', animal: 'Gà', polarity: 1 },
  { index: 10, chi: 'Tuất', animal: 'Chó', polarity: 0 },
  { index: 11, chi: 'Hợi', animal: 'Lợn', polarity: 1 },
];

export const HEAVENLY_STEMS = [
  'Canh', 'Tân', 'Nhâm', 'Quý', 'Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ',
];

export const ZODIAC_ANIMALS = [
  { branchIndex: 4, chi: 'Tý', animal: 'Chuột' },
  { branchIndex: 5, chi: 'Sửu', animal: 'Trâu' },
  { branchIndex: 6, chi: 'Dần', animal: 'Hổ' },
  { branchIndex: 7, chi: 'Mão', animal: 'Mèo' },
  { branchIndex: 8, chi: 'Thìn', animal: 'Rồng' },
  { branchIndex: 9, chi: 'Tỵ', animal: 'Rắn' },
  { branchIndex: 10, chi: 'Ngọ', animal: 'Ngựa' },
  { branchIndex: 11, chi: 'Mùi', animal: 'Dê' },
  { branchIndex: 0, chi: 'Thân', animal: 'Khỉ' },
  { branchIndex: 1, chi: 'Dậu', animal: 'Gà' },
  { branchIndex: 2, chi: 'Tuất', animal: 'Chó' },
  { branchIndex: 3, chi: 'Hợi', animal: 'Lợn' },
];

export function getCanChiOfYear(year) {
  const y = Number(year);
  if (!Number.isFinite(y) || y < 1) return '';
  const stem = HEAVENLY_STEMS[((y % 10) + 10) % 10];
  const branchObj = ZODIAC_ANIMALS.find((z) => z.branchIndex === ((y % 12) + 12) % 12);
  return branchObj ? `${stem} ${branchObj.chi}` : '';
}

export function getYearsForZodiac(chiName, minYear = CYCLE_BASE_YEAR, maxYear = new Date().getFullYear()) {
  const z = ZODIAC_ANIMALS.find((item) => item.chi === chiName);
  if (!z) return [];
  const list = [];
  for (let y = minYear; y <= maxYear; y++) {
    if (((y % 12) + 12) % 12 === z.branchIndex) {
      list.push({ year: y, canChi: getCanChiOfYear(y) });
    }
  }
  return list;
}

/**
 * Tự động tính chỉ số vòng hoa giáp hiện tại (Vòng 0 từ 784 SCN).
 * Hết năm 2043 sang 2044 tự động trả về 21 mà không cần sửa code.
 */
export function getMaxSexagenaryCycle(refYear = new Date().getFullYear()) {
  return Math.max(0, Math.floor((refYear - CYCLE_BASE_YEAR) / 60));
}

/**
 * Tính vị trí offset (0..59) trong chu kỳ 60 năm từ Thiên Can (0..9) và Địa Chi (0..11).
 * Trả về -1 nếu Can và Chi khác tính âm/dương (không tồn tại trong Lục thập hoa giáp).
 */
export function getSexagenaryOffset(stemIndex, branchIndex) {
  if (stemIndex % 2 !== branchIndex % 2) return -1;
  return (((6 * stemIndex - 5 * branchIndex) % 60) + 60) % 60;
}

/**
 * Sinh danh sách các vòng hoa giáp từ Vòng N_max về Vòng 0 cho cặp (stemIndex, branchIndex).
 * - Nếu stemIndex cụ thể (0..9): mỗi vòng trả về duy nhất 1 năm dương lịch chính xác.
 * - Nếu stemIndex === null (không nhớ Can): trả về các năm thuộc Địa Chi trong từng vòng.
 */
export function buildSexagenaryCycleOptions(
  stemIndex,
  branchIndex,
  refYear = new Date().getFullYear()
) {
  const maxCycle = getMaxSexagenaryCycle(refYear);
  const branchObj = ORDERED_BRANCHES.find((b) => b.index === branchIndex);
  if (!branchObj) return [];

  const options = [];
  for (let k = maxCycle; k >= 0; k--) {
    const cycleStart = CYCLE_BASE_YEAR + 60 * k;
    const cycleEnd = cycleStart + 59;

    if (stemIndex !== null && stemIndex !== undefined && stemIndex !== '') {
      const sIdx = Number(stemIndex);
      const offset = getSexagenaryOffset(sIdx, branchIndex);
      if (offset < 0) return [];
      const year = cycleStart + offset;
      if (year <= refYear) {
        options.push({
          cycle: k,
          cycleRange: `${cycleStart}–${cycleEnd}`,
          year,
          canChi: `${ORDERED_STEMS[sIdx].name} ${branchObj.chi}`,
        });
      }
    } else {
      const yearsInCycle = [];
      for (let y = cycleStart; y <= Math.min(cycleEnd, refYear); y++) {
        if ((((y - CYCLE_BASE_YEAR) % 12) + 12) % 12 === branchIndex) {
          yearsInCycle.push({ year: y, canChi: getCanChiOfYear(y) });
        }
      }
      if (yearsInCycle.length > 0) {
        options.push({
          cycle: k,
          cycleRange: `${cycleStart}–${cycleEnd}`,
          years: yearsInCycle,
        });
      }
    }
  }
  return options;
}

function jdFromDate(dd, mm, yy) {
  const a = Math.floor((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd =
    dd +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;
  if (jd < 2299161) {
    jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
  }
  return jd;
}

function jdToDate(jd) {
  let a, b, c;
  if (jd > 2299160) {
    a = jd + 32044;
    b = Math.floor((4 * a + 3) / 146097);
    c = a - Math.floor((b * 146097) / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = b * 100 + d - 4800 + Math.floor(m / 10);
  return { day, month, year };
}

function getNewMoonDay(k, timeZone = 7) {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 -= 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  const deltat =
    T < -11
      ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
      : -0.000278 + 0.000265 * T + 0.000262 * T2;
  const JdNew = Jd1 + C1 - deltat;
  return Math.floor(JdNew + 0.5 + timeZone / 24);
}

function getSunLongitude(jdn, timeZone = 7) {
  const T = (jdn - 2451545.5 - timeZone / 24) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L -= PI * 2 * Math.floor(L / (PI * 2));
  return Math.floor((L / PI) * 6);
}

function getLunarMonth11(yy, timeZone = 7) {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = Math.floor(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitude(nm, timeZone);
  if (sunLong >= 9) nm = getNewMoonDay(k - 1, timeZone);
  return nm;
}

function getLeapMonthOffset(a11, timeZone = 7) {
  const k = Math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i++;
    arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

export function solarToLunar(dd, mm, yy, timeZone = 7) {
  const d = Number(dd);
  const m = Number(mm);
  const y = Number(yy);
  if (!d || !m || !y || d < 1 || d > 31 || m < 1 || m > 12 || y < CYCLE_BASE_YEAR || y > 2299) {
    return null;
  }
  const dayNumber = jdFromDate(d, m, y);
  const k = Math.floor((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, timeZone);
  if (monthStart > dayNumber) monthStart = getNewMoonDay(k, timeZone);
  let a11 = getLunarMonth11(y, timeZone);
  let b11 = a11;
  let lunarYear;
  if (a11 >= monthStart) {
    lunarYear = y;
    a11 = getLunarMonth11(y - 1, timeZone);
  } else {
    lunarYear = y + 1;
    b11 = getLunarMonth11(y + 1, timeZone);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = Math.floor((monthStart - a11) / 29);
  let lunarLeap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, timeZone);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) lunarLeap = true;
    }
  }
  if (lunarMonth > 12) lunarMonth -= 12;
  if (lunarMonth >= 11 && diff < 4) lunarYear -= 1;
  return {
    day: lunarDay,
    month: lunarMonth,
    year: lunarYear,
    isLeap: lunarLeap,
    canChi: getCanChiOfYear(lunarYear),
  };
}

export function lunarToSolar(lunarDay, lunarMonth, lunarYear, lunarLeap = false, timeZone = 7) {
  const d = Number(lunarDay);
  const m = Number(lunarMonth);
  const y = Number(lunarYear);
  if (!d || !m || !y || d < 1 || d > 30 || m < 1 || m > 12 || y < CYCLE_BASE_YEAR || y > 2299) {
    return null;
  }
  let a11, b11;
  if (m < 11) {
    a11 = getLunarMonth11(y - 1, timeZone);
    b11 = getLunarMonth11(y, timeZone);
  } else {
    a11 = getLunarMonth11(y, timeZone);
    b11 = getLunarMonth11(y + 1, timeZone);
  }
  let off = m - 11;
  if (off < 0) off += 12;
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, timeZone);
    let leapMonth = leapOff - 2;
    if (leapMonth < 0) leapMonth += 12;
    if (lunarLeap && m !== leapMonth) return null;
    if (lunarLeap || off >= leapOff) off += 1;
  }
  const k = Math.floor(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  const monthStart = getNewMoonDay(k + off, timeZone);
  const solar = jdToDate(monthStart + d - 1);
  return {
    ...solar,
    canChi: getCanChiOfYear(y),
  };
}

export function formatCalendarConversionHint({ day, month, year, isLunar }) {
  const d = Number(day);
  const m = Number(month);
  const y = Number(year);
  if (!d || !m || !y) return '';
  const pad = (n) => String(n).padStart(2, '0');
  if (isLunar) {
    const s = lunarToSolar(d, m, y, false);
    if (!s) return '';
    return `Tương đương Dương lịch: ${pad(s.day)}/${pad(s.month)}/${s.year}${s.canChi ? ` (Năm ${s.canChi})` : ''}`;
  }
  const l = solarToLunar(d, m, y);
  if (!l) return '';
  return `Tương đương Âm lịch: ${pad(l.day)}/${pad(l.month)}${l.isLeap ? ' nhuận' : ''}/${l.year}${l.canChi ? ` (Năm ${l.canChi})` : ''}`;
}
