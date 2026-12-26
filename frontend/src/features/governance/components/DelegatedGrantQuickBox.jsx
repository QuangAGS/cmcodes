/**
 * ============================================================================
 * PATH        : FrontEnd/gia-pha-frontend/src/features/governance/components/DelegatedGrantQuickBox.jsx
 * DATETIME    : 2026-12-25T19:26:38+07:00
 * VERSION     : 2.2.1-HEADER-TWO-ROW
 * DESCRIPTION : Khối ủy quyền nhập hộ gia phả chuẩn Production & Elder-First:
 *               - Loại bỏ tenant giả gắn với SYSTEM_ADMIN khỏi danh sách chọn.
 *               - Tái sử dụng AdminClanLookupDrawer chuẩn để chọn Người được ủy quyền
 *                 và Cụ tổ / người thân gốc của nhánh.
 *               - Mọi dropdown có default option "Bấm để chọn".
 *               - Nút "Xác nhận ủy quyền" chỉ bật khi đủ điều kiện hợp lệ.
 *               - Chuẩn h-12 (48px), text-[17px], AudioHelpButton & ZoneVoiceButton.
 * SSOT        : ARCH-SPEC-RBAC-REBAC-2026-V1.3 | PLAN-MFO-2026-UNIFIED-E2E-IMPL-V2.3-FINAL
 * CHANGELOGS  :
 *   - [2.2.1-HEADER-TWO-ROW] (2026-12-25): Xếp lại đầu thẻ thành 2 dòng chuẩn Elder-First: tiêu đề + mô tả full-width ở dòng 1, cụm nút ở dòng 2.
 *   - [2.2.0-PROD-FINAL] (2026-12-25): Loại tenant giả SYSTEM_ADMIN, tái sử dụng AdminClanLookupDrawer, đặt default "Bấm để chọn" cho mọi dropdown và khóa nút submit khi chưa đủ điều kiện.
 *   - [2.1.0-ELDER-FIRST-STANDARD] (2026-12-25): Chuẩn hóa h-12/text-[17px], thêm AudioHelpButton & ZoneVoiceButton.
 *   - [2.0.0-PROD-UX-VI] (2026-12-25): Việt hóa toàn bộ nhãn kỹ thuật & bổ sung chọn Dòng họ cho SYSTEM_ADMIN.
 *   - [1.2.0-WAVE5-UI-ALIGN] (2026-12-25): Bỏ wrapper max-w-4xl px-4 thừa để thẳng hàng tuyệt đối với AdminUserApprovalPage.
 *   - [1.0.0-WAVE5-UI] (2026-12-05): Khởi tạo khối cấp nhanh quyền ủy quyền.
 * ============================================================================
 */

import React, { useEffect, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext.jsx';
import apiClient from '../../../lib/apiClient.js';
import AdminClanLookupDrawer from '../../admin/components/AdminClanLookupDrawer.jsx';
import AudioHelpButton from '../../elder-doctrine/components/AudioHelpButton.jsx';
import ZoneVoiceButton from '../../elder-doctrine/components/ZoneVoiceButton.jsx';
import { grantProfileAuthority } from '../api/governanceApi';

const FIELD_CLS =
  'mt-2 h-12 min-h-[48px] w-full rounded-xl border-2 border-slate-300 bg-white px-4 text-[17px] font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none';

const SELECT_CLS =
  'mt-2 h-12 min-h-[48px] w-full appearance-none rounded-xl border-2 border-slate-300 bg-white pl-4 pr-10 text-[17px] font-medium text-slate-900 focus:border-[#1D4ED8] focus:outline-none disabled:bg-slate-100 disabled:text-slate-500';

const LABEL_CLS = 'text-[17px] font-extrabold text-slate-900 leading-snug';

function isSystemAdminTenant(t, systemTenantId) {
  if (!t || typeof t !== 'object') return false;
  const name = String(t.name || '').toUpperCase();
  const slug = String(t.slug || '').trim();
  if (slug === '2026000000') return true;
  if (name.includes('SYSTEM_ADMIN') || name.includes('SYSTEM ADMIN')) return true;
  if (systemTenantId && String(t.id) === String(systemTenantId)) return true;
  return false;
}

function formatMemberLabel(m) {
  if (!m) return '';
  const name = String(m.full_name || m.name || 'Chưa rõ tên').trim();
  const gen = m.generation != null ? `Đời ${m.generation}` : '';
  const branch = String(m.branch_name || m.branch?.name || '').trim();
  return [name, gen, branch].filter(Boolean).join(' · ');
}

export default function DelegatedGrantQuickBox({ tenantId: propTenantId = '', tenantName: propTenantName = '' }) {
  const { user } = useAuth() || {};
  const isSystemAdmin = String(user?.role || '').toUpperCase() === 'SYSTEM_ADMIN';
  const systemTenantId = isSystemAdmin ? String(user?.tenant_id || user?.tenantId || '') : '';
  const defaultTenantId = propTenantId || (!isSystemAdmin ? user?.tenant_id || user?.tenantId || '' : '');
  const defaultTenantName =
    propTenantName ||
    user?.tenant?.name ||
    user?.tenant_name ||
    user?.tenantName ||
    'Dòng họ hiện tại của bác';

  const [open, setOpen] = useState(false);
  const [tenants, setTenants] = useState([]);
  const [loadingTenants, setLoadingTenants] = useState(false);
  const [tenantLoadErr, setTenantLoadErr] = useState('');
  const [selectedTenantId, setSelectedTenantId] = useState(defaultTenantId);

  const [grantee, setGrantee] = useState(null);
  const [targetMember, setTargetMember] = useState(null);
  const [lookupTarget, setLookupTarget] = useState(''); // '' | 'GRANTEE' | 'TARGET'

  const [scope, setScope] = useState('');
  const [sourceTitle, setSourceTitle] = useState('');
  const [quota, setQuota] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState('');
  const [isError, setIsError] = useState(false);

  const activeTenantId = isSystemAdmin ? selectedTenantId : defaultTenantId;
  const activeTenantName = isSystemAdmin
    ? tenants.find((t) => String(t.id) === String(selectedTenantId))?.name || ''
    : defaultTenantName;

  useEffect(() => {
    if (!open || !isSystemAdmin || tenants.length > 0) return undefined;
    let cancelled = false;
    const loadTenants = async () => {
      setLoadingTenants(true);
      setTenantLoadErr('');
      const endpoints = ['/tenants', '/admin/tenants', '/public/tenants'];
      for (const ep of endpoints) {
        try {
          const res = await apiClient.get(ep);
          const payload = res?.data?.data ?? res?.data ?? [];
          const rawList = Array.isArray(payload)
            ? payload
            : Array.isArray(payload?.items)
              ? payload.items
              : Array.isArray(payload?.tenants)
                ? payload.tenants
                : [];
          // Loại bỏ hoàn toàn tenant giả gắn với SYSTEM_ADMIN
          const cleanList = rawList.filter((t) => !isSystemAdminTenant(t, systemTenantId));
          if (cleanList.length > 0 || rawList.length > 0) {
            if (!cancelled) setTenants(cleanList);
            setLoadingTenants(false);
            return;
          }
        } catch {
          // Thử endpoint fallback tiếp theo
        }
      }
      if (!cancelled) {
        setLoadingTenants(false);
        setTenantLoadErr('Chưa tải được danh sách dòng họ. Vui lòng thử lại sau.');
      }
    };
    loadTenants();
    return () => {
      cancelled = true;
    };
  }, [open, isSystemAdmin, tenants.length, systemTenantId]);

  const handleTenantChange = (nextTenantId) => {
    setSelectedTenantId(nextTenantId);
    setGrantee(null);
    setTargetMember(null);
    setMsg('');
    setIsError(false);
  };

  const canSubmit = Boolean(
    activeTenantId &&
      grantee?.id &&
      scope !== '' &&
      (scope !== 'SUBTREE_EXPAND' || targetMember?.id)
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
    setMsg('');
    setIsError(false);
    setSubmitting(true);
    try {
      await grantProfileAuthority({
        tenant_id: activeTenantId,
        grantee_member_id: grantee.id,
        scope,
        target_member_id: scope === 'SUBTREE_EXPAND' ? targetMember.id : null,
        source_title: sourceTitle.trim() || null,
        quota: scope === 'UNANCHORED_5L' && quota !== '' ? Number(quota) : null,
      });
      setIsError(false);
      setMsg('Đã cấp quyền nhập hộ gia phả thành công.');
      setSourceTitle('');
      setQuota('');
      setGrantee(null);
      setTargetMember(null);
      setScope('');
    } catch (err) {
      setIsError(true);
      setMsg(err?.response?.data?.message || err.message || 'Không thể cấp quyền lúc này.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full">
      <AdminClanLookupDrawer
        isOpen={Boolean(lookupTarget)}
        onClose={() => setLookupTarget('')}
        clanName={activeTenantName}
        mode="MEMBERS"
        targetTenantId={activeTenantId}
        onSelectMember={(member) => {
          if (lookupTarget === 'GRANTEE') setGrantee(member);
          if (lookupTarget === 'TARGET') setTargetMember(member);
          setMsg('');
          setIsError(false);
        }}
      />

      <div className="rounded-3xl border-2 border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        <div className="space-y-3">
          <div className="space-y-1">
            <h3 className="text-[20px] font-black text-slate-900 leading-snug">
              Ủy quyền nhập hộ gia phả
            </h3>
            <p className="text-[16px] leading-relaxed text-slate-600">
              Cho phép một thành viên đáng tin cậy nhập thêm con cháu theo nhánh hoặc lập cụm gia đình dự kiến.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <AudioHelpButton
              text="Mục này dùng để ủy quyền cho một thành viên đáng tin cậy trong họ nhập thêm thông tin con cháu theo nhánh hoặc dựng cụm gia đình độc lập. Chọn dòng họ, bấm tìm trên sổ họ để chọn người được ủy quyền, chọn phạm vi cho phép rồi bấm Xác nhận ủy quyền."
              label="Nghe hướng dẫn"
              variant="soft"
            />
            <button
              type="button"
              onClick={() => setOpen(!open)}
              className="h-12 min-h-[48px] rounded-2xl border-2 border-slate-300 bg-slate-50 px-5 text-[16px] font-extrabold text-slate-900 hover:bg-slate-100 transition cursor-pointer whitespace-nowrap"
            >
              {open ? 'Thu gọn' : '+ Thêm ủy quyền'}
            </button>
          </div>
        </div>

        {open && (
          <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 gap-5 border-t-2 border-slate-100 pt-5 md:grid-cols-2">
            <div className="md:col-span-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className={LABEL_CLS}>
                  Dòng họ áp dụng <span className="text-rose-600">*</span>
                </label>
                <ZoneVoiceButton
                  helperText="Dòng họ áp dụng. Quản trị hệ thống chọn một dòng họ để tìm kiếm thành viên. Quản trị viên dòng họ sẽ mặc định theo dòng họ của mình."
                  text="Dòng họ áp dụng. Quản trị hệ thống chọn một dòng họ để tìm kiếm thành viên. Quản trị viên dòng họ sẽ mặc định theo dòng họ của mình."
                />
              </div>

              {isSystemAdmin ? (
                <>
                  <div className="relative">
                    <select
                      value={selectedTenantId}
                      onChange={(e) => handleTenantChange(e.target.value)}
                      className={SELECT_CLS}
                      disabled={loadingTenants}
                    >
                      <option value="">
                        {loadingTenants ? 'Đang tải danh sách dòng họ...' : 'Bấm để chọn'}
                      </option>
                      {tenants.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}{t.slug ? ` (${t.slug})` : ''}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={20}
                      className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 translate-y-1 text-slate-500"
                    />
                  </div>
                  {tenantLoadErr && (
                    <p className="mt-1.5 text-[15px] font-semibold text-rose-700">
                      {tenantLoadErr}
                    </p>
                  )}
                </>
              ) : (
                <input
                  type="text"
                  readOnly
                  value={defaultTenantName}
                  className="mt-2 h-12 min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-slate-100 px-4 text-[17px] font-bold text-slate-700 cursor-not-allowed"
                />
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <label className={LABEL_CLS}>
                  Người được ủy quyền <span className="text-rose-600">*</span>
                </label>
                <ZoneVoiceButton
                  helperText="Bấm nút Tìm trên sổ họ để mở danh sách tra cứu và chọn thành viên sẽ nhận quyền nhập hộ."
                  text="Bấm nút Tìm trên sổ họ để mở danh sách tra cứu và chọn thành viên sẽ nhận quyền nhập hộ."
                />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={formatMemberLabel(grantee)}
                  placeholder={activeTenantId ? 'Chưa chọn thành viên' : 'Chọn dòng họ trước'}
                  className="h-12 min-h-[48px] flex-1 min-w-0 rounded-xl border-2 border-slate-300 bg-slate-50 px-4 text-[17px] font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400"
                />
                {grantee && (
                  <button
                    type="button"
                    onClick={() => setGrantee(null)}
                    aria-label="Bỏ chọn người được ủy quyền"
                    className="h-12 w-12 shrink-0 inline-flex items-center justify-center rounded-xl border-2 border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <X size={20} />
                  </button>
                )}
                <button
                  type="button"
                  disabled={!activeTenantId}
                  onClick={() => setLookupTarget('GRANTEE')}
                  className="h-12 shrink-0 inline-flex items-center gap-1.5 rounded-xl border-2 border-blue-300 bg-blue-50 px-4 text-[16px] font-extrabold text-blue-900 hover:bg-blue-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Search size={18} />
                  <span>Tìm</span>
                </button>
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <label className={LABEL_CLS}>
                  Phạm vi cho phép <span className="text-rose-600">*</span>
                </label>
                <ZoneVoiceButton
                  helperText="Chọn Bổ sung con cháu từ một cụ tổ có sẵn, hoặc Dựng cụm gia đình độc lập nếu chưa rõ người nối trên cây."
                  text="Chọn Bổ sung con cháu từ một cụ tổ có sẵn, hoặc Dựng cụm gia đình độc lập nếu chưa rõ người nối trên cây."
                />
              </div>
              <div className="relative">
                <select
                  value={scope}
                  onChange={(e) => {
                    setScope(e.target.value);
                    if (e.target.value !== 'SUBTREE_EXPAND') setTargetMember(null);
                  }}
                  className={SELECT_CLS}
                >
                  <option value="">Bấm để chọn</option>
                  <option value="SUBTREE_EXPAND">Bổ sung con cháu từ một cụ tổ / người thân có sẵn</option>
                  <option value="UNANCHORED_5L">Dựng cụm gia đình độc lập (chưa rõ người nối trên cây)</option>
                </select>
                <ChevronDown
                  size={20}
                  className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 translate-y-1 text-slate-500"
                />
              </div>
            </div>

            {scope === 'SUBTREE_EXPAND' && (
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className={LABEL_CLS}>
                    Cụ tổ / người thân gốc của nhánh <span className="text-rose-600">*</span>
                  </label>
                  <ZoneVoiceButton
                    helperText="Bấm nút Tìm trên sổ họ để chọn cụ tổ hoặc người đứng đầu nhánh làm gốc bổ sung con cháu."
                    text="Bấm nút Tìm trên sổ họ để chọn cụ tổ hoặc người đứng đầu nhánh làm gốc bổ sung con cháu."
                  />
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={formatMemberLabel(targetMember)}
                    placeholder={activeTenantId ? 'Chưa chọn cụ tổ / người thân gốc' : 'Chọn dòng họ trước'}
                    className="h-12 min-h-[48px] flex-1 min-w-0 rounded-xl border-2 border-slate-300 bg-slate-50 px-4 text-[17px] font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400"
                  />
                  {targetMember && (
                    <button
                      type="button"
                      onClick={() => setTargetMember(null)}
                      aria-label="Bỏ chọn cụ tổ gốc"
                      className="h-12 w-12 shrink-0 inline-flex items-center justify-center rounded-xl border-2 border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <X size={20} />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!activeTenantId}
                    onClick={() => setLookupTarget('TARGET')}
                    className="h-12 shrink-0 inline-flex items-center gap-1.5 rounded-xl border-2 border-blue-300 bg-blue-50 px-4 text-[16px] font-extrabold text-blue-900 hover:bg-blue-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Search size={18} />
                    <span>Tìm</span>
                  </button>
                </div>
              </div>
            )}

            {scope === 'UNANCHORED_5L' && (
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className={LABEL_CLS}>
                    Số lượng cụm tối đa
                  </label>
                  <ZoneVoiceButton
                    helperText="Nhập số lượng cụm gia đình tối đa được phép dựng. Để trống nếu không giới hạn."
                    text="Nhập số lượng cụm gia đình tối đa được phép dựng. Để trống nếu không giới hạn."
                  />
                </div>
                <input
                  type="number"
                  min="1"
                  value={quota}
                  onChange={(e) => setQuota(e.target.value)}
                  placeholder="Để trống nếu không giới hạn"
                  className={FIELD_CLS}
                />
              </div>
            )}

            <div className={scope === '' ? 'md:col-span-2' : ''}>
              <div className="flex flex-wrap items-center gap-2">
                <label className={LABEL_CLS}>
                  Nguồn tài liệu tham khảo (tùy chọn)
                </label>
                <ZoneVoiceButton
                  helperText="Ghi tên sổ tay gia phả hoặc tài liệu tham khảo làm căn cứ, không bắt buộc."
                  text="Ghi tên sổ tay gia phả hoặc tài liệu tham khảo làm căn cứ, không bắt buộc."
                />
              </div>
              <input
                type="text"
                value={sourceTitle}
                onChange={(e) => setSourceTitle(e.target.value)}
                placeholder="VD: Sổ tay gia phả nhánh..."
                className={FIELD_CLS}
              />
            </div>

            <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className={`text-[16px] font-bold ${isError ? 'text-rose-700' : 'text-emerald-700'}`}>
                {msg}
              </span>
              <button
                type="submit"
                disabled={!canSubmit || submitting}
                className="h-12 min-h-[48px] rounded-2xl bg-[#1D4ED8] hover:bg-[#1E3A8A] px-6 text-[17px] font-extrabold text-white shadow-sm transition cursor-pointer disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed"
              >
                {submitting ? 'Đang lưu...' : 'Xác nhận ủy quyền'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
