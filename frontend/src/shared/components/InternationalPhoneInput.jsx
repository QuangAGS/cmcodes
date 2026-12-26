/**
 * ============================================================================
 * PATH       : src/shared/components/InternationalPhoneInput.jsx
 * DATETIME   : 2026-12-15T16:15:00+07:00
 * VERSION    : 1.0.0-SMOKE-IMP5-UNIFIED-PHONE
 * DESCRIPTION:
 * - Thành phần nhập Số điện thoại chuẩn quốc tế duy nhất dùng chung toàn hệ
 *   thống (NOP, Khai báo thành viên, Nhận lại hồ sơ, Lập dòng họ mới).
 * - Tái sử dụng COUNTRY_PHONE_OPTIONS, detectPhoneCountry và
 *   normalizePhoneWithCountry từ src/shared/utils/validationRules.js.
 * - Đảm bảo kích thước vùng chạm >= 52px và cỡ chữ >= 17px chuẩn Elder-First.
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  COUNTRY_PHONE_OPTIONS,
  detectPhoneCountry,
  normalizePhoneWithCountry,
} from '../utils/validationRules.js';

export default function InternationalPhoneInput({
  id,
  name,
  value = '',
  countryCode: controlledCountry,
  onCountryChange,
  onChange,
  onBlur,
  disabled = false,
  required = false,
  placeholder,
  ariaLabel = 'Số điện thoại',
  className = '',
}) {
  const [internalCountry, setInternalCountry] = useState(() =>
    detectPhoneCountry(value, 'VN')
  );

  const activeCountry = controlledCountry || internalCountry;

  useEffect(() => {
    if (!controlledCountry && value) {
      const detected = detectPhoneCountry(value, activeCountry);
      if (detected && detected !== internalCountry) {
        setInternalCountry(detected);
      }
    }
  }, [value, controlledCountry, activeCountry, internalCountry]);

  const selectedMeta = useMemo(
    () =>
      COUNTRY_PHONE_OPTIONS.find((c) => c.code === activeCountry) ||
      COUNTRY_PHONE_OPTIONS[0],
    [activeCountry]
  );

  const handleCountrySelect = (e) => {
    const nextCode = e.target.value;
    if (!controlledCountry) {
      setInternalCountry(nextCode);
    }
    onCountryChange?.(nextCode);
    if (value) {
      const renormalized = normalizePhoneWithCountry(value, nextCode);
      onChange?.(renormalized, { countryCode: nextCode, rawValue: value });
    }
  };

  const handleInputChange = (e) => {
    const rawVal = e.target.value;
    onChange?.(rawVal, { countryCode: activeCountry, rawValue: rawVal });
  };

  const handleInputBlur = (e) => {
    const rawVal = e.target.value;
    if (String(rawVal || '').trim()) {
      const normalized = normalizePhoneWithCountry(rawVal, activeCountry);
      if (normalized !== rawVal) {
        onChange?.(normalized, { countryCode: activeCountry, rawValue: rawVal });
      }
    }
    onBlur?.(e);
  };

  return (
    <div className={`flex flex-col sm:flex-row gap-2.5 ${className}`}>
      <select
        aria-label="Chọn mã quốc gia"
        disabled={disabled}
        value={activeCountry}
        onChange={handleCountrySelect}
        className="min-h-[54px] sm:w-[215px] shrink-0 rounded-xl border-2 border-slate-400 bg-slate-50 px-3 text-[17px] font-extrabold text-slate-900 focus:border-[#1D4ED8] focus:bg-white focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
      >
        {COUNTRY_PHONE_OPTIONS.map((opt) => (
          <option key={opt.code} value={opt.code}>
            {opt.label}
          </option>
        ))}
      </select>

      <input
        id={id}
        name={name}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        required={required}
        disabled={disabled}
        value={value || ''}
        onChange={handleInputChange}
        onBlur={handleInputBlur}
        aria-label={ariaLabel}
        placeholder={placeholder || selectedMeta.placeholder || '0912 345 678'}
        className="min-h-[54px] w-full flex-1 rounded-xl border-2 border-slate-400 bg-white px-4 text-[18px] font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
      />
    </div>
  );
}
