/**
 * ============================================================================
 * PATH        : FrontEnd/gia-pha-frontend/src/features/governance/components/GovernanceAdminPanel.jsx
 * DATETIME    : 2026-12-05T23:30:00+07:00
 * VERSION     : 1.0.0-WAVE5-UI
 * DESCRIPTION : Giao diện Quản trị Chức danh & Nhiệm kỳ (member_offices) và
 *               Ủy quyền Đa miền / Người khai báo MX (profile_edit_grants).
 *               Hỗ trợ Dual-Write sang members.role và tự động sinh nguồn
 *               DELEGATED_INFORMANT (Tier 3) cho MX.
 * SSOT        : ARCH-SPEC-RBAC-REBAC-2026-V1.3 | PLAN-MFO-2026-UNIFIED-E2E-IMPL-V2.3-FINAL
 * CHANGELOGS  :
 *   - [v1.0.0-WAVE5-UI] (2026-12-05): Khởi tạo bảng quản trị chức danh & ủy quyền.
 * ============================================================================
 */

import React, { useEffect, useState } from 'react';
import {
  listMemberOffices,
  appointMemberOffice,
  revokeMemberOffice,
  listProfileGrants,
  grantProfileAuthority,
  revokeProfileGrant,
  searchClanMembers,
  listClanBranches,
} from '../api/governanceApi';

const OFFICE_OPTIONS = [
  { value: 'TRUONG_HO', label: 'Trưởng họ (Cửa 2 toàn họ)' },
  { value: 'TRUONG_TOC', label: 'Trưởng tộc (Cửa 2 toàn họ)' },
  { value: 'PHO_TOC', label: 'Phó tộc' },
  { value: 'TRUONG_CHI', label: 'Trưởng chi (Cửa 1 & Bypass Gate 1 trong chi)' },
  { value: 'PHO_CHI', label: 'Phó chi' },
  { value: 'BIEN_SOAN', label: 'Ban biên soạn phả hệ (Cửa 1)' },
  { value: 'THU_QUY', label: 'Thủ quỹ dòng họ' },
  { value: 'KE_TOAN', label: 'Kế toán dòng họ' },
  { value: 'TRUONG_BAN_LE', label: 'Trưởng ban lễ nghi' },
];

const GRANT_SCOPE_OPTIONS = [
  { value: 'SUBTREE_EXPAND', label: 'MX • Mở rộng nhánh từ điểm neo (SUBTREE_EXPAND)' },
  { value: 'UNANCHORED_5L', label: 'MX • Dựng cụm dự bị chưa rõ nối (UNANCHORED_5L)' },
  { value: 'PROFILE', label: 'Sửa hồ sơ cá nhân ủy quyền (PROFILE)' },
  { value: 'BRANCH_PROFILE', label: 'Quản lý hồ sơ trong chi (BRANCH_PROFILE)' },
  { value: 'FINANCE', label: 'Ủy quyền tài chính (FINANCE)' },
  { value: 'EVENT', label: 'Ủy quyền sự kiện (EVENT)' },
];

export default function GovernanceAdminPanel() {
  const [activeTab, setActiveTab] = useState('offices');
  const [offices, setOffices] = useState([]);
  const [grants, setGrants] = useState([]);
  const [branches, setBranches] = useState([]);
  const [memberQuery, setMemberQuery] = useState('');
  const [memberResults, setMemberResults] = useState([]);
  const [targetQuery, setTargetQuery] = useState('');
  const [targetResults, setTargetResults] = useState([]);
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(false);

  // Form state Bổ nhiệm chức danh
  const [officeForm, setOfficeForm] = useState({
    member_id: '',
    office: 'TRUONG_CHI',
    branch_id: '',
    valid_to: '',
    note: '',
  });

  // Form state Cấp ủy quyền / MX
  const [grantForm, setGrantForm] = useState({
    grantee_member_id: '',
    scope: 'SUBTREE_EXPAND',
    target_member_id: '',
    target_branch_id: '',
    source_title: '',
    quota: '',
    expires_at: '',
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [offList, grList, brList] = await Promise.all([
        listMemberOffices(),
        listProfileGrants(),
        listClanBranches().catch(() => []),
      ]);
      setOffices(Array.isArray(offList) ? offList : []);
      setGrants(Array.isArray(grList) ? grList : []);
      setBranches(Array.isArray(brList) ? brList : []);
    } catch (err) {
      setFeedback(err?.response?.data?.message || err.message || 'Không tải được dữ liệu quản trị.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSearchMember = async (q, isTarget = false) => {
    if (isTarget) setTargetQuery(q);
    else setMemberQuery(q);

    if (!q.trim()) {
      if (isTarget) setTargetResults([]);
      else setMemberResults([]);
      return;
    }
    try {
      const list = await searchClanMembers(q);
      if (isTarget) setTargetResults(list);
      else setMemberResults(list);
    } catch {
      if (isTarget) setTargetResults([]);
      else setMemberResults([]);
    }
  };

  const handleAppointOffice = async (e) => {
    e.preventDefault();
    if (!officeForm.member_id) {
      setFeedback('Vui lòng chọn thành viên cần bổ nhiệm.');
      return;
    }
    try {
      await appointMemberOffice({
        member_id: officeForm.member_id,
        office: officeForm.office,
        branch_id: officeForm.branch_id || null,
        valid_to: officeForm.valid_to || null,
        note: officeForm.note || null,
      });
      setFeedback('Đã bổ nhiệm chức danh & đồng bộ quyền thành công.');
      setOfficeForm((prev) => ({ ...prev, member_id: '', note: '' }));
      setMemberQuery('');
      await loadAll();
    } catch (err) {
      setFeedback(err?.response?.data?.message || err.message || 'Lỗi bổ nhiệm chức danh.');
    }
  };

  const handleRevokeOffice = async (id) => {
    try {
      await revokeMemberOffice(id, 'Kết thúc nhiệm kỳ / Thu hồi chức danh bởi Trưởng họ');
      setFeedback('Đã thu hồi chức danh.');
      await loadAll();
    } catch (err) {
      setFeedback(err?.response?.data?.message || err.message);
    }
  };

  const handleCreateGrant = async (e) => {
    e.preventDefault();
    if (!grantForm.grantee_member_id) {
      setFeedback('Vui lòng chọn thành viên được ủy quyền.');
      return;
    }
    try {
      await grantProfileAuthority({
        grantee_member_id: grantForm.grantee_member_id,
        scope: grantForm.scope,
        target_member_id: grantForm.target_member_id || null,
        target_branch_id: grantForm.target_branch_id || null,
        source_title: grantForm.source_title || null,
        quota: grantForm.quota === '' ? null : Number(grantForm.quota),
        expires_at: grantForm.expires_at || null,
      });
      setFeedback('Đã cấp ủy quyền thành công (và khởi tạo nguồn DELEGATED_INFORMANT nếu là MX).');
      setGrantForm((prev) => ({
        ...prev,
        grantee_member_id: '',
        target_member_id: '',
        source_title: '',
        quota: '',
      }));
      setMemberQuery('');
      setTargetQuery('');
      await loadAll();
    } catch (err) {
      setFeedback(err?.response?.data?.message || err.message || 'Lỗi cấp ủy quyền.');
    }
  };

  const handleRevokeGrant = async (id) => {
    try {
      await revokeProfileGrant(id, 'Thu hồi ủy quyền bởi Quản trị viên');
      setFeedback('Đã thu hồi ủy quyền.');
      await loadAll();
    } catch (err) {
      setFeedback(err?.response?.data?.message || err.message);
    }
  };

  return (
    <section className="mt-8 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-stone-900">
            Quản Trị Chức Danh & Ủy Quyền Đa Miền (RBAC / ReBAC)
          </h2>
          <p className="text-xs text-stone-600">
            Bổ nhiệm Ban điều hành theo nhiệm kỳ (member_offices) và cấp quyền Người khai báo hộ MX (profile_edit_grants).
          </p>
        </div>

        <div className="flex rounded-lg border border-stone-300 bg-stone-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('offices')}
            className={`rounded-md px-3 py-1.5 transition ${
              activeTab === 'offices' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            1. Chức danh & Nhiệm kỳ ({offices.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('grants')}
            className={`rounded-md px-3 py-1.5 transition ${
              activeTab === 'grants' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            2. Ủy quyền & Người khai MX ({grants.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          {feedback}
        </div>
      )}

      {activeTab === 'offices' ? (
        <div className="mt-4 space-y-5">
          <form onSubmit={handleAppointOffice} className="grid grid-cols-1 gap-3 rounded-xl bg-stone-50 p-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700">Tìm thành viên bổ nhiệm *</label>
              <input
                type="text"
                value={memberQuery}
                onChange={(e) => handleSearchMember(e.target.value, false)}
                placeholder="Gõ họ tên thành viên trong họ..."
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              />
              {memberResults.length > 0 && (
                <select
                  value={officeForm.member_id}
                  onChange={(e) => setOfficeForm({ ...officeForm, member_id: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                >
                  <option value="">-- Chọn từ kết quả tìm kiếm --</option>
                  {memberResults.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} (Đời {m.generation || '?'})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700">Chức danh bổ nhiệm *</label>
              <select
                value={officeForm.office}
                onChange={(e) => setOfficeForm({ ...officeForm, office: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                {OFFICE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700">Phạm vi Chi / Nhánh (nếu là Trưởng/Phó chi)</label>
              <select
                value={officeForm.branch_id}
                onChange={(e) => setOfficeForm({ ...officeForm, branch_id: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Toàn dòng họ --</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700">Ngày mãn nhiệm (để trống = vô thời hạn)</label>
              <input
                type="date"
                value={officeForm.valid_to}
                onChange={(e) => setOfficeForm({ ...officeForm, valid_to: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div className="md:col-span-2 flex items-center justify-between gap-2 pt-1">
              <input
                type="text"
                value={officeForm.note}
                onChange={(e) => setOfficeForm({ ...officeForm, note: e.target.value })}
                placeholder="Ghi chú quyết định bổ nhiệm (VD: Họp hội đồng gia tộc khóa 2026-2031)..."
                className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-amber-800 px-4 py-2 text-xs font-bold text-white hover:bg-amber-900"
              >
                + Bổ nhiệm chức danh
              </button>
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200 text-xs">
              <thead className="bg-stone-100 text-left font-semibold text-stone-700">
                <tr>
                  <th className="px-3 py-2">Thành viên</th>
                  <th className="px-3 py-2">Chức danh</th>
                  <th className="px-3 py-2">Chi / Nhánh</th>
                  <th className="px-3 py-2">Trạng thái</th>
                  <th className="px-3 py-2 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {loading ? (
                  <tr><td colSpan={5} className="px-3 py-4 text-center text-stone-500">Đang tải...</td></tr>
                ) : offices.length === 0 ? (
                  <tr><td colSpan={5} className="px-3 py-4 text-center text-stone-500">Chưa có bản ghi chức danh nào.</td></tr>
                ) : (
                  offices.map((o) => (
                    <tr key={o.id}>
                      <td className="px-3 py-2 font-medium text-stone-900">{o.member?.full_name || o.member_id}</td>
                      <td className="px-3 py-2 font-mono font-semibold text-amber-900">{o.office}</td>
                      <td className="px-3 py-2 text-stone-600">{o.branch?.name || 'Toàn dòng họ'}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          o.status === 'HIEU_LUC' ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-700'
                        }`}>
                          {o.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        {o.status === 'HIEU_LUC' && (
                          <button
                            type="button"
                            onClick={() => handleRevokeOffice(o.id)}
                            className="rounded border border-rose-300 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            Thu hồi
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          <form onSubmit={handleCreateGrant} className="grid grid-cols-1 gap-3 rounded-xl bg-stone-50 p-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700">Người được ủy quyền (MX / Thành viên) *</label>
              <input
                type="text"
                value={memberQuery}
                onChange={(e) => handleSearchMember(e.target.value, false)}
                placeholder="Gõ tên thành viên nhận ủy quyền..."
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              />
              {memberResults.length > 0 && (
                <select
                  value={grantForm.grantee_member_id}
                  onChange={(e) => setGrantForm({ ...grantForm, grantee_member_id: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                >
                  <option value="">-- Chọn người nhận ủy quyền --</option>
                  {memberResults.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} (Đời {m.generation || '?'})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700">Loại quyền ủy quyền *</label>
              <select
                value={grantForm.scope}
                onChange={(e) => setGrantForm({ ...grantForm, scope: e.target.value })}
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                {GRANT_SCOPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Điểm neo đích (Bắt buộc nếu là SUBTREE_EXPAND / PROFILE)
              </label>
              <input
                type="text"
                value={targetQuery}
                onChange={(e) => handleSearchMember(e.target.value, true)}
                placeholder="Tìm cụ tổ nhánh / thành viên đích..."
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              />
              {targetResults.length > 0 && (
                <select
                  value={grantForm.target_member_id}
                  onChange={(e) => setGrantForm({ ...grantForm, target_member_id: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                >
                  <option value="">-- Chọn điểm neo đích --</option>
                  {targetResults.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} (Đời {m.generation || '?'})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Tên nguồn sử liệu Tier 3 (DELEGATED_INFORMANT)
              </label>
              <input
                type="text"
                value={grantForm.source_title}
                onChange={(e) => setGrantForm({ ...grantForm, source_title: e.target.value })}
                placeholder="VD: Sổ tay gia phả Chi 2 do ông Trần Văn X cung cấp"
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700">
                Định mức số cụm UNANCHORED_5L (để trống = không giới hạn)
              </label>
              <input
                type="number"
                min="1"
                value={grantForm.quota}
                onChange={(e) => setGrantForm({ ...grantForm, quota: e.target.value })}
                placeholder="VD: 5 (hoặc để trống cho dòng họ đứt đoạn)"
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-end justify-end">
              <button
                type="submit"
                className="w-full rounded-lg bg-teal-800 px-4 py-2 text-xs font-bold text-white hover:bg-teal-900 md:w-auto"
              >
                + Cấp ủy quyền
              </button>
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200 text-xs">
              <thead className="bg-stone-100 text-left font-semibold text-stone-700">
                <tr>
                  <th className="px-3 py-2">Người nhận ủy quyền</th>
                  <th className="px-3 py-2">Phạm vi (Scope)</th>
                  <th className="px-3 py-2">Định mức / Đã dùng</th>
                  <th className="px-3 py-2">Nguồn sử liệu</th>
                  <th className="px-3 py-2 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {grants.length === 0 ? (
                  <tr><td colSpan={5} className="px-3 py-4 text-center text-stone-500">Chưa có bản ghi ủy quyền nào.</td></tr>
                ) : (
                  grants.map((g) => (
                    <tr key={g.id}>
                      <td className="px-3 py-2 font-medium text-stone-900">{g.granteeMember?.full_name || g.grantee_user_id}</td>
                      <td className="px-3 py-2 font-mono font-semibold text-teal-800">{g.scope}</td>
                      <td className="px-3 py-2 text-stone-600">
                        {g.quota === null ? 'Không giới hạn' : `${g.used_count || 0} / ${g.quota}`}
                      </td>
                      <td className="px-3 py-2 text-stone-600">{g.defaultSource?.title || '—'}</td>
                      <td className="px-3 py-2 text-right">
                        {g.status === 'HIEU_LUC' && (
                          <button
                            type="button"
                            onClick={() => handleRevokeGrant(g.id)}
                            className="rounded border border-rose-300 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            Thu hồi
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
