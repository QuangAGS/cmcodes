/**
 * PATH       : src/pages/OpHubPage.jsx
 * DATETIME   : 2026-12-02T15:45:00+07:00
 * VERSION    : 1.9.2-UNIFIED-E2E-V2.1-UAT-BUG1
 * DESCRIPTION: Hub /op. DU_BI / chưa đủ field → /op/base-profile.
 *              Không gọi /me/profile khi member chưa CHINH_THUC.
 *              C1: thêm mục việc «Khai năm đời» — không đổi form hồ sơ.
 * CHANGE LOG:
 * - 2026-10-26T09:55:00+07:00 | 1.7.3 | Thêm: lấy ảnh từ hồ sơ đã gọi. Bỏ: gọi lại hồ sơ để moi ảnh. Giữ: đường ảnh riêng khi hồ sơ không có ảnh. Lý do: mở trang gọi hồ sơ hai lần.
 * - 2026-10-27T08:20:00+07:00 | 1.7.4 | Thêm: khoá mở trang. Bỏ: gọi đôi my-op và hồ sơ. Giữ: hồ sơ và việc. Lý do: trang mở chạy hiệu ứng hai lần.
 */

import { useEffect, useMemo, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import PersistentMessageBanner from '../components/common/PersistentMessageBanner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import apiClient from '../lib/apiClient.js';
import TenantHeader from '../components/shell/TenantHeader.jsx';
import AppFooterNav from '../components/shell/AppFooterNav.jsx';
import { resolveTenant } from '../lib/resolveTenant.js';

const hubFlight = new Map();

async function loadHubBundle() {
  const hit = hubFlight.get('bundle');
  if (hit && hit.data && Date.now() - hit.at < 8000) return hit.data;
  if (hit && hit.job) return hit.job;
  const job = (async () => {
    let op = null;
    try {
      const opRes = await apiClient.get('/onboarding/my-op');
      op = opRes.data?.data ?? opRes.data ?? null;
    } catch {
      op = null;
    }

    // Gọi song song address + bio
    const [addrRes, bioRes] = await Promise.all([
      apiClient.get('/me/profile', { params: { section: 'address' } }),
      apiClient.get('/me/profile', { params: { section: 'bio' } }),
    ]);

    const addrData = addrRes.data?.data || {};
    const bioData = bioRes.data?.data || {};

    const profile = {
      ...addrData,
      biography: bioData.biography || null,
    };

    let achievements = [];
    try {
      const ach = await apiClient.get('/me/achievements');
      achievements = ach.data?.data?.items || [];
    } catch {
      achievements = [];
    }

    const data = { op, profile, achievements };
    hubFlight.set('bundle', { at: Date.now(), data, job: null });
    return data;
  })().catch((error) => {
    hubFlight.delete('bundle');
    throw error;
  });
  hubFlight.set('bundle', { at: Date.now(), data: null, job });
  return job;
}

import { resolveFooterNav } from '../lib/resolveFooterNav.js';
import AudioHelpButton from '../features/elder-doctrine/components/AudioHelpButton.jsx';
import ZoneVoiceButton from '../features/elder-doctrine/components/ZoneVoiceButton.jsx';
import {
  PROFILE_PAGE_HELP,
  PROFILE_ZONE,
} from '../features/member/constants/memberProfileMessages.js';
import {
  EMPTY_ADDRESS,
  addressFromApi,
  formatAddressSummary,
  hasPlace,
} from '../features/member/constants/addressCatalog.js';
import {
  AchievementEditor,
  AchievementReader,
  EMPTY_ACHIEVEMENT,
} from '../features/member/components/AchievementSection.jsx';
import { achievementFromApi } from '../features/member/constants/achievementCatalog.js';
import MyMfoPlans from '../features/mfo/components/MyMfoPlans.jsx';
import { memberAvatarUrl } from '../features/mfo/lib/memberAvatarUrl.js';

// ============================================================================
// 1. CÁC HẰNG SỐ CẤU HÌNH BẢN GHI VÀ DANH SÁCH MỤC (CONSTANTS)
// ============================================================================

/** Cấu trúc giá trị mặc định cho toàn bộ form dữ liệu hồ sơ cá nhân */
const EMPTY = {
  full_name: '',
  alias: '',
  note: '',
  birth_year: '',
  birth_month: '',
  birth_day: '',
  is_birth_lunar: false,
  birth_note: '',
  phone_number: '',
  email: '',
  zalo: '',
  facebook: '',
  website: '',
  childhood_summary: '',
  education_history: '',
  career_history: '',
  later_life_summary: '',
  personality_traits: '',
  notable_quotes: '',
  origin: { ...EMPTY_ADDRESS }, // Địa chỉ quê quán
  current: { ...EMPTY_ADDRESS }, // Địa chỉ hiện tại / nơi ở cuối
  privacy_CONTACT: 'TENANT',
  privacy_ACHIEVEMENT: 'TENANT',
  privacy_BIRTH_DATE: 'TENANT',
};

/** Danh sách các tab/mục trong trang hồ sơ để người dùng chọn xem/sửa */
const SECTIONS = [
  { key: 'identity', label: 'Họ tên' },
  { key: 'birth', label: 'Ngày sinh' },
  { key: 'contact', label: 'Liên lạc' },
  { key: 'address', label: 'Địa chỉ' },
  { key: 'bio', label: 'Tiểu sử' },
  { key: 'bio_read', label: 'Đọc toàn bộ tiểu sử' },
  { key: 'ach', label: 'Thành tựu' },
  { key: 'ach_read', label: 'Đọc toàn bộ thành tựu' },
  { key: 'privacy', label: 'Ai được xem' },
];

/** Danh sách các chủ đề nằm trong phần Tiểu sử (Biography) */
const BIO_TOPICS = [
  { key: 'childhood_summary', label: 'Thiếu thời', voice: 'Thiếu thời.', max: null },
  { key: 'education_history', label: 'Học vấn', voice: 'Học vấn.', max: null },
  { key: 'career_history', label: 'Nghề nghiệp', voice: 'Nghề nghiệp.', max: null },
  { key: 'later_life_summary', label: 'Về già / giai đoạn sau', voice: 'Về già và giai đoạn sau.', max: null },
  { key: 'personality_traits', label: 'Tính cách', voice: 'Tính cách.', max: 500 },
  { key: 'notable_quotes', label: 'Danh ngôn', voice: 'Danh ngôn.', max: null },
];

/** Danh sách các nhóm quyền riêng tư được phép cài đặt */
const PRIVACY_ITEMS = [
  { key: 'CONTACT', label: 'Liên lạc' },
  { key: 'BIRTH_DATE', label: 'Ngày sinh' },
  { key: 'ACHIEVEMENT', label: 'Thành tựu' },
];

/** Class CSS tái sử dụng cho các ô input/select */
const inputCls =
  'w-full rounded-2xl border border-slate-200 px-4 py-3 text-base font-semibold text-slate-800 outline-none focus:border-indigo-400';

// ============================================================================
// 2. CÁC COMPONENT PHỤ VÀ HÀM BỔ TRỢ (HELPERS & UI COMPONENTS)
// ============================================================================

/** Component bọc ô nhập liệu có Label và Ghi chú (Hint) */
function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-normal text-slate-500">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

/** Component hiển thị 1 dòng dữ liệu dạng "nhãn: giá trị" ở chế độ chỉ đọc */
function ReadRow({ label, value }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] items-start gap-2 py-1.5">
      <dt className="text-sm italic text-slate-500">{label}</dt>
      <dd className="text-base font-semibold text-slate-800">{value || '—'}</dd>
    </div>
  );
}

/** Định dạng chuỗi hiển thị ngày sinh (Ngày/Tháng/Năm) kèm âm/dương lịch */
function formatDob(form) {
  const d = [form.birth_day, form.birth_month, form.birth_year].filter((x) => x !== '' && x != null);
  if (!d.length) return 'Chưa có';
  const s = [form.birth_day, form.birth_month, form.birth_year].filter((x) => x !== '' && x != null).join('/');
  return form.is_birth_lunar ? `${s} (âm lịch)` : s;
}

/** Lấy chữ cái đầu đại diện (avatar fallback) từ tên */
function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// ============================================================================
// 3. COMPONENT CHÍNH (MAIN COMPONENT)
// ============================================================================

export default function MemberProfilePage() {
  // --- Hooks từ thư viện/Context ---
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const sessionTenant = resolveTenant(user);
  const footerNav = resolveFooterNav(user, {
    pageKey: 'public',
    backTo: '/',
    showBack: true,
  });

  // ==========================================================================
  // KHAI BÁO CÁC STATE QUẢN LÝ DỮ LIỆU
  // ==========================================================================
  
  /** State chứa toàn bộ thông tin form đang chỉnh sửa */
  const [form, setForm] = useState(EMPTY);
  
  /** State chứa các thông tin hệ thống không chỉnh sửa trực tiếp qua form (giới tính, gợi ý đăng nhập, sống/mất, thế hệ) */
  const [meta, setMeta] = useState({ gender: '', hint: null, is_alive: true, generation: null });
  
  /** Trạng thái tải trang ban đầu */
  const [loading, setLoading] = useState(true);
  
  /** Trạng thái đang lưu form chính */
  const [saving, setSaving] = useState(false);
  
  /** Mục/Tab hiện tại người dùng đang chọn xem (mặc định là 'identity') */
  const [section, setSection] = useState('');
  
  /** Nhóm quyền riêng tư đang chọn chỉnh sửa ('CONTACT' | 'BIRTH_DATE' | 'ACHIEVEMENT') */
  const [privacyGroup, setPrivacyGroup] = useState('');
  
  /** Chủ đề tiểu sử đang chọn viết/chỉnh sửa trong tab 'bio' */
  const [bioTopic, setBioTopic] = useState('');
  
  /** Trạng thái đóng/mở (accordion) cho từng mục tiểu sử ở chế độ xem 'bio_read' */
  const [bioOpen, setBioOpen] = useState({});
  
  /** Danh sách thành tựu lấy từ server */
  const [achievements, setAchievements] = useState([]);
  
  /** Bản nháp thành tựu đang thêm/sửa */
  const [achDraft, setAchDraft] = useState({ ...EMPTY_ACHIEVEMENT });
  
  /** Trạng thái đóng/mở (accordion) cho từng thành tựu ở chế độ xem 'ach_read' */
  const [achOpen, setAchOpen] = useState({});
  
  /** Trạng thái đang lưu thành tựu */
  const [savingAch, setSavingAch] = useState(false);

  /** Thông báo bền vững thay thế toast */
  const [bannerState, setBannerState] = useState(null);

  // --- Các hàm tiện ích ngắn trong component ---
  
  /** Hàm hỗ trợ cập nhật 1 trường dữ liệu trong state form */
  const setField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));
  
  /** Kiểm tra thành viên còn sống hay đã mất */
  const alive = meta.is_alive !== false;
  
  /** Tiêu đề động tùy thuộc vào việc thành viên còn sống hay không */
  const currentTitle = alive ? 'Nơi ở hiện tại' : 'Nơi ở cuối';
  
  /** Lấy đối tượng thông tin tương ứng với tab (section) hiện tại */
  const sectionMeta = useMemo(
    () => SECTIONS.find((s) => s.key === section) || { key: '', label: 'Bấm để chọn' },
    [section]
  );

  const fileRef = useRef(null);
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  
  // ==========================================================================
  // SIDE EFFECTS (GỌI API TẢI DỮ LIỆU BAN ĐẦU)
  // ==========================================================================
  useEffect(() => {
    let cancelled = false;
    const apply = async () => {
      try {
        const bundle = await loadHubBundle();
        if (cancelled || !bundle) return;
        const op = bundle.op;
        const primaryStatus = op?.primary?.status;
        const complete = op?.completeness?.complete === true;
        const isAlreadyApprovedUser = String(user?.status || '').toUpperCase() === 'DA_DUYET';
        if (!isAlreadyApprovedUser && op?.hasOpen === true && (primaryStatus === 'DU_BI' || !complete)) {
          navigate('/op/base-profile', { replace: true });
          return;
        }
        const d = bundle.profile || {};
        const m = d.member || {};
        const b = d.biography || {};
        const social = m.social_profiles || {};
        const priv = {};
        
        // Chuyển danh sách quyền riêng tư từ API về object key-value
        (d.privacy || []).forEach((r) => {
          priv[`privacy_${r.field_group}`] = r.visibility;
        });
        
        if (cancelled) return;

        // Đổ dữ liệu từ API vào state form
        setForm({
          ...EMPTY,
          full_name: m.full_name || '',
          alias: m.alias || '',
          note: m.note || '',
          birth_year: m.birth_year ?? '',
          birth_month: m.birth_month ?? '',
          birth_day: m.birth_day ?? '',
          is_birth_lunar: !!m.is_birth_lunar,
          birth_note: m.birth_note || '',
          phone_number: m.phone_number || '',
          email: m.email || '',
          zalo: social.zalo || '',
          facebook: social.facebook || '',
          website: social.website || '',
          childhood_summary: b.childhood_summary || '',
          education_history: b.education_history || '',
          career_history: b.career_history || '',
          later_life_summary: b.later_life_summary || '',
          personality_traits: b.personality_traits || '',
          notable_quotes: b.notable_quotes || '',
          origin: addressFromApi(d.origin_address),
          current: addressFromApi(d.current_address),
          privacy_CONTACT: priv.privacy_CONTACT || 'TENANT',
          privacy_ACHIEVEMENT: priv.privacy_ACHIEVEMENT || 'TENANT',
          privacy_BIRTH_DATE: priv.privacy_BIRTH_DATE || 'TENANT',
        });

        // Đổ dữ liệu hệ thống vào state meta
        setMeta({
          gender: m.gender || '',
          hint: d.login_contact_hint,
          is_alive: m.is_alive !== false,
          generation: m.generation ?? null,
          memberId: m.id || null,
        });

        try {
          // <2026-10-26T09:55:00+07:00> Mục đích: Dùng ảnh trong hồ sơ vừa tải. Lý do: gọi lại hồ sơ chỉ để lấy ảnh.
          const fromProfile =
            (d.avatar && (d.avatar.url || d.avatar.read_url)) ||
            m.avatar_url || m.photo_url ||
            (m.avatar && (m.avatar.url || m.avatar.read_url)) ||
            '';
          const src = fromProfile || (m.id ? await memberAvatarUrl(m.id) : '');
          if (!cancelled && src) setAvatarUrl(src);
        } catch {
          /* chữ cái */
        }

        // Tải danh sách thành tựu
        if (!cancelled) setAchievements(bundle.achievements || []);
      } catch (e) {
        setBannerState({
          type: 'error',
          mode: 'inline',
          title: 'Không tải được hồ sơ',
          message: e.response?.data?.message || 'Không tải được hồ sơ.',
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    // <2026-10-27T08:20:00+07:00> Mục đích: Gọi một lần, đổ vào lần mở còn sống. Lý do: hiệu ứng chạy hai lần.
    void apply();
    return () => {
      cancelled = true;
    };
  }, [navigate, user?.role]);

  // ==========================================================================
  // XỬ LÝ SỰ KIỆN (EVENT HANDLERS)
  // ==========================================================================

  /**
   * Xử lý lưu thông tin hồ sơ lên server
   */
  async function onSubmit(ev) {
    ev.preventDefault();
    setSaving(true);
    try {
      await apiClient.patch('/me/profile', {
        full_name: form.full_name,
        alias: form.alias || null,
        note: form.note || null,
        birth_year: form.birth_year === '' ? null : form.birth_year,
        birth_month: form.birth_month === '' ? null : form.birth_month,
        birth_day: form.birth_day === '' ? null : form.birth_day,
        is_birth_lunar: !!form.is_birth_lunar,
        birth_note: form.birth_note || null,
        phone_number: form.phone_number || null,
        email: form.email || null,
        social_profiles: {
          zalo: form.zalo || null,
          facebook: form.facebook || null,
          website: form.website || null,
        },
        biography: {
          childhood_summary: form.childhood_summary || null,
          education_history: form.education_history || null,
          career_history: form.career_history || null,
          later_life_summary: form.later_life_summary || null,
          personality_traits: form.personality_traits || null,
          notable_quotes: form.notable_quotes || null,
        },
        privacy: [
          { field_group: 'CONTACT', visibility: form.privacy_CONTACT },
          { field_group: 'ACHIEVEMENT', visibility: form.privacy_ACHIEVEMENT },
          { field_group: 'BIRTH_DATE', visibility: form.privacy_BIRTH_DATE },
        ],
      });
      setBannerState({
        type: 'success',
        mode: 'inline',
        title: 'Đã lưu hồ sơ dòng họ',
        message: 'Thông tin hồ sơ của bác đã được cập nhật thành công.',
      });
      // Nếu đang sửa tiểu sử thì chuyển sang giao diện đọc toàn bộ tiểu sử
      if (section === 'bio') setSection('bio_read');
    } catch (e) {
      setBannerState({
        type: 'error',
        mode: 'inline',
        title: 'Không lưu được hồ sơ',
        message: e.response?.data?.message || 'Không lưu được hồ sơ.',
      });
    } finally {
      setSaving(false);
    }
  }

  /** Chuyển hướng sang trang quản lý/chỉnh sửa địa chỉ */
  function goAddress(usage, mode) {
    navigate(`/me/profile/address?usage=${usage}&mode=${mode}`);
  }

  // ==========================================================================
  // GIAO DIỆN (RENDER)
  // ==========================================================================
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-slate-50">
      {/* Header dòng họ */}
      <TenantHeader tenant={sessionTenant} subtitle="Hồ sơ dòng họ" />

      {/* Hiển thị đợt tải trang hoặc nội dung chính */}
      {loading ? (
        <div className="flex flex-1 items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        </div>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4 px-4 py-4 pb-10">
          {bannerState && (
            <PersistentMessageBanner
              type={bannerState.type}
              mode={bannerState.mode}
              title={bannerState.title}
              message={bannerState.message}
              onClose={() => setBannerState(null)}
            />
          )}

          {/* BANNER TÓM TẮT THÔNG TIN THÀNH VIÊN */}
          <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex gap-4">
              <button
                type="button"
                className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-100 text-lg font-black text-indigo-700"
                onClick={() => navigate('/me/profile')}
                aria-label="Ảnh đại diện"
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  initials(form.full_name)
                )}
              </button>
              <div className="min-w-0 flex-1">
                <h1 className="text-xl font-black text-slate-800">{form.full_name || 'Chưa có tên'}</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Giới tính:{' '}
                  <span className="font-semibold">
                    {String(meta.gender).toUpperCase() === 'NAM'
                      ? 'Nam'
                      : String(meta.gender).toUpperCase() === 'NU'
                        ? 'Nữ'
                        : meta.gender || '—'}
                  </span>
                </p>
                <p className="text-sm text-slate-600">
                  Ngày sinh: <span className="font-semibold">{formatDob(form)}</span>
                </p>
                <p className="text-sm text-slate-600">
                  Đời thứ: <span className="font-semibold">{meta.generation != null ? meta.generation : 'Chưa có'}</span>
                </p>
              </div>
            </div>
            <div className="mt-3">
              <AudioHelpButton text={PROFILE_PAGE_HELP} label="Nghe hướng dẫn trang" />
            </div>
            {meta.hint ? (
              <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{meta.hint}</p>
            ) : null}
          </section>

          {/* TỜ KHAI 5 ĐỜI — cùng kiểu Mục hồ sơ */}
          <MyMfoPlans declarantName={form.full_name} />

          {/* [WP-U5L-03 - Screen Design V2.3] Điểm xuất phát Single 5L Pipeline & Adaptive Two-Gate */}
          <section className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-emerald-950">
                  Lập &amp; Đóng góp nhánh phả đồ 5 đời
                </h2>
                <p className="mt-1 text-sm text-emerald-900 leading-relaxed">
                  Soạn khung phả đồ tối đa 5 đời trực hệ từ người gốc trên sổ Họ
                  (hoặc lô chưa gắn điểm neo khi được ủy quyền) và gửi thẩm định 2 cửa.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/op/mfo/plans/new')}
                className="min-h-[48px] w-full rounded-2xl bg-emerald-700 px-4 py-3 text-base font-black text-white shadow-sm hover:bg-emerald-800 active:scale-[0.99] transition"
              >
                Mở xưởng lập khung phả đồ 5 đời →
              </button>

              {['SYSTEM_ADMIN', 'CLAN_ADMIN', 'TRUONG_HO', 'TRUONG_TOC', 'TRUONG_NGANH', 'TRUONG_CHI', 'ELDER', 'BRANCH_HEAD'].includes(
                String(user?.roleInTenant || user?.role || '').toUpperCase()
              ) && (
                <button
                  type="button"
                  onClick={() => navigate('/admin')}
                  className="min-h-[44px] w-full rounded-2xl border border-indigo-200 bg-white px-4 py-2.5 text-sm font-bold text-indigo-800 hover:bg-indigo-50 transition"
                >
                  Vào khu vực Quản trị &amp; Thẩm định 2 Cửa (/admin)
                </button>
              )}
            </div>
          </section>

          {/* MENU CHỌN MỤC HỒ SƠ (DROPDOWN) */}
          <label className="block">
            <span className="mb-1 block text-base font-black text-slate-800">Hồ sơ của tôi</span>
            <select className={inputCls} value={section} onChange={(e) => setSection(e.target.value)}>
              <option value="">Bấm để chọn</option>
              {SECTIONS.map((s) => (
                <option key={s.key} value={s.key}>{s.label}</option>
              ))}
            </select>
          </label>

          {/* KHU VỰC NỘI DUNG CHI TIẾT THEO MỤC ĐƯỢC CHỌN */}
          {section ? (
          <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <h2 className="flex-1 text-base font-black text-slate-800">{sectionMeta.label}</h2>
              <ZoneVoiceButton visible text={PROFILE_ZONE[section] || sectionMeta.label} label="Nghe" />
            </div>

            {/* MỤC 1: HỌ TÊN */}
            {section === 'identity' ? (
              <div className="space-y-3">
                <Field label="Họ và tên trên gia phả">
                  <input className={inputCls} value={form.full_name} onChange={(e) => setField('full_name', e.target.value)} required />
                </Field>
                <Field label="Tên gọi khác" hint="Tên ở nhà, biệt danh.">
                  <input className={inputCls} value={form.alias} onChange={(e) => setField('alias', e.target.value)} />
                </Field>
                <Field label="Ghi chú ngắn">
                  <textarea className={inputCls} rows={2} value={form.note} onChange={(e) => setField('note', e.target.value)} />
                </Field>
              </div>
            ) : null}

            {/* MỤC 2: NGÀY SINH */}
            {section === 'birth' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <Field label="Ngày">
                    <input className={inputCls} inputMode="numeric" value={form.birth_day} onChange={(e) => setField('birth_day', e.target.value)} />
                  </Field>
                  <Field label="Tháng">
                    <input className={inputCls} inputMode="numeric" value={form.birth_month} onChange={(e) => setField('birth_month', e.target.value)} />
                  </Field>
                  <Field label="Năm">
                    <input className={inputCls} inputMode="numeric" value={form.birth_year} onChange={(e) => setField('birth_year', e.target.value)} />
                  </Field>
                </div>
                <label className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-3 text-base font-semibold text-slate-700">
                  <input type="checkbox" className="h-5 w-5" checked={form.is_birth_lunar} onChange={(e) => setField('is_birth_lunar', e.target.checked)} />
                  Ngày âm lịch
                </label>
              </div>
            ) : null}

            {/* MỤC 3: LIÊN LẠC */}
            {section === 'contact' ? (
              <div className="space-y-3">
                <Field label="Số điện thoại gia phả" hint="Không phải số đăng nhập.">
                  <input className={inputCls} value={form.phone_number} onChange={(e) => setField('phone_number', e.target.value)} />
                </Field>
                <Field label="Email hồ sơ">
                  <input className={inputCls} type="email" value={form.email} onChange={(e) => setField('email', e.target.value)} />
                </Field>
                <Field label="Zalo">
                  <input className={inputCls} value={form.zalo} onChange={(e) => setField('zalo', e.target.value)} />
                </Field>
                <Field label="Facebook">
                  <input className={inputCls} value={form.facebook} onChange={(e) => setField('facebook', e.target.value)} />
                </Field>
                <Field label="Website">
                  <input className={inputCls} value={form.website} onChange={(e) => setField('website', e.target.value)} />
                </Field>
              </div>
            ) : null}

            {/* MỤC 4: ĐỊA CHỈ */}
            {section === 'address' ? (
              <div className="space-y-4">
                {/* Khối Quê quán */}
                <div>
                  <p className="mb-1 text-sm font-black text-slate-800">Quê quán</p>
                  <dl>
                    <ReadRow label="Địa chỉ" value={hasPlace(form.origin) ? formatAddressSummary(form.origin) : 'Chưa có'} />
                    <ReadRow label="Ghi chú" value={form.origin.notes || '—'} />
                  </dl>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!hasPlace(form.origin)}
                      onClick={() => goAddress('origin', 'edit')}
                      className="rounded-2xl border border-indigo-200 bg-white py-3 text-sm font-black text-indigo-700 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400"
                    >
                      Sửa
                    </button>
                    {!hasPlace(form.origin) ? (
                      <button type="button" onClick={() => goAddress('origin', 'create')} className="rounded-2xl bg-indigo-600 py-3 text-sm font-black text-white">Thêm</button>
                    ) : (
                      <span />
                    )}
                  </div>
                </div>

                {/* Khối Nơi ở hiện tại / Nơi ở cuối */}
                <div className="border-t border-slate-100 pt-3">
                  <p className="mb-1 text-sm font-black text-slate-800">{currentTitle}</p>
                  <dl>
                    <ReadRow
                      label="Địa chỉ"
                      value={hasPlace(form.current) ? formatAddressSummary(form.current) : (alive ? 'Chưa có' : 'Chưa rõ')}
                    />
                    <ReadRow label="Ghi chú" value={form.current.notes || '—'} />
                  </dl>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!hasPlace(form.current)}
                      onClick={() => goAddress('current', 'edit')}
                      className="rounded-2xl border border-indigo-200 bg-white py-3 text-sm font-black text-indigo-700 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400"
                    >
                      Sửa
                    </button>
                    {alive ? (
                      <button type="button" onClick={() => goAddress('current', 'create')} className="rounded-2xl bg-indigo-600 py-3 text-sm font-black text-white">
                        {hasPlace(form.current) ? 'Thay đổi / Tạo mới' : 'Thêm'}
                      </button>
                    ) : (
                      <button type="button" onClick={() => goAddress('current', 'create')} className="rounded-2xl bg-indigo-600 py-3 text-sm font-black text-white">
                        {hasPlace(form.current) ? 'Thay đổi' : 'Thêm nơi ở cuối'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : null}

            {/* MỤC 5: CHỈNH SỬA TIỂU SỬ */}
            {section === 'bio' ? (
              <div className="space-y-3">
                <Field label="Chủ đề tiểu sử">
                  <select className={inputCls} value={bioTopic} onChange={(e) => setBioTopic(e.target.value)}>
                    <option value="">Bấm để chọn</option>
                    {BIO_TOPICS.map((it) => (
                      <option key={it.key} value={it.key}>{it.label}</option>
                    ))}
                  </select>
                </Field>
                {BIO_TOPICS.filter((it) => it.key === bioTopic).map((it) => {
                  const text = form[it.key] || '';
                  const voice = text.trim() ? `${it.voice} ${text}` : `${it.voice} Chưa có nội dung.`;
                  return (
                    <div key={it.key} className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-black text-slate-800">{text.trim() ? 'Sửa nội dung' : 'Nhập nội dung'}</p>
                        <ZoneVoiceButton visible text={voice} label="Nghe chủ đề" />
                      </div>
                      <textarea
                        className={inputCls}
                        rows={8}
                        maxLength={it.max || undefined}
                        value={text}
                        onChange={(e) => setField(it.key, e.target.value)}
                      />
                      {it.max ? <p className="text-xs text-slate-500">{text.length}/{it.max}</p> : null}
                      <p className="text-xs text-slate-400">Tài liệu đính kèm: lát media.</p>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {/* MỤC 6: ĐỌC TOÀN BỘ TIỂU SỬ */}
            {section === 'bio_read' ? (
              <div className="space-y-2">
                {BIO_TOPICS.map((it) => {
                  const text = (form[it.key] || '').trim();
                  const open = !!bioOpen[it.key];
                  const voice = text ? `${it.voice} ${text}` : `${it.voice} Chưa có nội dung.`;
                  return (
                    <div key={it.key} className="rounded-2xl border border-slate-200 bg-slate-50/80">
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 px-3 py-3 text-left"
                        onClick={() => setBioOpen((prev) => ({ ...prev, [it.key]: !prev[it.key] }))}
                      >
                        <span className="flex-1 text-sm font-black text-slate-800">{it.label}</span>
                        <span className="max-w-[40%] truncate text-xs text-slate-500">{text ? text : 'Chưa có'}</span>
                        {open ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                      </button>
                      {open ? (
                        <div className="space-y-2 border-t border-slate-200 px-3 py-3">
                          <div className="flex justify-end">
                            <ZoneVoiceButton visible text={voice} label="Nghe chủ đề" />
                          </div>
                          <p className="whitespace-pre-wrap text-sm font-medium text-slate-800">{text || 'Chưa có nội dung.'}</p>
                          <button
                            type="button"
                            className="w-full rounded-2xl border border-indigo-200 bg-white py-2 text-sm font-bold text-indigo-700"
                            onClick={() => {
                              setBioTopic(it.key);
                              setSection('bio');
                            }}
                          >
                            {text ? 'Sửa chủ đề này' : 'Nhập chủ đề này'}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}

            {/* MỤC 7: TRÌNH CHỈNH SỬA / THÊM THÀNH TỰU */}
            {section === 'ach' ? (
              <AchievementEditor
                draft={achDraft}
                setDraft={setAchDraft}
                saving={savingAch}
                onCancel={() => setAchDraft({ ...EMPTY_ACHIEVEMENT })}
                onSave={async (payload) => {
                  if (!payload.title || !payload.achieved_year) {
                    setBannerState({
                      type: 'warning',
                      mode: 'inline',
                      title: 'Thiếu thông tin bắt buộc',
                      message: 'Bác vui lòng nhập tiêu đề và năm đạt thành tích.',
                    });
                    return;
                  }
                  setSavingAch(true);
                  try {
                    if (achDraft.id) {
                      await apiClient.patch(`/me/achievements/${achDraft.id}`, payload);
                      setBannerState({
                        type: 'success',
                        mode: 'inline',
                        title: 'Đã lưu thành tích',
                        message: 'Nội dung thành tích đã được cập nhật.',
                      });
                    } else {
                      await apiClient.post('/me/achievements', payload);
                      setBannerState({
                        type: 'success',
                        mode: 'inline',
                        title: 'Đã thêm thành tích',
                        message: 'Thành tích mới đã được lưu vào hồ sơ.',
                      });
                    }
                    const ach = await apiClient.get('/me/achievements');
                    setAchievements(ach.data?.data?.items || []);
                    setAchDraft({ ...EMPTY_ACHIEVEMENT });
                    setSection('ach_read');
                  } catch (e) {
                    setBannerState({
                      type: 'error',
                      mode: 'inline',
                      title: 'Không lưu được thành tích',
                      message: e.response?.data?.message || 'Không lưu được thành tích.',
                    });
                  } finally {
                    setSavingAch(false);
                  }
                }}
              />
            ) : null}

            {/* MỤC 8: ĐỌC DANH SÁCH THÀNH TỰU */}
            {section === 'ach_read' ? (
              <AchievementReader
                items={achievements}
                openMap={achOpen}
                setOpenMap={setAchOpen}
                onCreate={() => {
                  setAchDraft({ ...EMPTY_ACHIEVEMENT });
                  setSection('ach');
                }}
                onEdit={(row) => {
                  setAchDraft(achievementFromApi(row));
                  setSection('ach');
                }}
                onDelete={async (row) => {
                  if (!window.confirm('Xóa thành tích này?')) return;
                  try {
                    await apiClient.delete(`/me/achievements/${row.id}`);
                    setAchievements((prev) => prev.filter((x) => x.id !== row.id));
                    setBannerState({
                      type: 'success',
                      mode: 'inline',
                      title: 'Đã xóa thành tích',
                      message: 'Thành tích đã được gỡ khỏi hồ sơ.',
                    });
                  } catch (e) {
                    setBannerState({
                      type: 'error',
                      mode: 'inline',
                      title: 'Không xóa được thành tích',
                      message: e.response?.data?.message || 'Không xóa được.',
                    });
                  }
                }}
              />
            ) : null}

            {/* MỤC 9: BẢO MẬT VÀ QUYỀN RIÊNG TƯ */}
            {section === 'privacy' ? (
              <div className="space-y-3">
                <Field label="Mục thông tin">
                  <select className={inputCls} value={privacyGroup} onChange={(e) => setPrivacyGroup(e.target.value)}>
                    <option value="">Bấm để chọn</option>
                    {PRIVACY_ITEMS.map((it) => (
                      <option key={it.key} value={it.key}>{it.label}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Ai được xem?" hint="Mặc định: nội bộ dòng họ.">
                  <div className="grid grid-cols-2 gap-2">
                    <label className={`rounded-2xl border px-3 py-3 text-sm font-bold ${form[`privacy_${privacyGroup}`] === 'TENANT' ? 'border-indigo-400 bg-indigo-50 text-indigo-800' : 'border-slate-200 text-slate-600'}`}>
                      <input
                        type="radio"
                        className="mr-2"
                        checked={form[`privacy_${privacyGroup}`] === 'TENANT'}
                        onChange={() => setField(`privacy_${privacyGroup}`, 'TENANT')}
                      />
                      Nội bộ dòng họ
                    </label>
                    <label className={`rounded-2xl border px-3 py-3 text-sm font-bold ${form[`privacy_${privacyGroup}`] === 'SELF' ? 'border-indigo-400 bg-indigo-50 text-indigo-800' : 'border-slate-200 text-slate-600'}`}>
                      <input
                        type="radio"
                        className="mr-2"
                        checked={form[`privacy_${privacyGroup}`] === 'SELF'}
                        onChange={() => setField(`privacy_${privacyGroup}`, 'SELF')}
                      />
                      Chỉ mình tôi
                    </label>
                  </div>
                </Field>
              </div>
            ) : null}
          </section>
          ) : null}

          {/* NÚT LƯU CỦA FORM (Chỉ hiển thị với các mục chỉnh sửa dạng form chính) */}
          {section && section !== 'address' && section !== 'bio_read' && section !== 'ach' && section !== 'ach_read' ? (
            <button
              type="submit"
              disabled={saving}
              className="rounded-2xl bg-indigo-600 py-4 text-base font-black text-white shadow-lg shadow-indigo-200 disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : 'Lưu mục này'}
            </button>
          ) : null}
        </form>
      )}

      {/* FOOTER ĐIỀU HƯỚNG BÊN DƯỚI */}
      <div className="px-4 pb-6">
        <AppFooterNav
          {...footerNav}
          onLogout={() => {
            logout();
            navigate('/auth', { replace: true });
          }}
        />
      </div>
    </div>
  );
}