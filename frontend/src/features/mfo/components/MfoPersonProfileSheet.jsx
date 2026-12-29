/**
 * =============================================================================
 * PATH        : frontend/src/features/mfo/components/MfoPersonProfileSheet.jsx
 * DATETIME    : 2026-11-29T20:25:00+07:00
 * VERSION     : 3.1.0-WP-U5L-03-MEMBER-REUSE-ALERT
 * DESCRIPTION : Hồ sơ dạng lớp nổi trên cây (Cửa 2 / Adaptive 5L Builder);
 *               controlled, bảo toàn 100% props & logic v3.0.7, bổ sung:
 *               - Cảnh báo Tái sử dụng Thành viên Sổ Họ (Member Reuse Alert) khi gõ tên.
 *               - Cho phép EU tái sử dụng người đã có trên Sổ Họ (gắn cờ báo Admin Cửa 2)
 *                 hoặc xác nhận tạo người mới.
 * CHANGELOGS  :
 * - 2026-10-29T09:31:00+07:00 | 3.0.7 | Truyền siblingSeq từ parent để hiện thứ tự con.
 * - 2026-11-29T20:25:00+07:00 | 3.1.0 | Bổ sung Member Reuse Alert đối chiếu Sổ Họ.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4. Bảo toàn props & hành vi cũ.
 */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, UserCheck, X } from 'lucide-react';
import { searchMembers, unwrapMembers } from '../../member/api/memberSearchApi.js';
import FlexibleLunarDateInput from '../../../shared/components/FlexibleLunarDateInput.jsx';

export default function MfoPersonProfileSheet({
  item,
  choices = [],
  value = {},
  onPick,
  onChange,
  onSave,
  onClose,
  busy,
  readOnly,
  relationNote,
  siblingSeq,
  dirty,
}) {
  const [duplicateCandidates, setDuplicateCandidates] = useState([]);
  const [searchingBook, setSearchingBook] = useState(false);
  const [showEsapExtra, setShowEsapExtra] = useState(false);
  const searchTimerRef = useRef(null);

  const currentName = String(value?.full_name || '').trim();
  const reusedMemberId = value?.reused_existing_member_id || null;

  useEffect(() => {
    if (!item || readOnly || reusedMemberId || currentName.length < 2) {
      setDuplicateCandidates([]);
      return undefined;
    }
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(async () => {
      setSearchingBook(true);
      try {
        const res = await searchMembers({ q: currentName, limit: 5 });
        const list = unwrapMembers(res).filter(
          (m) => m && !m.deleted_at && !m.merged_into_id
        );
        setDuplicateCandidates(list);
      } catch {
        setDuplicateCandidates([]);
      } finally {
        setSearchingBook(false);
      }
    }, 350);

    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [item, readOnly, reusedMemberId, currentName]);

  if (!item && !choices.length) return null;

  const field = 'mt-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base';

  function set(key, valueNext) {
    onChange({
      ...value,
      [key]: valueNext,
    });
  }

  function handleSelectExistingMember(member) {
    const memberGender = String(member.gender || '').toUpperCase();
    onChange({
      ...value,
      full_name: member.full_name || member.name || value.full_name || '',
      gender: ['NAM', 'NU', 'KHAC'].includes(memberGender) ? memberGender : (value.gender || ''),
      is_alive: typeof member.is_alive === 'boolean' ? member.is_alive : (value.is_alive ?? true),
      is_clan: typeof member.is_clan === 'boolean' ? member.is_clan : (value.is_clan ?? true),
      birth_year: member.birth_year ?? value.birth_year ?? '',
      reused_existing_member_id: member.id,
      reused_existing_member_name: member.full_name || member.name || '',
      reused_existing_member_generation: member.generation ?? null,
      is_reused_existing_member: true,
    });
    setDuplicateCandidates([]);
  }

  function handleClearReusedMember() {
    onChange({
      ...value,
      reused_existing_member_id: null,
      reused_existing_member_name: null,
      reused_existing_member_generation: null,
      is_reused_existing_member: false,
    });
  }

  function boolSelect(key, label, yes, no) {
    return (
      <label className="block text-sm font-semibold text-slate-800">
        {label}
        <select
          className={field}
          disabled={busy || readOnly}
          value={typeof value[key] === 'boolean' ? String(value[key]) : ''}
          onChange={(e) =>
            set(key, e.target.value === '' ? null : e.target.value === 'true')
          }
        >
          <option value="">Bấm để chọn</option>
          <option value="true">{yes}</option>
          <option value="false">{no}</option>
        </select>
      </label>
    );
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-900/50 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mfo-profile-title"
    >
      <section className="max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 shadow-xl">
        <h2 id="mfo-profile-title" className="text-lg font-bold text-slate-900">
          {!item
            ? 'Bấm chọn người nào dưới đây để nhập tạo hồ sơ cho họ?'
            : item.kind === 'child'
              ? 'Hồ sơ của người con này'
              : item.kind === 'spouse'
                ? 'Hồ sơ của người Vợ/Chồng này'
                : 'Hồ sơ người này'}
        </h2>

        {!item ? (
          choices.map((choice) => (
            <button
              key={choice.key}
              type="button"
              className="mt-2 min-h-12 w-full rounded-xl border px-3 text-left font-semibold text-slate-800"
              onClick={() => onPick(choice)}
            >
              {choice.label || (choice.kind === 'spouse' ? 'Hôn phối' : 'Người xin thêm')}
            </button>
          ))
        ) : (
          <div className="mt-3 space-y-3">
            {relationNote ? (
              <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                {relationNote}
              </p>
            ) : null}

            {/* Hiển thị trạng thái đã chọn tái sử dụng người trên Sổ Họ */}
            {reusedMemberId ? (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <UserCheck className="h-5 w-5 shrink-0 text-amber-800 mt-0.5" />
                    <div className="text-sm text-amber-950">
                      <p className="font-bold">
                        Đang dùng lại người đã có trên Sổ Họ
                      </p>
                      <p className="mt-0.5">
                        <strong>{value.reused_existing_member_name || value.full_name}</strong>
                        {value.reused_existing_member_generation != null
                          ? ` • Đời ${value.reused_existing_member_generation}`
                          : ''}
                      </p>
                      <p className="mt-1 text-xs text-amber-900">
                        Hệ thống sẽ tự động báo cho Quản trị viên kiểm tra tại Cửa 2 để tránh trùng lặp.
                      </p>
                    </div>
                  </div>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={handleClearReusedMember}
                      aria-label="Hủy dùng lại người trên sổ"
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-amber-300 bg-white text-amber-900"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ) : null}

            <label className="block text-sm font-semibold text-slate-800">
              Họ tên (Bắt buộc)
              <input
                autoFocus
                className={field}
                disabled={busy || readOnly}
                value={value.full_name || ''}
                onChange={(e) => set('full_name', e.target.value)}
                placeholder="Nhập họ tên để tra cứu hoặc tạo mới..."
              />
            </label>

            {searchingBook && (
              <p className="text-xs text-slate-500">Đang đối chiếu tên trên Sổ Họ...</p>
            )}

            {/* [WP-U5L-03] Cảnh báo Tái sử dụng Thành viên Sổ Họ (Member Reuse Alert) */}
            {!readOnly && !reusedMemberId && duplicateCandidates.length > 0 && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 space-y-2.5">
                <div className="flex items-start gap-2 text-amber-950">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-bold">
                      Lưu ý: Tìm thấy {duplicateCandidates.length} người trùng tên trên Sổ Họ
                    </p>
                    <p className="text-xs text-amber-900 mt-0.5">
                      Nếu đúng là người thân dưới đây, hãy bấm dùng lại để tránh tạo trùng hồ sơ (sẽ báo cho Quản trị viên):
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  {duplicateCandidates.map((cand) => (
                    <div
                      key={cand.id}
                      className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-white p-2.5 text-sm"
                    >
                      <div className="text-slate-900">
                        <span className="font-bold">{cand.full_name || cand.name}</span>
                        {cand.birth_year ? ` • Sinh năm ${cand.birth_year}` : ''}
                        {cand.generation != null ? ` • Đời ${cand.generation}` : ''}
                        {cand.father_name || cand.father?.full_name
                          ? ` • Cha: ${cand.father_name || cand.father?.full_name}`
                          : ''}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectExistingMember(cand)}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-700 px-3 text-sm font-bold text-white active:bg-amber-800"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>Dùng lại người này trên Sổ Họ</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <label className="block text-sm font-semibold text-slate-800">
              Giới tính (Bắt buộc)
              <select
                className={field}
                disabled={busy || readOnly}
                value={value.gender || ''}
                onChange={(e) => set('gender', e.target.value)}
              >
                <option value="">Bấm để chọn</option>
                <option value="NAM">Nam</option>
                <option value="NU">Nữ</option>
                <option value="KHAC">Khác</option>
              </select>
            </label>

            {boolSelect('is_alive', 'Còn sống hay đã mất? (Bắt buộc)', 'Còn sống', 'Đã mất')}
            {boolSelect('is_clan', 'Huyết thống (Bắt buộc)', 'Nội tộc', 'Ngoại tộc')}

            {item.kind === 'child' ? (
              <label className="flex items-center justify-between gap-3 text-sm font-semibold text-slate-800">
                <span>Con thứ mấy trong gia đình?</span>
                <input
                  type="number"
                  min="1"
                  max="99"
                  className="w-16 rounded-xl border border-slate-300 bg-white p-2 text-center font-bold text-slate-900 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
                  disabled={busy || readOnly}
                  value={value.sibling_seq ?? value.child_order ?? siblingSeq ?? ''}
                  onChange={(e) => {
                    const val = e.target.value ? Number(e.target.value) : null;
                    onChange({
                      ...value,
                      sibling_seq: val,
                      child_order: val,
                    });
                  }}
                />
              </label>
            ) : null}

            {item.kind === 'child' ? (
              <label className="block text-sm font-semibold text-slate-800">
                Thân phận con (Bắt buộc)
                <select
                  className={field}
                  disabled={busy || readOnly}
                  value={value.child_type || ''}
                  onChange={(e) => set('child_type', e.target.value)}
                >
                  <option value="">Bấm để chọn</option>
                  <option value="BIOLOGICAL">Con đẻ</option>
                  <option value="ADOPTIVE">Con nuôi</option>
                  <option value="FOSTER">Con đỡ đầu</option>
                  <option value="STEPCHILD">Con riêng</option>
                  <option value="OTHER">Khác</option>
                </select>
              </label>
            ) : null}

            {value.is_alive === true && !showEsapExtra ? (
              <label className="block text-sm font-semibold text-slate-800">
                Ghi chú sinh (Tùy chọn)
                <input
                  className={field}
                  disabled={busy || readOnly}
                  value={value.birth_note || ''}
                  onChange={(e) => set('birth_note', e.target.value)}
                  placeholder="Ví dụ: Sinh khoảng năm 1950, mùa thu..."
                />
              </label>
            ) : null}

            {value.is_alive === false && !showEsapExtra ? (
              <label className="block text-sm font-semibold text-slate-800">
                Ghi chú mất (Tùy chọn)
                <input
                  className={field}
                  disabled={busy || readOnly}
                  value={value.death_note || ''}
                  onChange={(e) => set('death_note', e.target.value)}
                  placeholder="Ví dụ: Mất ngày giỗ 15/7 ÂL..."
                />
              </label>
            ) : null}

            <button
              type="button"
              className="min-h-11 w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-700"
              onClick={() => setShowEsapExtra((prev) => !prev)}
            >
              {showEsapExtra ? 'Ẩn thông tin mở rộng (Tên khác, ngày/tháng sinh mất)' : '+ Mở rộng (Tên khác, ngày/tháng sinh mất âm-dương lịch)'}
            </button>

            {showEsapExtra ? (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <label className="block text-sm font-semibold text-slate-800">
                  Tên tự / Tên hiệu / Tên thường gọi
                  <input
                    className={field}
                    disabled={busy || readOnly}
                    value={value.alias || ''}
                    onChange={(e) => set('alias', e.target.value)}
                  />
                </label>

                <FlexibleLunarDateInput
                  label="Ngày sinh"
                  day={value.birth_day ?? ''}
                  month={value.birth_month ?? ''}
                  year={value.birth_year ?? ''}
                  isLunar={Boolean(value.is_birth_lunar)}
                  note={value.birth_note ?? ''}
                  yearPlaceholder="Năm sinh"
                  unknownYearPrefix="Tuổi"
                  knownYearPrefix="Tuổi"
                  disabled={busy || readOnly}
                  onChange={(next) =>
                    onChange({
                      ...value,
                      birth_day: next.day,
                      birth_month: next.month,
                      birth_year: next.year,
                      is_birth_lunar: next.isLunar,
                      birth_note: next.note,
                    })
                  }
                />

                {value.is_alive === false ? (
                  <FlexibleLunarDateInput
                    label="Ngày mất / Ngày giỗ"
                    tone="amber"
                    day={value.death_day ?? ''}
                    month={value.death_month ?? ''}
                    year={value.death_year ?? ''}
                    isLunar={Boolean(value.is_death_lunar)}
                    note={value.death_note ?? ''}
                    yearPlaceholder="Năm mất"
                    unknownYearPrefix="Mất năm"
                    knownYearPrefix="Mất năm"
                    disabled={busy || readOnly}
                    onChange={(next) =>
                      onChange({
                        ...value,
                        death_day: next.day,
                        death_month: next.month,
                        death_year: next.year,
                        is_death_lunar: next.isLunar,
                        death_note: next.note,
                      })
                    }
                  />
                ) : null}
              </div>
            ) : null}

            <label className="block text-sm font-semibold text-slate-800">
              Ghi chú / Thông tin nhận diện thêm
              <textarea
                rows={2}
                className={field}
                disabled={busy || readOnly}
                value={value.note || ''}
                onChange={(e) => set('note', e.target.value)}
                placeholder="Ghi chú bất kỳ điều gì về thành viên này"
              />
            </label>
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            className="min-h-12 flex-1 rounded-xl border border-slate-300 font-bold text-slate-700"
            onClick={onClose}
          >
            Đóng
          </button>
          {item && !readOnly ? (
            <button
              type="button"
              disabled={busy || (dirty === false && !reusedMemberId)}
              className="min-h-12 flex-1 rounded-xl bg-indigo-600 font-bold text-white disabled:bg-slate-400"
              onClick={onSave}
            >
              {busy ? 'Đang lưu…' : 'Lưu người này'}
            </button>
          ) : null}
        </div>
      </section>
    </div>,
    document.body
  );
}
