/**
 * PATH       : frontend/src/pages/OpMemberSearchPage.jsx
 * DATETIME   : 2026-12-04T15:45:00+07:00
 * VERSION    : 1.3.3-ISO29148-QX-IMMEDIATE-TTS
 * CHANGE LOG :
 * - 2026-12-04T15:18:00+07:00 | 1.3.0-ISO29148-QX-UAT-BUG6-ELDER-OVERLAY | Thay hộp cảnh báo tĩnh bằng MfoAlarmOverlay (host={true}, 3/4 màn hình, mờ nền, khóa focus, tự đọc TTS) theo Elder Support Doctrine (UAT-Bug6).
 * - 2026-12-04T15:10:00+07:00 | 1.2.3-ISO29148-QX-UAT-BUG6-HOST-ALARM | Truyền host={true} và alarmId cho MfoAlarmOverlay trên OpMemberSearchPage để render trực tiếp portal 3/4 màn hình, làm mờ nền và đọc TTS ngay khi chọn trùng (UAT-Bug6).
 * - 2026-12-04T14:55:00+07:00 | 1.2.0-ISO29148-SSOT-V2.1-UAT-BUG6 | Chặn chọn lại thành viên đã gắn ở Đời 0 hoặc đã có mặt trên nhánh phả hệ qua excludeIds.
 * DESCRIPTION: Trang tìm người. Nhận preset + q + gender + is_clan + is_alive + status.
 */

import { useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import TenantHeader from '../components/shell/TenantHeader.jsx';
import { useOpShell } from '../features/op/context/OpShellContext.jsx';

import AppFooterNav from '../components/shell/AppFooterNav.jsx';
import AudioHelpButton from '../features/elder-doctrine/components/AudioHelpButton.jsx';
import { resolveTenant } from '../lib/resolveTenant.js';
import { resolveFooterNav } from '../lib/resolveFooterNav.js';
import MemberSearchSheet from '../features/member/components/MemberSearchSheet.jsx';
import { MEMBER_SEARCH_PRESETS } from '../features/member/constants/memberSearchPresets.js';
import MfoAlarmOverlay, { speakTextForEU } from '../features/mfo/components/MfoAlarmOverlay.jsx';
import { MFO_USER_ERRORS } from '../features/mfo/constants/mfoUserErrors.js';

const selectCls =
  'w-full rounded-2xl border border-slate-200 px-4 py-3 text-base font-semibold text-slate-800 outline-none focus:border-indigo-400';

function parseBool(v) {
  if (v === 'true' || v === '1') return true;
  if (v === 'false' || v === '0') return false;
  return undefined;
}

export default function OpMemberSearchPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const inOpShell = useOpShell();
  const [params, setParams] = useSearchParams();
  const preset = params.get('preset') === 'assign' ? 'assign' : 'origin';
  const returnTo = params.get('returnTo') || '/op';
  // <2026-12-04T15:18:00+07:00> Mục đích: State kích hoạt MfoAlarmOverlay chuẩn Elder Support (UAT-Bug6).
  const [duplicateAlarm, setDuplicateAlarm] = useState('');
  const [duplicateAlarmSeq, setDuplicateAlarmSeq] = useState(0);
  const excludedMemberIds = (() => {
    const set = new Set(
      String(params.get('excludeIds') || '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
    );
    try {
      const stored = JSON.parse(sessionStorage.getItem('mfo.excludeMemberIds') || '[]');
      if (Array.isArray(stored)) stored.forEach((id) => id && set.add(String(id)));
    } catch { /* ignore */ }
    return set;
  })();
  const spec = MEMBER_SEARCH_PRESETS[preset];

  const gender = String(params.get('gender') || '').toUpperCase();
  const filters = {
    status: params.get('status') || 'CHINH_THUC',
    gender: gender === 'NAM' || gender === 'NU' || gender === 'KHAC' ? gender : undefined,
    is_clan: parseBool(params.get('is_clan')),
    is_alive: parseBool(params.get('is_alive')),
  };

  const tenant = resolveTenant(user);
  const footerNav = resolveFooterNav(user, {
    pageKey: 'op-member-search',
    backTo: returnTo,
    showBack: true,
  });

  function setFilter(key, value) {
    const next = new URLSearchParams(params);
    if (!value) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  }

  return (
    <div className="mx-auto flex w-full flex-col bg-slate-50">
      {!inOpShell && <TenantHeader tenant={tenant} subtitle="Tìm người trên sổ" />}
      <div className="px-4 pt-3">
        <AudioHelpButton text="Tìm đúng người trên sổ rồi chọn." label="Nghe" />
      </div>
      <main className="flex flex-1 flex-col gap-4 px-4 py-4 pb-28">
        <p className="text-base font-black text-slate-800">{spec.title}</p>

        <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-base font-black text-slate-800">Điều kiện tìm</p>
          <label className="mt-3 block">
            <span className="mb-1 block text-sm font-normal text-slate-500">Giới tính?</span>
            <select className={selectCls} value={filters.gender || ''} onChange={(e) => setFilter('gender', e.target.value)}>
              <option value="">Bấm để chọn</option>
              <option value="NAM">Nam</option>
              <option value="NU">Nữ</option>
              <option value="KHAC">Khác</option>
            </select>
          </label>
          <label className="mt-3 block">
            <span className="mb-1 block text-sm font-normal text-slate-500">Nội tộc hay ngoại tộc?</span>
            <select
              className={selectCls}
              value={filters.is_clan === undefined ? '' : String(filters.is_clan)}
              onChange={(e) => setFilter('is_clan', e.target.value)}
            >
              <option value="">Bấm để chọn</option>
              <option value="true">Nội tộc</option>
              <option value="false">Ngoại tộc</option>
            </select>
          </label>
          <label className="mt-3 block">
            <span className="mb-1 block text-sm font-normal text-slate-500">Còn sống?</span>
            <select
              className={selectCls}
              value={filters.is_alive === undefined ? '' : String(filters.is_alive)}
              onChange={(e) => setFilter('is_alive', e.target.value)}
            >
              <option value="">Bấm để chọn</option>
              <option value="true">Còn sống?</option>
              <option value="false">Đã mất</option>
            </select>
          </label>
        </section>

        <MemberSearchSheet
          key={JSON.stringify(filters) + preset}
          preset={preset}
          filters={filters}
          initialQ={params.get('q') || ''}
          previewPath={(id) =>
            `/op/mfo/members/${id}?returnTo=${encodeURIComponent(returnTo)}`
          }
          onLeaveToPreview={() => {
            try {
              sessionStorage.setItem('mfo.searchReturnTo', returnTo);
            } catch {
              /* ignore */
            }
          }}
          onPick={(pick) => {
            // <2026-12-04T15:18:00+07:00> Mục đích: Chặn chọn trùng thành viên đã gắn ở Đời 0/trên nhánh và bật hộp thoại giọng nói 3/4 màn hình cho EU.
            if (pick?.id && excludedMemberIds.has(String(pick.id))) {
              const who = pick.name ? `Thành viên "${pick.name}"` : 'Thành viên này';
              const msg = (MFO_USER_ERRORS.MFO_MEMBER_ALREADY_IN_CURRENT_LOT || 'Thành viên này đã có mặt trên nhánh phả hệ (hoặc đang là người gốc ở Đời 0). Bác vui lòng chọn người khác.').replace('Thành viên này', who);
              const nextSeq = duplicateAlarmSeq + 1;
              setDuplicateAlarmSeq(nextSeq);
              setDuplicateAlarm(msg);
              // <2026-12-04T15:45:00+07:00> Mục đích: Phát tiếng đọc ngay trong sự kiện bấm nút (user gesture) để trình duyệt không chặn autoplay TTS.
              speakTextForEU(msg);
              return;
            }
            setDuplicateAlarm('');
            try { sessionStorage.removeItem('mfo.excludeMemberIds'); } catch { /* ignore */ }
            let assignLine = null;
            let role = 'person';
            try {
              const raw = sessionStorage.getItem('mfo.assignLine');
              if (raw != null && raw !== '') assignLine = Number(raw);
              role = sessionStorage.getItem('mfo.pickRole') || 'person';
            } catch { assignLine = null; }
            if (role === 'sibling' && Number.isInteger(assignLine)) {
              let index = 0;
              try { index = Number(sessionStorage.getItem('mfo.siblingIndex') || '0'); } catch { index = 0; }
              const pack = { line: assignLine, index, id: pick.id, name: pick.name };
              try {
                sessionStorage.setItem('mfo.siblingPick', JSON.stringify(pack));
                sessionStorage.removeItem('mfo.assignLine');
                sessionStorage.removeItem('mfo.pickRole');
                sessionStorage.removeItem('mfo.siblingIndex');
              } catch { /* ignore */ }
              navigate(returnTo, { replace: true, state: { siblingPick: pack } });
              return;
            }
            if (role === 'spouse' && Number.isInteger(assignLine)) {
              try {
                sessionStorage.setItem(
                  'mfo.spousePick',
                  JSON.stringify({ line: assignLine, id: pick.id, name: pick.name })
                );
                sessionStorage.removeItem('mfo.assignLine');
                sessionStorage.removeItem('mfo.pickRole');
              } catch { /* ignore */ }
              navigate(returnTo, { replace: true, state: { spousePick: { line: assignLine, id: pick.id, name: pick.name } } });
              return;
            }
            try {
              sessionStorage.setItem('mfo.searchReturnTo', returnTo);
              if (Number.isInteger(assignLine)) {
                sessionStorage.setItem(
                  'mfo.linePick',
                  JSON.stringify({ line: assignLine, id: pick.id, name: pick.name })
                );
                sessionStorage.removeItem('mfo.assignLine');
              } else {
                sessionStorage.setItem(
                  'mfo.originPick',
                  JSON.stringify({ id: pick.id, name: pick.name })
                );
              }
            } catch { /* ignore */ }
            const state = Number.isInteger(assignLine)
              ? { linePick: { line: assignLine, id: pick.id, name: pick.name } }
              : { originPick: { id: pick.id, name: pick.name } };
            navigate(returnTo, { replace: true, state });
          }}
        />
        <button
          type="button"
          className="min-h-12 w-full rounded-2xl border border-slate-300 bg-white text-base font-bold"
          onClick={() => navigate(returnTo)}
        >
          Quay lại việc đang làm
        </button>
      </main>
      {/* <2026-12-04T15:18:00+07:00> Mục đích: Hộp thoại cảnh báo chuẩn Elder Support (chiếm 3/4 màn hình, mờ nền, khóa focus, đọc TTS) */}
      <MfoAlarmOverlay
        host={true}
        alarmId={`search-dup-${duplicateAlarmSeq}`}
        open={Boolean(duplicateAlarm)}
        message={duplicateAlarm}
        type="WARN"
        onClose={() => setDuplicateAlarm('')}
      />
      {!inOpShell && (

        <AppFooterNav {...footerNav} />

      )}
    </div>
  );
}
