/**
 * PATH       : frontend/src/shared/components/FlexibleLunarDateInput.jsx
 * DATETIME   : 2026-12-09T17:25:00+07:00
 * VERSION    : v2.1.0-SHARED-FLEXIBLE-LUNAR-DATE-FIX-CANCHI
 * DESCRIPTION:
 *   - Component UI dùng chung cho Ngày sinh, Ngày mất / Ngày giỗ, Sự kiện, Thành tích...
 *   - Khắc phục triệt để lệch Can Chi đầu năm Dương lịch (vd 01/01/1970 thuộc Kỷ Dậu, không phải Canh Tuất):
 *     + Khi đủ Ngày + Tháng + Năm: tính Can Chi theo đúng năm Âm lịch thực tế; không hiện badge vàng thừa.
 *     + Khi chỉ nhập Năm hoặc chọn qua bảng Can Chi / Vòng Hoa Giáp: cập nhật & hiển thị badge ghi chú tuổi.
 */

import { useState } from 'react';
import {
  CYCLE_BASE_YEAR,
  ORDERED_STEMS,
  ORDERED_BRANCHES,
  solarToLunar,
  getCanChiOfYear,
  getMaxSexagenaryCycle,
  buildSexagenaryCycleOptions,
  formatCalendarConversionHint,
} from '../utils/lunarCalendar.js';

export default function FlexibleLunarDateInput({
  label = 'Ngày',
  required = false,
  day = '',
  month = '',
  year = '',
  isLunar = false,
  note = '',
  yearPlaceholder = 'Năm',
  unknownYearPrefix = 'Tuổi',
  knownYearPrefix = 'Tuổi',
  helperText = '',
  tone = 'slate', // 'slate' | 'amber'
  disabled = false,
  onChange,
}) {
  const [zodiacOpen, setZodiacOpen] = useState(false);
  const [selectedStem, setSelectedStem] = useState('UNKNOWN');
  const [selectedBranch, setSelectedBranch] = useState(null);
  const [selectedCycle, setSelectedCycle] = useState('');

  const isAmber = tone === 'amber';
  const containerCls = isAmber
    ? 'space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3'
    : 'space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3';

  const labelCls = isAmber
    ? 'text-base font-bold text-amber-950'
    : 'text-base font-bold text-slate-900';

  const inputCls =
    'w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-medium text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200 disabled:bg-slate-100';

  const conversionHint = formatCalendarConversionHint({
    day,
    month,
    year,
    isLunar,
  });

  const hasFullDate = Boolean(Number(day) && Number(month) && Number(year));

  /**
   * Đồng bộ dữ liệu ngày/tháng/năm/lịch và tự tính lại Can Chi chính xác:
   * - Nếu đủ Ngày + Tháng + Năm: tính theo năm Âm lịch thực tế (tránh lệch trước Tết như 01/01/1970 = Kỷ Dậu)
   *   và lưu note chuẩn vào DB nhưng không hiện badge vàng trùng lặp bên dưới dòng quy đổi.
   * - Nếu chỉ có Năm (chưa đủ ngày/tháng): tính Can Chi theo năm số nhập vào.
   */
  const syncDatePatch = (patch) => {
    const next = {
      day,
      month,
      year,
      isLunar,
      note,
      ...patch,
    };

    if (!Object.prototype.hasOwnProperty.call(patch, 'note')) {
      const d = Number(next.day);
      const m = Number(next.month);
      const y = Number(next.year);

      if (d && m && y && String(next.year).length >= 3) {
        if (next.isLunar) {
          const cc = getCanChiOfYear(y);
          next.note = cc ? `${knownYearPrefix} ${cc}` : '';
        } else {
          const lunar = solarToLunar(d, m, y);
          next.note = lunar?.canChi ? `${knownYearPrefix} ${lunar.canChi}` : '';
        }
      } else if (y && String(next.year).length >= 3) {
        const cc = getCanChiOfYear(y);
        next.note = cc ? `${knownYearPrefix} ${cc}` : '';
      } else if (!next.year && !String(next.note || '').includes('chưa rõ')) {
        next.note = '';
      }
    }

    onChange?.(next);
  };

  const hasExactStem = selectedStem !== 'UNKNOWN' && selectedStem !== '';
  const stemNum = hasExactStem ? Number(selectedStem) : null;

  const visibleBranches = hasExactStem
    ? ORDERED_BRANCHES.filter((b) => b.polarity === ORDERED_STEMS[stemNum].polarity)
    : ORDERED_BRANCHES;

  const cycleOptions =
    selectedBranch !== null
      ? buildSexagenaryCycleOptions(stemNum, selectedBranch)
      : [];

  const maxCycle = getMaxSexagenaryCycle();

  const handleSelectStem = (nextStemVal) => {
    setSelectedStem(nextStemVal);
    setSelectedCycle('');
    if (nextStemVal !== 'UNKNOWN' && selectedBranch !== null) {
      const nextPolarity = ORDERED_STEMS[Number(nextStemVal)].polarity;
      const curBranchPolarity = ORDERED_BRANCHES[selectedBranch].polarity;
      if (nextPolarity !== curBranchPolarity) {
        setSelectedBranch(null);
      }
    }
  };

  // Chỉ hiện badge vàng khi chưa có dòng quy đổi đầy đủ (ví dụ: chỉ biết tuổi con giáp chưa rõ năm, hoặc chỉ nhập mỗi năm)
  const showNoteBadge = Boolean(note) && (!hasFullDate || !conversionHint);

  return (
    <div className={containerCls}>
      {/* Tiêu đề & Nút chuyển Dương lịch / Âm lịch */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className={labelCls}>
          {label}{' '}
          {required && <span className="font-bold text-rose-600">*</span>}
        </label>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => syncDatePatch({ isLunar: false })}
            className={`min-h-[38px] rounded-lg border px-3 text-sm font-extrabold transition ${
              !isLunar
                ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Dương lịch
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => syncDatePatch({ isLunar: true })}
            className={`min-h-[38px] rounded-lg border px-3 text-sm font-extrabold transition ${
              isLunar
                ? 'border-amber-700 bg-amber-700 text-white shadow-sm'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Âm lịch
          </button>
        </div>
      </div>

      {/* 3 ô nhập linh hoạt Ngày - Tháng - Năm */}
      <div className="grid grid-cols-3 gap-2">
        <input
          type="number"
          min={1}
          max={31}
          disabled={disabled}
          value={day ?? ''}
          onChange={(e) => syncDatePatch({ day: e.target.value })}
          placeholder="Ngày"
          className={inputCls}
        />
        <input
          type="number"
          min={1}
          max={12}
          disabled={disabled}
          value={month ?? ''}
          onChange={(e) => syncDatePatch({ month: e.target.value })}
          placeholder="Tháng"
          className={inputCls}
        />
        <input
          type="number"
          min={CYCLE_BASE_YEAR}
          max={2299}
          disabled={disabled}
          value={year ?? ''}
          onChange={(e) => syncDatePatch({ year: e.target.value })}
          placeholder={yearPlaceholder}
          className={inputCls}
        />
      </div>

      {/* Dòng quy đổi Âm <-> Dương lịch tự động khi nhập đủ Ngày - Tháng - Năm */}
      {conversionHint && (
        <p
          className={`rounded-lg px-3 py-1.5 text-xs font-bold border ${
            isAmber
              ? 'bg-white/90 text-amber-900 border-amber-200'
              : 'bg-white text-emerald-900 border-emerald-200'
          }`}
        >
          {conversionHint}
        </p>
      )}

      {/* Nút mở bộ chọn 3 bước Can Chi & Vòng Hoa Giáp 0..N_max */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setZodiacOpen((prev) => !prev)}
          className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-sm font-extrabold transition ${
            isAmber
              ? 'border-amber-300 bg-white text-amber-950 hover:bg-amber-100/60'
              : 'border-indigo-300 bg-indigo-50 text-indigo-900 hover:bg-indigo-100'
          }`}
        >
          <span>
            {zodiacOpen
              ? '▾ Đóng chọn Can Chi / Vòng Hoa Giáp'
              : '▸ Không nhớ năm? Chọn Can Chi & Vòng Hoa Giáp'}
          </span>
        </button>

        {showNoteBadge && (
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-100 px-3 py-1 text-sm font-extrabold text-amber-950">
            <span>{note}</span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => syncDatePatch({ note: '' })}
              className="ml-1 font-black text-amber-800 hover:text-rose-700"
              aria-label="Xóa ghi chú năm"
            >
              ×
            </button>
          </span>
        )}
      </div>

      {helperText && (
        <p className="text-xs font-medium text-slate-600">{helperText}</p>
      )}

      {/* Kịch bản 3 bước: 1. Thiên Can -> 2. Địa Chi (6 chi hợp lệ) -> 3. Dropdown Vòng Hoa Giáp 0..N_max */}
      {zodiacOpen && (
        <div
          className={`space-y-3 rounded-xl border-2 bg-white p-3.5 ${
            isAmber ? 'border-amber-300' : 'border-indigo-200'
          }`}
        >
          {/* BƯỚC 1: Chọn Thiên Can */}
          <div className="space-y-1.5">
            <p className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
              Bước 1. Chọn Thiên Can (hoặc chọn &ldquo;Không nhớ Can&rdquo;):
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={disabled}
                onClick={() => handleSelectStem('UNKNOWN')}
                className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-extrabold transition ${
                  selectedStem === 'UNKNOWN'
                    ? 'border-slate-800 bg-slate-800 text-white'
                    : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Không nhớ Can
              </button>
              {ORDERED_STEMS.map((s) => {
                const active = selectedStem === String(s.index);
                return (
                  <button
                    key={s.index}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleSelectStem(String(s.index))}
                    className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-extrabold transition ${
                      active
                        ? isAmber
                          ? 'border-amber-700 bg-amber-700 text-white'
                          : 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-300 bg-white text-slate-800 hover:border-indigo-400'
                    }`}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* BƯỚC 2: Chọn Địa Chi / Con giáp */}
          <div className="space-y-1.5 border-t border-slate-200 pt-2.5">
            <p className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
              Bước 2. Chọn Địa Chi / Con giáp{hasExactStem ? ` (6 chi hợp với can ${ORDERED_STEMS[stemNum].name})` : ''}:
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {visibleBranches.map((b) => {
                const active = selectedBranch === b.index;
                return (
                  <button
                    key={b.index}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setSelectedBranch(b.index);
                      setSelectedCycle('');
                    }}
                    className={`min-h-[44px] rounded-xl border px-1.5 py-1 text-center transition ${
                      active
                        ? isAmber
                          ? 'border-amber-700 bg-amber-700 text-white shadow-sm'
                          : 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                        : 'border-slate-300 bg-white text-slate-800 hover:border-indigo-400'
                    }`}
                  >
                    <div className="text-sm font-extrabold">{b.chi}</div>
                    <div className="text-[11px] opacity-85">{b.animal}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* BƯỚC 3: Dropdown chọn Vòng Hoa Giáp 0..N_max */}
          {selectedBranch !== null && (
            <div className="space-y-2.5 border-t border-slate-200 pt-2.5">
              <p className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
                Bước 3. Chọn Vòng Hoa Giáp (Vòng 0 từ {CYCLE_BASE_YEAR} SCN đến Vòng {maxCycle}):
              </p>

              {hasExactStem ? (
                <select
                  disabled={disabled}
                  value={selectedCycle}
                  onChange={(e) => {
                    const cVal = e.target.value;
                    setSelectedCycle(cVal);
                    const picked = cycleOptions.find(
                      (opt) => String(opt.cycle) === cVal
                    );
                    if (picked) {
                      syncDatePatch({
                        year: String(picked.year),
                        note: `${knownYearPrefix} ${picked.canChi}`,
                      });
                      setZodiacOpen(false);
                    }
                  }}
                  className={inputCls}
                >
                  <option value="">
                    -- Chọn vòng hoa giáp cho tuổi {ORDERED_STEMS[stemNum].name}{' '}
                    {ORDERED_BRANCHES[selectedBranch].chi} --
                  </option>
                  {cycleOptions.map((opt) => (
                    <option key={opt.cycle} value={String(opt.cycle)}>
                      Vòng {opt.cycle} ({opt.cycleRange}) → Năm {opt.year} ({opt.canChi})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="space-y-2">
                  <select
                    disabled={disabled}
                    value={selectedCycle}
                    onChange={(e) => setSelectedCycle(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">
                      -- Chọn vòng hoa giáp (mặc định Vòng {maxCycle}: gần đây) --
                    </option>
                    {cycleOptions.map((opt) => (
                      <option key={opt.cycle} value={String(opt.cycle)}>
                        Vòng {opt.cycle} ({opt.cycleRange})
                      </option>
                    ))}
                  </select>

                  <div className="flex flex-wrap gap-1.5">
                    {(
                      cycleOptions.find(
                        (opt) =>
                          String(opt.cycle) ===
                          (selectedCycle || String(maxCycle))
                      )?.years || []
                    ).map((item) => (
                      <button
                        key={item.year}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          syncDatePatch({
                            year: String(item.year),
                            note: `${knownYearPrefix} ${item.canChi}`,
                          });
                          setZodiacOpen(false);
                        }}
                        className="min-h-[38px] rounded-xl border border-emerald-400 bg-white px-3 py-1 text-xs font-extrabold text-emerald-900 hover:bg-emerald-50"
                      >
                        {item.year} ({item.canChi})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  const canChiLabel = hasExactStem
                    ? `${ORDERED_STEMS[stemNum].name} ${ORDERED_BRANCHES[selectedBranch].chi}`
                    : ORDERED_BRANCHES[selectedBranch].chi;
                  syncDatePatch({
                    year: '',
                    note: `${unknownYearPrefix} ${canChiLabel} (chưa rõ năm)`,
                  });
                  setZodiacOpen(false);
                }}
                className="min-h-[42px] w-full rounded-xl border-2 border-amber-400 bg-amber-50 px-3 py-1.5 text-xs sm:text-sm font-extrabold text-amber-950 hover:bg-amber-100"
              >
                Chỉ biết{' '}
                {hasExactStem
                  ? `${unknownYearPrefix.toLowerCase()} ${ORDERED_STEMS[stemNum].name} ${ORDERED_BRANCHES[selectedBranch].chi}`
                  : `${unknownYearPrefix.toLowerCase()} ${ORDERED_BRANCHES[selectedBranch].chi}`}{' '}
                (chưa rõ vòng hoa giáp)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
