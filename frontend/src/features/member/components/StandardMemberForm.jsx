/**
 * ============================================================================
 * PATH       : frontend/src/features/member/components/StandardMemberForm.jsx
 * DATETIME   : 2026-12-12T12:15:00+07:00
 * VERSION    : 1.0.0-SAMF-UAT-IMP9
 * DESCRIPTION:
 * - SAMF (Standard Application Member Form): Biểu mẫu chuẩn dùng chung toàn hệ
 *   thống cho mọi thành viên (Người xin gia nhập, Cha, Mẹ, Ông nội, Bà nội, Con...).
 * - Cấu trúc 2 phần:
 *   + Phần 1: Thông tin chuẩn (Họ tên, Giới tính, Tình trạng sống/mất, Ngày/tháng/năm
 *     sinh, Thuộc nội/ngoại tộc is_clan, Thân phận con child_type).
 *   + Phần 2: Thông tin mở rộng (Tên tự/hiệu, Quê quán/Nguyên quán qua AddressForm,
 *     Địa chỉ cư trú hiện tại qua AddressForm, Mạng xã hội liên hệ, Ghi chú).
 * - Tùy biến linh hoạt theo tình huống nghiệp vụ qua props:
 *   requiredFields, lockedFields, hiddenFields, showExtendedSection, asModal.
 * - Kèm component MemberSamfSummaryBox (không lồng Card): hiển thị bảng tóm tắt
 *   2 cột (Cột 1: Label, Cột 2: Giá trị), nút kích hoạt SAMF và nút Đọc nội dung.
 * ============================================================================
 * CHANGELOGS:
 *   - [v1.7.0-SAMF-UAT-IMP11-SUMMARY-BOX-BALANCED-GRID] (2026-12-11): Cân đối lưới nút bấm trong MemberSamfSummaryBox (2 nút dàn đều 1 hàng 100%; 3 nút xếp hàng 1 gồm 2 nút chia đều 50/50 và hàng 2 nút Nhập/Sửa dãn rộng 100% chiều ngang) (Tuân thủ QX Q1-Q4).
 *   - [v2.0.0-SAMF-UAT-IMP10] (2026-12-09): Tách và sử dụng component dùng chung FlexibleLunarDateInput + lunarCalendar.js cho cả Ngày sinh và Ngày mất/Ngày giỗ (Tuân thủ QX Q1-Q4).
 *   - [v1.8.2-SAMF-UAT-IMP10] (2026-12-09): Đồng bộ khung Ngày sinh với chọn Dương lịch / Âm lịch và bảng tra cứu Lục thập hoa giáp 60 năm (12 Con giáp) (Tuân thủ QX Q1-Q4).
 *   - [v1.7.0-SAMF-UAT-IMP10] (2026-12-09): Hỗ trợ đầy đủ ngày mất / ngày giỗ khớp schema members (death_day, death_month, death_year, is_death_lunar Âm lịch / Dương lịch) khi chọn 'Đã mất' (Tuân thủ QX Q1-Q4).
 *   - [v1.6.0-SAMF-UAT-IMP10] (2026-12-09): Đồng bộ dứt điểm nhãn 'Huyết thống' & 'Thân phận con'; bổ sung nút chọn nhanh 'Không biết' (isUnknown/onToggleUnknown) trên MemberSamfSummaryBox để ẩn bảng tóm tắt dài dòng khi người dùng không rõ thông tin tiền nhân (Tuân thủ QX Q1-Q4).
 *   - [v1.5.0-SAMF-UAT-IMP10] (2026-12-09): Cập nhật nhãn chuẩn phả hệ 'Huyết thống' (is_clan: Nội tộc / Ngoại tộc) và 'Thân phận con' (child_type) đồng bộ trên form SAMF và bảng tóm tắt 2 cột (Tuân thủ QX Q1-Q4).
 *   - [v1.3.0-SAMF-UAT-IMP10] (2026-12-09): Bỏ mặc định ép is_clan=true; đặt is_clan mặc định là null (Chưa chọn) cho phép người dùng chủ động chọn Nội tộc / Ngoại tộc ở mọi vai trò (Cha, Mẹ, Ông, Bà...) và đổi nút đáy thành 'Xác nhận' (Tuân thủ QX Q1-Q4).
 *   - [v1.2.0-SAMF-UAT-IMP10] (2026-12-09): Đổi nhãn 'Ngày sinh' thành 'Ngày sinh' trên toàn bộ bảng tóm tắt 2 cột và form SAMF, bảo toàn đầy đủ dữ liệu hiển thị (Tuân thủ QX Q1-Q4).
 *   - [v1.1.0-SAMF-MOBILE-FIRST] (2026-12-08): Tối ưu toàn diện bố cục Mobile-First (100dvh + safe-area-inset-bottom, dàn đều 2 nút Đọc nội dung / Nhập-Sửa trên Mobile, tách dòng input Mạng xã hội rộng 100%, gọn nhãn Nội tộc / Ngoại tộc) và đổi nút 'Xác nhận' -> 'Xác nhận' (Tuân thủ QX Q1-Q4).
 *   - [v1.0.1-SAMF-UAT-IMP9] (2026-12-08): Import trực tiếp speakText từ elder-doctrine/services/tts.service.js cho nút Đọc nội dung (Tuân thủ QX Q1-Q4).
 *   - [v1.0.0-SAMF-UAT-IMP9] (2026-12-08): Khởi tạo component chuẩn SAMF
 *     (StandardMemberForm) và MemberSamfSummaryBox dùng chung cho RAP/UAT-IMP9 và
 *     các module thành viên (Tuân thủ QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import SocialChannelsEditor from './SocialChannelsEditor.jsx';
import {
  UserCheck,
  MapPin,
  Plus,
  Trash2,
  X,
  Volume2,
  Edit3,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import AddressForm from './AddressForm.jsx';
import {
  EMPTY_ADDRESS,
  formatAddressSummary,
} from '../constants/addressCatalog.js';
import { residenceKindLabel } from '../constants/enumLabels.js';
import { speakText } from '../../elder-doctrine/services/tts.service.js';
import FlexibleLunarDateInput from '../../../shared/components/FlexibleLunarDateInput.jsx';

export const SAMF_GENDER_OPTIONS = [
  { value: 'NAM', label: 'Nam' },
  { value: 'NU', label: 'Nữ' },
  { value: 'KHAC', label: 'Khác' },
];

export const SAMF_CHILD_TYPE_OPTIONS = [
  { value: 'CON_DE', label: 'Con đẻ' },
  { value: 'CON_DAU', label: 'Con dâu' },
  { value: 'CON_RE', label: 'Con rể' },
  { value: 'CON_NUOI', label: 'Con nuôi' },
  { value: 'CON_DO_DAU', label: 'Con đỡ đầu' },
  { value: 'KHAC', label: 'Khác' },
];

export const SAMF_SOCIAL_OPTIONS = [
  { value: 'Zalo', label: 'Zalo' },
  { value: 'Facebook', label: 'Facebook' },
  { value: 'Telegram', label: 'Telegram' },
  { value: 'WhatsApp', label: 'WhatsApp' },
  { value: 'Viber', label: 'Viber' },
  { value: 'YouTube', label: 'YouTube' },
  { value: 'TikTok', label: 'TikTok' },
  { value: 'Khác', label: 'Khác' },
];

export function createEmptySamfMember(overrides = {}) {
  return {
    full_name: '',
    gender: 'NAM',
    is_alive: true,
    death_day: '',
    death_month: '',
    death_year: '',
    is_death_lunar: true,
    death_note: '',
    birth_day: '',
    birth_month: '',
    birth_year: '',
    is_birth_lunar: false,
    birth_note: '',
    is_clan: null,
    child_type: 'CON_DE',
    alias: '',
    origin_address_kind: 'ORIGIN',
    origin_address_obj: { ...EMPTY_ADDRESS },
    residence_address_kind: 'RESIDENCE',
    residence_address_obj: { ...EMPTY_ADDRESS },
    social_links: [{ id: 'soc-1', type: '', value: '' }],
    note: '',
    ...overrides,
  };
}

export function normalizeSamfMember(raw, defaults = {}) {
  const base = createEmptySamfMember(defaults);
  if (!raw || typeof raw !== 'object') return base;
  const links =
    Array.isArray(raw.social_links) && raw.social_links.length > 0
      ? raw.social_links.map((item, idx) => ({
          id: item?.id || `soc-${idx + 1}`,
          type: item?.type || '',
          value: item?.value || '',
        }))
      : base.social_links;
  return {
    ...base,
    ...raw,
    is_alive: raw.is_alive !== false,
    is_death_lunar: raw.is_death_lunar !== false,
    is_birth_lunar: Boolean(raw.is_birth_lunar),
    birth_note: String(raw.birth_note || ''),
    is_clan: typeof raw.is_clan === 'boolean' ? raw.is_clan : defaults.is_clan ?? null,
    origin_address_obj: {
      ...EMPTY_ADDRESS,
      ...(raw.origin_address_obj || {}),
    },
    residence_address_obj: {
      ...EMPTY_ADDRESS,
      ...(raw.residence_address_obj || {}),
    },
    social_links: links,
  };
}

export function formatSamfAddressLine(addrObj, fallbackText = '') {
  const base = formatAddressSummary(addrObj);
  const oldNote = String(addrObj?.notes || '').trim();
  if (base && oldNote) return `${base} (Địa chỉ cũ: ${oldNote})`;
  return base || oldNote || String(fallbackText || '').trim();
}

export function formatSamfSocialLine(links, socialProfilesObj) {
  const fromLinks = (Array.isArray(links) ? links : [])
    .filter((x) => String(x?.value || '').trim() !== '')
    .map((x) => `${x.type || 'MXH'}: ${String(x.value).trim()}`);
  if (fromLinks.length > 0) return fromLinks.join(' · ');
  if (socialProfilesObj && typeof socialProfilesObj === 'object') {
    const entries = Object.entries(socialProfilesObj).filter(
      ([, v]) => v !== undefined && v !== null && String(v).trim() !== ''
    );
    if (entries.length > 0) {
      return entries.map(([k, v]) => `${k}: ${String(v).trim()}`).join(' · ');
    }
  }
  return '';
}

export function buildSamfSummaryRows(member, options = {}) {
  const m = normalizeSamfMember(member);
  const {
    includeExtended = true,
    fallbackBirthPlace = '',
    fallbackResidence = '',
    fallbackSocialProfiles = null,
  } = options;

  const genderText =
    SAMF_GENDER_OPTIONS.find((g) => g.value === m.gender)?.label || 'Nam';
  const childTypeText =
    SAMF_CHILD_TYPE_OPTIONS.find((c) => c.value === m.child_type)?.label ||
    'Con đẻ';
  const dobParts = [m.birth_day, m.birth_month, m.birth_year].filter(
    (v) => v !== '' && v != null
  );
  const baseDob =
    dobParts.length > 0
      ? `${dobParts.length === 1 && m.birth_year ? `Năm ${m.birth_year}` : dobParts.join('/')}${m.is_birth_lunar ? ' (Âm lịch)' : ''}`
      : '';
  const birthNoteClean = String(m.birth_note || '').trim();
  const dobText = [baseDob, birthNoteClean ? `[${birthNoteClean}]` : '']
    .filter(Boolean)
    .join(' ');
  const deathParts = [m.death_day, m.death_month, m.death_year].filter(
    (v) => v !== '' && v != null
  );
  const deathCalLabel = m.is_death_lunar !== false ? 'Âm lịch' : 'Dương lịch';
  const deathDetailStr =
    deathParts.length > 0
      ? `${deathParts.length === 1 && m.death_year ? `năm ${m.death_year}` : deathParts.join('/')} ${deathCalLabel}`
      : '';
  const deathNoteClean = String(m.death_note || '').trim();
  const deathCombined = [deathDetailStr, deathNoteClean ? `[${deathNoteClean}]` : '']
    .filter(Boolean)
    .join(' ');
  const aliveText = m.is_alive
    ? 'Còn sống'
    : `Đã mất${deathCombined ? ` (${deathCombined})` : ''}`;

  const rows = [
    { label: 'Họ và tên', value: String(m.full_name || '').trim() || 'Chưa nhập' },
    { label: 'Giới tính', value: genderText },
    { label: 'Ngày sinh', value: dobText || 'Chưa nhập' },
    { label: 'Tình trạng', value: aliveText },
    {
      label: 'Huyết thống',
      value:
        m.is_clan === true
          ? 'Nội tộc (Huyết thống chính)'
          : m.is_clan === false
          ? 'Ngoại tộc (Dâu / Rể)'
          : 'Chưa chọn',
    },
    { label: 'Thân phận con', value: childTypeText },
  ];

  if (includeExtended) {
    const aliasText = String(m.alias || '').trim();
    if (aliasText) {
      rows.push({ label: 'Tên tự / Tên hiệu', value: aliasText });
    }
    const originText = formatSamfAddressLine(
      m.origin_address_obj,
      fallbackBirthPlace
    );
    const originLabel = residenceKindLabel(m.origin_address_kind || 'ORIGIN');
    rows.push({
      label: originLabel,
      value: originText || 'Chưa nhập',
    });

    const residenceText = formatSamfAddressLine(
      m.residence_address_obj,
      fallbackResidence
    );
    rows.push({
      label: 'Địa chỉ cư trú',
      value: residenceText || 'Chưa nhập',
    });

    const socialText = formatSamfSocialLine(
      m.social_links,
      fallbackSocialProfiles
    );
    rows.push({
      label: 'Mạng xã hội',
      value: socialText || 'Chưa nhập',
    });

    const noteText = String(m.note || '').trim();
    rows.push({
      label: 'Ghi chú nhận diện',
      value: noteText || 'Chưa nhập',
    });
  }

  return rows;
}

/**
 * Khối hiển thị tóm tắt SAMF trên màn hình gốc (KHÔNG lồng Card):
 * - Header gồm Tiêu đề vai trò + Nút "Đọc nội dung" + Nút kích hoạt SAMF
 * - Bảng tóm tắt 2 cột: Cột 1 = Label trường, Cột 2 = Giá trị
 */
export function MemberSamfSummaryBox({
  title,
  required = false,
  actionLabel = 'Nhập / Sửa thông tin',
  rows = [],
  onOpen,
  disabled = false,
  errorText = '',
  fieldKey,
  allowUnknown = false,
  isUnknown = false,
  onToggleUnknown,
}) {
  const [isSpeakingLocal, setIsSpeakingLocal] = useState(false);

  const handleSpeakRows = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const spokenParts = rows.map((r) => `${r.label}: ${r.value}`);
    const fullText = `${title}. ${spokenParts.join('. ')}.`;
    setIsSpeakingLocal(true);
    if (typeof speakText === 'function') {
      speakText(fullText);
    }
    window.setTimeout(() => setIsSpeakingLocal(false), 1800);
  };

  return (
    <div
      data-field-key={fieldKey}
      className="space-y-2.5 border-b border-slate-200 pb-4 last:border-b-0 last:pb-0"
    >
      <div className="space-y-2.5">
        <div className="text-base font-extrabold text-slate-900">
          {title}{' '}
          {required && <span className="font-bold text-rose-600">*</span>}
        </div>

        {/* [UAT-IMP11-QX] Bố cục nút bấm cân đối 100% chiều ngang:
            - Nếu có 3 nút (allowUnknown && !isUnknown): Hàng 1 = 2 nút chia đều 50/50, Hàng 2 = nút Nhập/Sửa dãn rộng 100%
            - Nếu có 2 nút (!allowUnknown && !isUnknown): 1 hàng duy nhất chia đều 50/50
            - Nếu đang chọn isUnknown: nút "✓ Không biết" dãn rộng 100% */}
        {isUnknown ? (
          <button
            type="button"
            disabled={disabled}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!disabled) onToggleUnknown?.(!isUnknown);
            }}
            className="min-h-[46px] w-full inline-flex items-center justify-center rounded-xl border-2 border-slate-700 bg-slate-700 px-3.5 py-2 text-sm font-extrabold text-white shadow-sm transition active:scale-[0.99] disabled:opacity-50"
          >
            ✓ Không biết
          </button>
        ) : allowUnknown ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2 w-full">
              <button
                type="button"
                disabled={disabled}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!disabled) onToggleUnknown?.(!isUnknown);
                }}
                className="min-h-[46px] w-full inline-flex items-center justify-center rounded-xl border-2 border-slate-300 bg-white px-3 py-2 text-sm font-extrabold text-slate-700 transition hover:bg-slate-50 active:scale-[0.99] disabled:opacity-50"
              >
                Không biết
              </button>

              <button
                type="button"
                onClick={handleSpeakRows}
                aria-label={`Đọc nội dung ${title}`}
                className="min-h-[46px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900 transition hover:bg-amber-100 active:scale-[0.99]"
              >
                <Volume2
                  size={16}
                  className={isSpeakingLocal ? 'animate-pulse text-amber-700' : 'text-amber-700'}
                />
                <span>Đọc nội dung</span>
              </button>
            </div>

            <button
              type="button"
              disabled={disabled}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!disabled) onOpen?.();
              }}
              className="min-h-[46px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-indigo-600 bg-indigo-50 px-3.5 py-2 text-sm font-extrabold text-indigo-800 transition hover:bg-indigo-100 active:scale-[0.99] disabled:opacity-50"
            >
              <Edit3 size={16} className="shrink-0" />
              <span>{actionLabel}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 w-full">
            <button
              type="button"
              onClick={handleSpeakRows}
              aria-label={`Đọc nội dung ${title}`}
              className="min-h-[46px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900 transition hover:bg-amber-100 active:scale-[0.99]"
            >
              <Volume2
                size={16}
                className={isSpeakingLocal ? 'animate-pulse text-amber-700' : 'text-amber-700'}
              />
              <span>Đọc nội dung</span>
            </button>

            <button
              type="button"
              disabled={disabled}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!disabled) onOpen?.();
              }}
              className="min-h-[46px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-indigo-600 bg-indigo-50 px-3 py-2 text-sm font-extrabold text-indigo-800 transition hover:bg-indigo-100 active:scale-[0.99] disabled:opacity-50"
            >
              <Edit3 size={16} className="shrink-0" />
              <span>{actionLabel}</span>
            </button>
          </div>
        )}
      </div>

      {/* Khi chọn "Không biết": ẩn toàn bộ bảng tóm tắt để gọn màn hình Mobile */}
      {isUnknown ? (
        <p className="rounded-xl border border-slate-200 bg-slate-100/80 px-3.5 py-2.5 text-sm font-semibold text-slate-600">
          Đã ghi nhận: Không rõ thông tin {title.toLowerCase()}. (Bấm lại nút &ldquo;✓ Không biết&rdquo; nếu muốn nhập bổ sung).
        </p>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!disabled) onOpen?.();
          }}
          onKeyDown={(e) => {
            if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onOpen?.();
            }
          }}
          className="w-full overflow-hidden rounded-xl border border-slate-300 bg-slate-50/70 text-left transition hover:border-indigo-400 hover:bg-indigo-50/30 cursor-pointer"
        >
          <table className="w-full border-collapse text-sm sm:text-base">
            <tbody>
              {rows.map((row, idx) => (
                <tr
                  key={`${row.label}-${idx}`}
                  className="border-b border-slate-200/90 last:border-b-0"
                >
                  <td className="w-[38%] sm:w-[34%] bg-slate-100/80 px-3 py-2 font-bold text-slate-700 align-top">
                    {row.label}
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-900 break-words align-top">
                    {row.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {errorText && (
        <p className="text-base font-bold text-rose-600">{errorText}</p>
      )}
    </div>
  );
}

const inputCls =
  'min-h-[48px] h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-100 disabled:text-slate-600';
const labelCls = 'block text-base font-semibold text-slate-800 mb-1.5';

export default function StandardMemberForm({
  isOpen = true,
  asModal = true,
  title = 'Thông tin thành viên (SAMF)',
  subtitle = '',
  value,
  onConfirm,
  onClose,
  requiredFields = ['full_name'],
  lockedFields = {},
  hiddenFields = [],
  showExtendedSection = true,
  defaultExtendedOpen = true,
  disabled = false,
}) {
  const [draft, setDraft] = useState(() => normalizeSamfMember(value));
  const [extendedOpen, setExtendedOpen] = useState(defaultExtendedOpen);
  const [zodiacHelperOpen, setZodiacHelperOpen] = useState(false);
  const [selectedZodiacChi, setSelectedZodiacChi] = useState('');
  const [validationError, setValidationError] = useState('');
  const [activeAddrTarget, setActiveAddrTarget] = useState(null); // 'origin' | 'residence' | null
  const [tempAddrKind, setTempAddrKind] = useState('ORIGIN');
  const [tempAddrObj, setTempAddrObj] = useState({ ...EMPTY_ADDRESS });

  useEffect(() => {
    if (isOpen) {
      setDraft(normalizeSamfMember(value));
      setValidationError('');
      setExtendedOpen(defaultExtendedOpen);
    }
  }, [isOpen, value, defaultExtendedOpen]);

  useEffect(() => {
    if (!asModal || !isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [asModal, isOpen]);

  if (asModal && !isOpen) return null;

  const isRequired = (field) => requiredFields.includes(field);
  const isHidden = (field) => hiddenFields.includes(field);
  const isLocked = (field) => Object.prototype.hasOwnProperty.call(lockedFields, field);

  const patchDraft = (patch) => {
    setValidationError('');
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleChildTypeChange = (nextType) => {
    patchDraft({
      child_type: nextType,
    });
  };

  const openSubAddressModal = (target) => {
    if (disabled) return;
    setActiveAddrTarget(target);
    if (target === 'origin') {
      setTempAddrKind(draft.origin_address_kind || 'ORIGIN');
      setTempAddrObj({ ...EMPTY_ADDRESS, ...(draft.origin_address_obj || {}) });
    } else {
      setTempAddrKind(draft.residence_address_kind || 'RESIDENCE');
      setTempAddrObj({
        ...EMPTY_ADDRESS,
        ...(draft.residence_address_obj || {}),
      });
    }
  };

  const confirmSubAddressModal = () => {
    if (activeAddrTarget === 'origin') {
      patchDraft({
        origin_address_kind: tempAddrKind || 'ORIGIN',
        origin_address_obj: { ...EMPTY_ADDRESS, ...tempAddrObj },
      });
    } else if (activeAddrTarget === 'residence') {
      patchDraft({
        residence_address_kind: tempAddrKind || 'RESIDENCE',
        residence_address_obj: { ...EMPTY_ADDRESS, ...tempAddrObj },
      });
    }
    setActiveAddrTarget(null);
  };

  const handleSocialChange = (idx, key, val) => {
    const next = [...(draft.social_links || [])];
    next[idx] = { ...next[idx], [key]: val };
    patchDraft({ social_links: next });
  };

  const handleAddSocial = () => {
    patchDraft({
      social_links: [
        ...(draft.social_links || []),
        { id: `soc-${Date.now()}`, type: 'Facebook', value: '' },
      ],
    });
  };

  const handleRemoveSocial = (idx) => {
    const next = (draft.social_links || []).filter((_, i) => i !== idx);
    patchDraft({
      social_links:
        next.length > 0 ? next : [{ id: 'soc-1', type: '', value: '' }],
    });
  };

  const handleConfirmSubmit = () => {
    if (isRequired('full_name') && !String(draft.full_name || '').trim()) {
      setValidationError('Vui lòng nhập Họ và tên khai sinh.');
      return;
    }
    if (isRequired('is_alive') && typeof draft.is_alive !== 'boolean') {
      setValidationError('Vui lòng chọn tình trạng Còn sống hoặc Đã mất.');
      return;
    }
    if (isRequired('is_clan') && typeof draft.is_clan !== 'boolean') {
      setValidationError('Vui lòng chọn Huyết thống (Nội tộc hoặc Ngoại tộc).');
      return;
    }
    if (isRequired('child_type') && !String(draft.child_type || '').trim()) {
      setValidationError('Vui lòng chọn Thân phận con.');
      return;
    }
    if (isRequired('origin_address')) {
      const originStr = formatSamfAddressLine(draft.origin_address_obj, draft.birth_place);
      if (String(originStr || '').trim().length < 2) {
        setValidationError('Vui lòng chọn đầy đủ Quê quán / Nguyên quán.');
        return;
      }
    }
    if (isRequired('note') && String(draft.note || '').trim().length < 2) {
      setValidationError('Vui lòng nhập Ghi chú nhận diện (tối thiểu 2 ký tự) để Ban Quản trị đối chiếu.');
      return;
    }
    if (
      isRequired('birth_year') &&
      (draft.birth_year === '' || draft.birth_year == null)
    ) {
      setValidationError('Vui lòng nhập Năm sinh.');
      return;
    }
    if (
      draft.is_alive === false &&
      draft.birth_year !== '' &&
      draft.birth_year != null &&
      draft.death_year !== '' &&
      draft.death_year != null &&
      Number(draft.death_year) < Number(draft.birth_year)
    ) {
      setValidationError(
        `Năm mất (${draft.death_year}) không được nhỏ hơn Năm sinh (${draft.birth_year}).`
      );
      return;
    }
    onConfirm?.({
      ...draft,
      birth_place: originSummaryText || draft.birth_place || '',
      current_residence: residenceSummaryText || draft.current_residence || '',
    });
  };

  // [UAT-IMP13-QX-SSOT] Bảo toàn hiển thị chuỗi địa chỉ cũ (birth_place / current_residence)
  // khi hồ sơ REVISION chưa có object hành chính 3 cấp (origin_address_obj / residence_address_obj)
  const originSummaryText = formatSamfAddressLine(
    draft.origin_address_obj,
    draft.birth_place || ''
  );
  const residenceSummaryText = formatSamfAddressLine(
    draft.residence_address_obj,
    draft.current_residence || draft.address || ''
  );

  const formBody = (
    <div className="mx-auto max-w-2xl space-y-5 pb-8">
      {validationError && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-base font-bold text-rose-700">
          {validationError}
        </div>
      )}

      {/* =====================================================================
          PHẦN 1: THÔNG TIN CHUẨN (CORE)
         ===================================================================== */}
      <div className="space-y-4">
        <div className="border-b-2 border-emerald-600 pb-1.5">
          <h4 className="text-base font-extrabold uppercase tracking-wide text-emerald-900">
            Phần 1. Thông tin chuẩn
          </h4>
        </div>

        {/* Họ và tên */}
        <div>
          <label className={labelCls}>
            Họ và tên khai sinh{' '}
            {isRequired('full_name') && (
              <span className="font-bold text-rose-600">*</span>
            )}
          </label>
          <input
            type="text"
            disabled={disabled || isLocked('full_name')}
            value={draft.full_name || ''}
            onKeyDown={(e) => e.stopPropagation()}
            onChange={(e) => patchDraft({ full_name: e.target.value })}
            placeholder="Ví dụ: Nguyễn Văn An"
            className={inputCls}
          />
        </div>

        {/* Giới tính */}
        {!isHidden('gender') && (
          <div>
            <label className={labelCls}>
              Giới tính{' '}
              {isRequired('gender') && (
                <span className="font-bold text-rose-600">*</span>
              )}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {SAMF_GENDER_OPTIONS.map((g) => {
                const active = draft.gender === g.value;
                return (
                  <button
                    key={g.value}
                    type="button"
                    disabled={disabled || isLocked('gender')}
                    onClick={() => patchDraft({ gender: g.value })}
                    className={`min-h-[48px] rounded-xl border text-base font-bold transition ${
                      active
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    } disabled:opacity-60`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tình trạng sống / mất */}
        {!isHidden('is_alive') && (
          <div className="space-y-3">
            <label className={labelCls}>Tình trạng sống / mất</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={disabled}
                onClick={() =>
                  patchDraft({
                    is_alive: true,
                    death_day: '',
                    death_month: '',
                    death_year: '',
                    death_note: '',
                  })
                }
                className={`min-h-[48px] rounded-xl border text-base font-bold transition ${
                  draft.is_alive !== false
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Còn sống
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => patchDraft({ is_alive: false })}
                className={`min-h-[48px] rounded-xl border text-base font-bold transition ${
                  draft.is_alive === false
                    ? 'border-amber-600 bg-amber-50 text-amber-900 shadow-sm'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Đã mất
              </button>
            </div>

            {draft.is_alive === false && (
              <FlexibleLunarDateInput
                label="Ngày mất / Ngày giỗ"
                day={draft.death_day}
                month={draft.death_month}
                year={draft.death_year}
                isLunar={draft.is_death_lunar !== false}
                note={draft.death_note}
                yearPlaceholder="Năm mất"
                unknownYearPrefix="Mất năm"
                knownYearPrefix="Năm"
                helperText="Có thể chỉ nhập Ngày + Tháng giỗ (nếu không nhớ năm) hoặc chọn năm theo Con giáp."
                tone="amber"
                disabled={disabled}
                onChange={({ day, month, year, isLunar, note }) =>
                  patchDraft({
                    death_day: day,
                    death_month: month,
                    death_year: year,
                    is_death_lunar: isLunar,
                    death_note: note,
                  })
                }
              />
            )}
          </div>
        )}

        {/* Ngày sinh */}
        {!isHidden('birth_date') && (
          <FlexibleLunarDateInput
            label="Ngày sinh"
            required={isRequired('birth_year')}
            day={draft.birth_day}
            month={draft.birth_month}
            year={draft.birth_year}
            isLunar={Boolean(draft.is_birth_lunar)}
            note={draft.birth_note}
            yearPlaceholder="Năm sinh"
            unknownYearPrefix="Tuổi"
            knownYearPrefix="Tuổi"
            tone="slate"
            disabled={disabled}
            onChange={({ day, month, year, isLunar, note }) =>
              patchDraft({
                birth_day: day,
                birth_month: month,
                birth_year: year,
                is_birth_lunar: isLunar,
                birth_note: note,
              })
            }
          />
        )}

        {/* Thuộc nội / ngoại tộc (is_clan) */}
        {!isHidden('is_clan') && (
          <div>
            <label className={labelCls}>Huyết thống</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={disabled || isLocked('is_clan')}
                onClick={() => patchDraft({ is_clan: true })}
                className={`min-h-[48px] rounded-xl border px-3 text-base font-bold transition ${
                  draft.is_clan === true
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                } disabled:opacity-60`}
              >
                Nội tộc
              </button>
              <button
                type="button"
                disabled={disabled || isLocked('is_clan')}
                onClick={() => patchDraft({ is_clan: false })}
                className={`min-h-[48px] rounded-xl border px-3 text-base font-bold transition ${
                  draft.is_clan === false
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-800 shadow-sm'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                } disabled:opacity-60`}
              >
                Ngoại tộc
              </button>
            </div>
          </div>
        )}

        {/* Thân phận con (child_type) */}
        {!isHidden('child_type') && (
          <div>
            <label className={labelCls}>Thân phận con</label>
            <select
              disabled={disabled || isLocked('child_type')}
              value={draft.child_type || 'CON_DE'}
              onChange={(e) => handleChildTypeChange(e.target.value)}
              className={inputCls}
            >
              {SAMF_CHILD_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* =====================================================================
          PHẦN 2: THÔNG TIN MỞ RỘNG (EXTENDED)
         ===================================================================== */}
      {showExtendedSection && (
        <div className="space-y-4 pt-2">
          <button
            type="button"
            onClick={() => setExtendedOpen((prev) => !prev)}
            className="flex w-full items-center justify-between border-b-2 border-indigo-600 pb-1.5 text-left"
          >
            <span className="text-base font-extrabold uppercase tracking-wide text-indigo-900">
              Phần 2. Thông tin mở rộng (Quê quán, Cư trú, Liên hệ)
            </span>
            {extendedOpen ? (
              <ChevronUp size={20} className="text-indigo-700" />
            ) : (
              <ChevronDown size={20} className="text-indigo-700" />
            )}
          </button>

          {extendedOpen && (
            <div className="space-y-4">
              {/* Tên tự / Tên hiệu */}
              {!isHidden('alias') && (
                <div>
                  <label className={labelCls}>
                    Tên tự / Tên hiệu / Tên thường gọi
                  </label>
                  <input
                    type="text"
                    disabled={disabled}
                    value={draft.alias || ''}
                    onKeyDown={(e) => e.stopPropagation()}
                    onChange={(e) => patchDraft({ alias: e.target.value })}
                    placeholder="Ví dụ: Tự Phúc Thành, Hiệu Minh Đức..."
                    className={inputCls}
                  />
                </div>
              )}

              {/* Quê quán / Nguyên quán (gọi AddressForm) */}
              {!isHidden('origin_address') && (
                <div className="space-y-2 border-t border-slate-200 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-slate-800">
                      Quê quán / Nguyên quán{' '}
                      {isRequired('origin_address') && (
                        <span className="text-rose-600">*</span>
                      )}
                    </span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => openSubAddressModal('origin')}
                      className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border-2 border-indigo-600 bg-indigo-50 px-3.5 py-1.5 text-sm font-extrabold text-indigo-800 hover:bg-indigo-100"
                    >
                      <MapPin size={16} />
                      <span>
                        {originSummaryText ? 'Sửa quê quán' : 'Chọn quê quán'}
                      </span>
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    readOnly
                    value={originSummaryText}
                    onClick={() => openSubAddressModal('origin')}
                    placeholder="Chạm để chọn Tỉnh/Thành, Phường/Xã quê quán..."
                    className="w-full cursor-pointer resize-none rounded-xl border border-slate-300 bg-slate-100/70 px-3.5 py-2.5 text-base font-semibold text-slate-800"
                  />
                </div>
              )}

              {/* Địa chỉ cư trú hiện tại (gọi AddressForm) */}
              {!isHidden('residence_address') && (
                <div className="space-y-2 border-t border-slate-200 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-slate-800">
                      Địa chỉ cư trú hiện tại
                    </span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => openSubAddressModal('residence')}
                      className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border-2 border-indigo-600 bg-indigo-50 px-3.5 py-1.5 text-sm font-extrabold text-indigo-800 hover:bg-indigo-100"
                    >
                      <MapPin size={16} />
                      <span>
                        {residenceSummaryText
                          ? 'Sửa nơi ở hiện tại'
                          : 'Chọn nơi ở hiện tại'}
                      </span>
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    readOnly
                    value={residenceSummaryText}
                    onClick={() => openSubAddressModal('residence')}
                    placeholder="Chạm để chọn Tỉnh/Thành, Phường/Xã nơi ở hiện tại..."
                    className="w-full cursor-pointer resize-none rounded-xl border border-slate-300 bg-slate-100/70 px-3.5 py-2.5 text-base font-semibold text-slate-800"
                  />
                </div>
              )}

              {/* Mạng xã hội liên hệ — dùng chung SocialChannelsEditor (SSOT) */}
              {!isHidden('social_links') && (
                <div className="space-y-2.5 border-t border-slate-200 pt-3">
                  <SocialChannelsEditor
                    channels={(draft.social_links || []).map((item, idx) => ({
                      id: item?.id || `soc-${idx + 1}`,
                      platform: String(item?.platform || item?.type || '').toUpperCase(),
                      label: item?.label || '',
                      value: item?.value || '',
                      qr_media_id: item?.qr_media_id || '',
                      qr_url: item?.qr_url || '',
                      qr_decoded_url: item?.qr_decoded_url || '',
                      is_contact_public: item?.is_contact_public !== false,
                    }))}
                    onChange={(nextChannels) =>
                      setDraft((prev) => ({
                        ...prev,
                        social_links: (nextChannels || []).map((ch, idx) => ({
                          id: ch.id || `soc-${idx + 1}`,
                          type: ch.platform || '',
                          platform: ch.platform || '',
                          label: ch.label || '',
                          value: ch.value || '',
                          qr_media_id: ch.qr_media_id || '',
                          qr_url: ch.qr_url || '',
                          qr_decoded_url: ch.qr_decoded_url || '',
                          is_contact_public: ch.is_contact_public !== false,
                        })),
                      }))
                    }
                    memberId={draft.id || draft.member_id || ''}
                    tenantId={draft.tenant_id || ''}
                    memberName={draft.full_name || ''}
                    allowQrUpload={Boolean(draft.id || draft.member_id)}
                  />
                </div>
              )}

              {/* Ghi chú nhận diện (note) */}
              {!isHidden('note') && (
                <div className="space-y-1.5 border-t border-slate-200 pt-3">
                  <label className={labelCls}>
                    Ghi chú / Thông tin nhận diện thêm{' '}
                    {isRequired('note') && (
                      <span className="text-rose-600">*</span>
                    )}
                  </label>
                  <textarea
                    rows={3}
                    disabled={disabled}
                    value={draft.note || ''}
                    onKeyDown={(e) => e.stopPropagation()}
                    onChange={(e) => patchDraft({ note: e.target.value })}
                    placeholder="Ghi rõ đời thứ mấy, chi/phái, tên bố/mẹ của người này, nghề nghiệp hoặc nơi an táng để Ban Quản trị đối chiếu..."
                    className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (!asModal) {
    return formBody;
  }

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => e.stopPropagation()}
      style={{ zIndex: 2147483647 }}
      className="fixed inset-0 h-[100dvh] flex flex-col bg-white"
    >
      {/* Header cố định */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3.5 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <UserCheck size={22} className="shrink-0 text-emerald-700" />
          <div className="min-w-0">
            <h3 className="truncate text-lg font-extrabold text-slate-900">
              {title}
            </h3>
            {subtitle && (
              <p className="truncate text-xs font-semibold text-slate-500">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng biểu mẫu"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
        >
          <X size={20} />
        </button>
      </div>

      {/* Thân cuộn */}
      <div className="flex-1 overflow-y-auto px-4 py-4">{formBody}</div>

      {/* Footer cố định */}
      <div className="border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.06)]">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[50px] flex-1 rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-700 hover:bg-slate-50"
          >
            Quay lại
          </button>
          <button
            type="button"
            onClick={handleConfirmSubmit}
            className="min-h-[50px] flex-[1.4] rounded-xl bg-emerald-700 px-4 text-base font-extrabold text-white shadow-sm hover:bg-emerald-800"
          >
            Xác nhận
          </button>
        </div>
      </div>

      {/* Sub-Modal AddressForm lồng cấp độ cao hơn khi chọn Quê quán / Nơi ở */}
      {activeAddrTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Khai báo địa chỉ chi tiết"
          onClick={(e) => e.stopPropagation()}
          style={{ zIndex: 2147483647 }}
          className="fixed inset-0 h-[100dvh] flex flex-col bg-white"
        >
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3.5 shadow-sm">
            <div className="flex items-center gap-2 min-w-0">
              <MapPin size={22} className="shrink-0 text-indigo-700" />
              <h3 className="truncate text-lg font-extrabold text-slate-900">
                {activeAddrTarget === 'origin'
                  ? 'Quê quán / Nguyên quán'
                  : 'Địa chỉ cư trú hiện tại'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveAddrTarget(null)}
              aria-label="Đóng địa chỉ"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700"
            >
              <X size={20} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4">
            <div className="mx-auto max-w-2xl pb-6">
              <AddressForm
                value={tempAddrObj}
                usageKind={tempAddrKind}
                onUsageKindChange={(nextKind) => setTempAddrKind(nextKind)}
                enableServerSearch={false}
                showGeoFields={false}
                onChange={(nextAddr) => setTempAddrObj(nextAddr)}
              />
            </div>
          </div>

          <div className="border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.06)]">
            <div className="mx-auto flex max-w-2xl items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveAddrTarget(null)}
                className="min-h-[50px] flex-1 rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-700"
              >
                Quay lại
              </button>
              <button
                type="button"
                onClick={confirmSubAddressModal}
                className="min-h-[50px] flex-[1.4] rounded-xl bg-emerald-700 px-4 text-base font-extrabold text-white shadow-sm"
              >
                Xác nhận địa chỉ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalNode, document.body);
}
