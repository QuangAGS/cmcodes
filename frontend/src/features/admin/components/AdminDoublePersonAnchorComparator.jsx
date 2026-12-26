/**
 * ============================================================================
 * PATH       : src/features/admin/components/AdminDoublePersonAnchorComparator.jsx
 * DATETIME   : 2026-12-21T12:05:00+07:00
 * VERSION    : 2.1.0-DPF-DEDUP-ANCHOR-SSOT
 * DESCRIPTION:
 * - Form Đối chiếu Song song Hai Cột (DPF - Double-Person Form) dạng Full-Screen
 *   Sheet tối ưu cho Mobile (390px) lẫn Desktop.
 * - Hỗ trợ đầy đủ 2 chế độ: mode="ANCHOR" (Điểm neo chính) & mode="DEDUP" (Kiểm tra trùng lặp).
 * ============================================================================
 */

import React, { useState, useCallback, useEffect } from 'react';
import {
  Search,
  CheckCircle2,
  Loader2,
  Eye,
  X,
  Columns2,
} from 'lucide-react';
import { searchMembers, unwrapMembers } from '../../member/api/memberSearchApi.js';
import { extractApiErrorInfo } from '../../../shared/hooks/useTurnstileFailClosed.js';

const ROLE_VI_LABELS = {
  CHA: 'Cha đẻ (Mục III.1)',
  ME: 'Mẹ đẻ (Mục III.2)',
  ONG: 'Ông đời trên (Mục III.3)',
  BA: 'Bà đời trên (Mục III.4)',
  VO_CHONG: 'Vợ / Chồng (Mục III.5)',
};

const CHILD_TYPE_VI = {
  CON_DE: 'Con đẻ',
  CON_NUOI: 'Con nuôi',
  CON_DAU: 'Con dâu',
  CON_RE: 'Con rể',
  CON_DO_DAU: 'Con đỡ đầu',
  KHAC: 'Khác',
};

const DEDUP_OPTIONS = [
  { value: 'CONFIRMED_ANCHOR', label: '1. Đúng là 1 người — Gộp vào hồ sơ gốc', tone: 'emerald' },
  { value: 'NEED_EXPLAIN', label: '2. Chưa chắc chắn — Yêu cầu giải trình', tone: 'amber' },
  { value: 'DOWNGRADE_ANC0', label: '3. Hai người khác nhau — Giữ riêng', tone: 'slate' },
];

const ANCHOR_OPTIONS = [
  { value: 'CONFIRMED_ANCHOR', label: '1. Xác nhận điểm nối thật', tone: 'emerald' },
  { value: 'NEEDS_REVISION', label: '2. Nghi ngờ — Yêu cầu giải trình', tone: 'amber' },
  { value: 'DOWNGRADED_TO_ANC0', label: '3. Chắc chắn không phải là điểm nối', tone: 'slate' },
];

function normalizeVi(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compareField(key, v1, v2) {
  const n1 = normalizeVi(v1);
  const n2 = normalizeVi(v2);
  if (!n2 || n2 === 'chua chon' || n2 === 'chua ghi tren so') {
    return {
      text: 'Lệch',
      badgeCls: 'bg-orange-100 text-orange-900 border border-orange-300',
      boxCls: 'border-orange-200 bg-orange-50/40',
    };
  }
  if (n1 && n1 === n2) {
    return {
      text: 'Khớp',
      badgeCls: 'bg-emerald-100 text-emerald-900 border border-emerald-300',
      boxCls: 'border-emerald-300 bg-emerald-50/70',
    };
  }
  if (key === 'birthYear') {
    const y1 = parseInt(v1, 10);
    const y2 = parseInt(v2, 10);
    if (!Number.isNaN(y1) && !Number.isNaN(y2) && Math.abs(y1 - y2) <= 4) {
      return {
        text: 'Gần giống',
        badgeCls: 'bg-amber-100 text-amber-900 border border-amber-300',
        boxCls: 'border-amber-300 bg-amber-50/70',
      };
    }
  }
  const tokens = n1.split(' ').filter((t) => t.length >= 3);
  if (tokens.length > 0 && tokens.some((t) => n2.includes(t))) {
    return {
      text: 'Gần giống',
      badgeCls: 'bg-amber-100 text-amber-900 border border-amber-300',
      boxCls: 'border-amber-300 bg-amber-50/70',
    };
  }
  return {
    text: 'Lệch',
    badgeCls: 'bg-orange-100 text-orange-900 border border-orange-300',
    boxCls: 'border-orange-200 bg-orange-50/40',
  };
}

function formatOriginText(samfObj) {
  if (!samfObj || typeof samfObj !== 'object') return 'Chưa khai báo';
  const addr = samfObj.origin_address_obj || samfObj.birth_place_obj || {};
  const str =
    addr.full_address ||
    [addr.line1, addr.sub_locality, addr.locality, addr.admin_area]
      .filter(Boolean)
      .join(', ') ||
    samfObj.birth_place ||
    '';
  return String(str).trim() || 'Chưa khai báo';
}

function formatDbMemberOrigin(m) {
  if (!m || typeof m !== 'object') return 'Chưa ghi trên sổ';
  const str =
    m.origin_address?.full_address ||
    m.birth_place ||
    m.hometown ||
    m.current_address?.full_address ||
    '';
  return String(str).trim() || 'Chưa ghi trên sổ';
}

function mapGuestToDpfFields(samf = {}) {
  const genderLabel =
    samf.gender === 'NU' ? 'Nữ' : samf.gender === 'NAM' ? 'Nam' : 'Khác';
  const aliveLabel =
    samf.is_alive === false
      ? `Đã mất${samf.death_year ? ` (${samf.death_year})` : ''}`
      : 'Còn sống';
  const clanLine =
    samf.is_clan === false
      ? 'Ngoại tộc'
      : samf.is_clan === true
        ? 'Nội tộc'
        : 'Chưa xác định';
  const childRole = CHILD_TYPE_VI[samf.child_type] || samf.child_type || 'Chưa rõ';
  const genBranch = [
    samf.generation ? `Đời ${samf.generation}` : '',
    samf.branch_name || '',
  ]
    .filter(Boolean)
    .join(' / ');

  return {
    fullName: samf.full_name || 'Chưa khai báo',
    alias: samf.alias || samf.alias_name || 'Không có',
    gender: genderLabel,
    birthYear: samf.birth_year ? String(samf.birth_year) : 'Chưa rõ',
    alive: aliveLabel,
    clanLine,
    childRole,
    hometown: formatOriginText(samf),
    genBranch: genBranch || 'Chưa rõ',
    note: samf.note || samf.biography || 'Không có',
  };
}

function mapDbToDpfFields(m) {
  if (!m) {
    return {
      fullName: 'Chưa chọn',
      alias: '—',
      gender: '—',
      birthYear: '—',
      alive: '—',
      clanLine: '—',
      childRole: '—',
      hometown: '—',
      genBranch: '—',
      note: '—',
    };
  }
  const genderLabel =
    m.gender === 'NU' ? 'Nữ' : m.gender === 'NAM' ? 'Nam' : 'Khác';
  const aliveLabel =
    m.is_alive === false
      ? `Đã mất${m.death_year ? ` (${m.death_year})` : ''}`
      : 'Còn sống';
  const clanLine = m.is_clan === false ? 'Ngoại tộc' : 'Nội tộc';
  const childRole = CHILD_TYPE_VI[m.child_type] || m.child_type || 'Chưa rõ';
  const genBranch = [
    m.generation ? `Đời ${m.generation}` : '',
    m.branch?.name || m.branch_name || '',
  ]
    .filter(Boolean)
    .join(' / ');

  return {
    fullName: m.full_name || '—',
    alias: m.alias || m.alias_name || 'Không ghi nhận',
    gender: genderLabel,
    birthYear: m.birth_year ? String(m.birth_year) : 'Chưa rõ',
    alive: aliveLabel,
    clanLine,
    childRole,
    hometown: formatDbMemberOrigin(m),
    genBranch: genBranch || 'Chưa rõ',
    note: m.note || m.biography || 'Không có',
  };
}

const DPF_FIELDS = [
  { key: 'fullName', label: 'Họ và tên' },
  { key: 'alias', label: 'Tên tự / tên húy' },
  { key: 'gender', label: 'Giới tính' },
  { key: 'birthYear', label: 'Năm sinh' },
  { key: 'alive', label: 'Tình trạng sống / mất' },
  { key: 'clanLine', label: 'Nội tộc / Ngoại tộc' },
  { key: 'childRole', label: 'Thân phận con' },
  { key: 'hometown', label: 'Quê quán' },
  { key: 'genBranch', label: 'Đời thứ / Chi nhánh' },
  { key: 'note', label: 'Ghi chú phả hệ' },
];

export default function AdminDoublePersonAnchorComparator({
  mode = 'ANCHOR',
  tenantId = '',
  declaredRole = '',
  guestRelativeEntry = null,
  resolutionStatus = 'PENDING_ADMIN_VERIFY',
  confirmedDbMember = null,
  anchorNote = '',
  disabled = false,
  onConfirmAnchorMember,
  onDowngradeToAnc0,
  onRequestRevisionWithDraftNote,
  onInspectGuestDetail,
}) {
  const isDedup = mode === 'DEDUP';
  const decisionOptions = isDedup ? DEDUP_OPTIONS : ANCHOR_OPTIONS;

  const [isOpen, setIsOpen] = useState(false);
  const [keyword, setKeyword] = useState(
    guestRelativeEntry?.samfValue?.full_name || ''
  );
  const [searching, setSearching] = useState(false);
  const [candidates, setCandidates] = useState([]);
  const [searchError, setSearchError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [tempCandidate, setTempCandidate] = useState(confirmedDbMember || null);
  const [tempDecision, setTempDecision] = useState(
    resolutionStatus && resolutionStatus !== 'PENDING_ADMIN_VERIFY'
      ? resolutionStatus
      : ''
  );
  const [tempNote, setTempNote] = useState(anchorNote || '');
  const [localError, setLocalError] = useState('');

  const guestSamf = guestRelativeEntry?.inspect?.samfValue || guestRelativeEntry?.samfValue || {};
  const guestSummaryName =
    guestSamf.full_name ||
    (guestRelativeEntry?.summaryText && guestRelativeEntry.summaryText !== 'Chưa khai báo'
      ? guestRelativeEntry.summaryText
      : '');
  const guestFields = mapGuestToDpfFields({ ...guestSamf, full_name: guestSummaryName || guestSamf.full_name });
  const dbFields = mapDbToDpfFields(tempCandidate);

  const roleTitle =
    ROLE_VI_LABELS[declaredRole] ||
    guestRelativeEntry?.codeLabel ||
    (isDedup ? 'Đối chiếu trùng lặp • Người đăng ký' : 'Người thân được chỉ định nối cây');

  const handleSearchDb = useCallback(async (overrideQuery) => {
    const q = String(overrideQuery !== undefined ? overrideQuery : keyword || '').trim();
    if (q.length < 2) {
      setSearchError('Vui lòng nhập ít nhất 2 ký tự họ tên hoặc SĐT để tìm trên sổ họ.');
      return;
    }
    setSearching(true);
    setSearchError('');
    try {
      const resp = await searchMembers({
        q,
        ...(tenantId ? { tenantId } : {}),
        limit: 15,
      });
      const list = unwrapMembers(resp);
      setCandidates(Array.isArray(list) ? list : []);
      setHasSearched(true);
    } catch (err) {
      const info = extractApiErrorInfo(err);
      setSearchError(info.message || 'Không thể tra cứu sổ họ lúc này.');
    } finally {
      setSearching(false);
    }
  }, [keyword, tenantId]);

  useEffect(() => {
    if (isOpen) {
      setTempCandidate(confirmedDbMember || null);
      setTempDecision(
        resolutionStatus && resolutionStatus !== 'PENDING_ADMIN_VERIFY'
          ? resolutionStatus
          : ''
      );
      setTempNote(anchorNote || '');
      setLocalError('');
      const initialQ = String(guestSamf.full_name || keyword || '').trim();
      if (initialQ.length >= 2 && !hasSearched) {
        handleSearchDb(initialQ);
      }
    }
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSaveAndClose = () => {
    setLocalError('');
    if (!tempDecision) {
      setLocalError('Vui lòng chọn 1 trong 3 kết luận trước khi lưu.');
      return;
    }
    if (tempDecision === 'CONFIRMED_ANCHOR') {
      if (!tempCandidate?.id) {
        setLocalError(
          isDedup
            ? 'Vui lòng chọn 1 hồ sơ gốc trên sổ họ để gộp.'
            : 'Vui lòng tìm và chọn 1 thành viên thật trên sổ họ để xác nhận điểm nối.'
        );
        return;
      }
      onConfirmAnchorMember?.(tempCandidate, String(tempNote || '').trim());
    } else if (tempDecision === 'NEEDS_REVISION' || tempDecision === 'NEED_EXPLAIN') {
      onRequestRevisionWithDraftNote?.(
        String(tempNote || '').trim() ||
          `Cần giải trình làm rõ thông tin ${roleTitle}.`
      );
    } else if (tempDecision === 'DOWNGRADED_TO_ANC0' || tempDecision === 'DOWNGRADE_ANC0') {
      onDowngradeToAnc0?.(String(tempNote || '').trim());
    }
    setIsOpen(false);
  };

  const activeOption = decisionOptions.find((o) => o.value === resolutionStatus);
  const conclusionBoxCls =
    resolutionStatus === 'CONFIRMED_ANCHOR'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
      : resolutionStatus === 'NEEDS_REVISION' || resolutionStatus === 'NEED_EXPLAIN'
        ? 'border-amber-300 bg-amber-50 text-amber-950'
        : 'border-slate-300 bg-slate-100 text-slate-900';

  return (
    <>
      <div
        className={`rounded-2xl border-[3px] p-3.5 space-y-3 ${
          isDedup ? 'border-rose-400 bg-rose-50/50' : 'border-amber-500 bg-amber-50/60'
        }`}
      >
        <div
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-extrabold text-white uppercase tracking-wide ${
            isDedup ? 'bg-rose-600' : 'bg-amber-600'
          }`}
        >
          {isDedup ? 'Kiểm tra & Gộp hồ sơ trùng' : 'Điểm neo chính • Cần đối chiếu kỹ'}
        </div>

        <div className="space-y-1">
          <div
            className={`text-[14px] font-extrabold uppercase tracking-wide ${
              isDedup ? 'text-rose-900' : 'text-amber-900'
            }`}
          >
            {roleTitle}
          </div>
          <div className="text-[19px] font-extrabold text-slate-900 leading-snug">
            {guestFields.fullName} —{' '}
            {guestSamf.is_alive === false
              ? [
                  guestSamf.birth_year ? `Sinh ${guestSamf.birth_year}` : '',
                  guestSamf.death_year ? `Mất ${guestSamf.death_year}` : 'Đã mất',
                ]
                  .filter(Boolean)
                  .join(' · ')
              : [
                  'Còn sống',
                  guestSamf.birth_year ? `Sinh ${guestSamf.birth_year}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
          </div>
          {guestSamf.is_alive === false &&
            Number(guestSamf.birth_year) > 0 &&
            Number(guestSamf.death_year) > 0 &&
            Number(guestSamf.death_year) < Number(guestSamf.birth_year) && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-[13px] font-bold text-rose-800">
                ⚠️ Lỗi logic ngày tháng: Năm mất ({guestSamf.death_year}) nhỏ hơn năm sinh ({guestSamf.birth_year}).
              </div>
            )}
          <div className="text-[15px] font-medium text-slate-700 leading-snug">
            {guestFields.gender} • {guestFields.clanLine} • {guestFields.childRole}
            {guestFields.genBranch !== 'Chưa rõ' ? ` • ${guestFields.genBranch}` : ''}
          </div>
        </div>

        {activeOption && (
          <div className={`rounded-xl border p-3 space-y-1 ${conclusionBoxCls}`}>
            <div className="text-[13px] font-extrabold uppercase tracking-wide opacity-75">
              Kết luận cuối của Admin:
            </div>
            <div className="text-[16px] font-extrabold">{activeOption.label}</div>
            {confirmedDbMember?.full_name && resolutionStatus === 'CONFIRMED_ANCHOR' && (
              <div className="text-[15px] font-semibold">
                Đối tượng DB: {confirmedDbMember.full_name}
                {confirmedDbMember.birth_year ? ` (${confirmedDbMember.birth_year})` : ''}
                {confirmedDbMember.branch?.name ? ` - ${confirmedDbMember.branch.name}` : ''}
              </div>
            )}
            {anchorNote && (
              <div className="text-[15px] pt-1 border-t border-black/10">
                <strong>Bút phê:</strong> {anchorNote}
              </div>
            )}
          </div>
        )}

        {isDedup ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setIsOpen(true)}
            className="w-full min-h-[48px] px-4 rounded-xl bg-blue-700 active:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-600 text-white font-bold text-[15px] flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Columns2 className="w-4 h-4 shrink-0" />
            <span>Mở đối chiếu DPF (Soi kỹ 10 chỉ tiêu)</span>
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => (onInspectGuestDetail ? onInspectGuestDetail() : setIsOpen(true))}
              className="min-h-[48px] px-2 rounded-xl border border-blue-200 bg-blue-50 active:bg-blue-100 text-blue-800 font-bold text-[15px] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-4 h-4 shrink-0" />
              <span>Xem chi tiết</span>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setIsOpen(true)}
              className="min-h-[48px] px-2 rounded-xl bg-blue-700 active:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-600 text-white font-bold text-[15px] flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Columns2 className="w-4 h-4 shrink-0" />
              <span>Mở đối chiếu</span>
            </button>
          </div>
        )}
      </div>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-white flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="Đối chiếu 2 cột (DPF)"
        >
          <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 shrink-0 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div
                  className={`text-[13px] font-extrabold uppercase tracking-wide ${
                    isDedup ? 'text-rose-700' : 'text-amber-800'
                  }`}
                >
                  {isDedup ? 'Kiểm tra & Gộp hồ sơ trùng (DPF)' : 'Đối chiếu 2 cột (DPF) • Điểm neo chính'}
                </div>
                <h2 className="text-[19px] font-extrabold text-slate-900 truncate">
                  {roleTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="min-w-[44px] min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Đóng DPF"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-5 h-5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSearchDb();
                    }
                  }}
                  placeholder="Tìm tên, tên tự, năm sinh, ghi chú..."
                  className="w-full min-h-[46px] pl-10 pr-3 rounded-xl border-2 border-slate-300 focus:border-blue-700 focus:outline-none text-[16px] text-slate-900 bg-white"
                />
              </div>
              <button
                type="button"
                onClick={() => handleSearchDb()}
                disabled={searching}
                className="min-h-[46px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-[15px] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <span>Tìm</span>
              </button>
            </div>

            {searchError && (
              <div className="text-[14px] font-semibold text-rose-700">{searchError}</div>
            )}

            <div className="space-y-1.5">
              <div className="text-[14px] font-bold text-slate-600">
                {hasSearched
                  ? `Kết quả tìm thấy trong sổ họ (${candidates.length}):`
                  : 'Nhập từ khóa và bấm Tìm để tra cứu sổ họ:'}
              </div>
              <div className="flex flex-col gap-1.5 max-h-[156px] overflow-y-auto pr-0.5">
                {hasSearched && candidates.length === 0 && (
                  <div className="text-[15px] text-slate-600 py-1">
                    Không tìm thấy ứng viên phù hợp từ khóa.
                  </div>
                )}
                {candidates.map((c) => {
                  const active = tempCandidate?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setTempCandidate(c)}
                      className={`w-full min-h-[46px] px-3.5 py-2 rounded-xl border-2 font-bold text-[15px] text-left flex items-center justify-between gap-2 cursor-pointer transition ${
                        active
                          ? 'border-blue-700 bg-blue-700 text-white shadow-sm'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <span className="leading-snug">
                        {c.full_name}
                        {c.birth_year ? ` (${c.birth_year})` : ''}
                        {c.branch?.name ? ` - ${c.branch.name}` : ''}
                      </span>
                      {active && <CheckCircle2 className="w-5 h-5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 px-4 py-2 bg-slate-100 border-b border-slate-200 text-[14px] font-bold shrink-0">
            <div className="text-blue-900 flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-700 shrink-0" />
              <span className="truncate">Khai báo (Cố định)</span>
            </div>
            <div className="text-emerald-900 flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-700 shrink-0" />
              <span className="truncate">Sổ họ DB (Đang chọn)</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 bg-slate-50 pb-28 max-w-3xl w-full mx-auto">
            {DPF_FIELDS.map((f) => {
              const v1 = guestFields[f.key] || '—';
              const v2 = dbFields[f.key] || '—';
              const st = compareField(f.key, v1, tempCandidate ? v2 : '');
              return (
                <div key={f.key} className={`rounded-2xl border p-3 ${st.boxCls}`}>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[15px] font-bold text-slate-800">{f.label}</span>
                    <span className={`shrink-0 px-2.5 py-0.5 rounded-full text-[13px] font-extrabold ${st.badgeCls}`}>
                      {st.text}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-blue-50/80 border border-blue-100 p-2.5 text-[16px] font-medium text-slate-900 leading-snug break-words">
                      {v1}
                    </div>
                    <div className="rounded-xl bg-white border border-slate-200 p-2.5 text-[16px] font-semibold text-slate-900 leading-snug break-words">
                      {v2}
                    </div>
                  </div>
                </div>
              );
            })}

            <div className="mt-4 rounded-2xl border-2 border-amber-400 bg-amber-50/70 p-3.5 space-y-3">
              <div className="text-[17px] font-extrabold text-slate-900">
                {isDedup ? 'Kết luận đối chiếu trùng lặp danh tính:' : 'Kết luận điểm nối vào cây gia phả:'}
              </div>
              <div className="space-y-2">
                {decisionOptions.map((opt) => {
                  const active = tempDecision === opt.value;
                  const cls =
                    opt.tone === 'emerald'
                      ? active
                        ? 'border-emerald-700 bg-emerald-700 text-white'
                        : 'border-slate-300 bg-white text-slate-900'
                      : opt.tone === 'amber'
                        ? active
                          ? 'border-amber-700 bg-amber-600 text-white'
                          : 'border-slate-300 bg-white text-slate-900'
                        : active
                          ? 'border-slate-800 bg-slate-800 text-white'
                          : 'border-slate-300 bg-white text-slate-900';

                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setTempDecision(opt.value);
                        setLocalError('');
                      }}
                      className={`w-full min-h-[50px] px-3.5 rounded-xl border-2 font-bold text-[16px] text-left flex items-center justify-between cursor-pointer transition ${cls}`}
                    >
                      <span>{opt.label}</span>
                      {active && <CheckCircle2 className="w-5 h-5 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="block text-[16px] font-bold text-slate-900">
                  Bút phê đối chiếu:
                </label>
                <textarea
                  rows={3}
                  value={tempNote}
                  onChange={(e) => setTempNote(e.target.value)}
                  placeholder="Ghi rõ lý do xác nhận, điểm nghi ngờ cần giải trình..."
                  className="w-full rounded-xl border-2 border-slate-300 focus:border-blue-700 focus:outline-none bg-white p-3 text-[16px] text-slate-900 leading-snug"
                />
              </div>

              {localError && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-[15px] font-bold text-rose-800">
                  {localError}
                </div>
              )}
            </div>
          </div>

          <div className="fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 px-4 py-3 shadow-[0_-4px_12px_rgba(15,23,42,0.08)]">
            <div className="max-w-3xl mx-auto">
              <button
                type="button"
                disabled={!tempDecision}
                onClick={handleSaveAndClose}
                className={`w-full min-h-[52px] rounded-xl font-bold text-[17px] shadow-sm transition ${
                  tempDecision
                    ? 'bg-blue-700 hover:bg-blue-800 text-white cursor-pointer'
                    : 'bg-slate-300 text-slate-500 cursor-not-allowed'
                }`}
              >
                Lưu kết luận &amp; Quay lại
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
