/**
 * ============================================================================
 * PATH        : FrontEnd/gia-pha-frontend/src/features/governance/components/DelegatedGrantQuickBox.jsx
 * DATETIME    : 2026-12-05T23:30:00+07:00
 * VERSION     : 1.0.0-WAVE5-UI
 * DESCRIPTION : Khối cấp nhanh quyền Người khai báo hộ (MX: SUBTREE_EXPAND /
 *               UNANCHORED_5L) ngay trên trang duyệt hồ sơ AdminUserApprovalPage.
 * SSOT        : ARCH-SPEC-RBAC-REBAC-2026-V1.3 | PLAN-MFO-2026-UNIFIED-E2E-IMPL-V2.3-FINAL
 * CHANGELOGS  :
 *   - [v1.0.0-WAVE5-UI] (2026-12-05): Khởi tạo khối cấp nhanh quyền MX.
 * ============================================================================
 */

import React, { useState } from 'react';
import { grantProfileAuthority, searchClanMembers } from '../api/governanceApi';

export default function DelegatedGrantQuickBox() {
  const [open, setOpen] = useState(false);
  const [granteeQuery, setGranteeQuery] = useState('');
  const [granteeList, setGranteeList] = useState([]);
  const [granteeId, setGranteeId] = useState('');
  const [targetQuery, setTargetQuery] = useState('');
  const [targetList, setTargetList] = useState([]);
  const [targetId, setTargetId] = useState('');
  const [scope, setScope] = useState('SUBTREE_EXPAND');
  const [sourceTitle, setSourceTitle] = useState('');
  const [quota, setQuota] = useState('');
  const [msg, setMsg] = useState('');

  const handleSearch = async (q, isTarget) => {
    if (isTarget) setTargetQuery(q);
    else setGranteeQuery(q);
    if (!q.trim()) return;
    const rows = await searchClanMembers(q).catch(() => []);
    if (isTarget) setTargetList(rows);
    else setGranteeList(rows);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!granteeId) {
      setMsg('Vui lòng chọn thành viên nhận quyền MX.');
      return;
    }
    try {
      await grantProfileAuthority({
        grantee_member_id: granteeId,
        scope,
        target_member_id: scope === 'SUBTREE_EXPAND' ? targetId || null : null,
        source_title: sourceTitle || null,
        quota: quota === '' ? null : Number(quota),
      });
      setMsg('Đã cấp quyền MX & tạo nguồn DELEGATED_INFORMANT thành công!');
      setSourceTitle('');
    } catch (err) {
      setMsg(err?.response?.data?.message || err.message || 'Không thể cấp quyền MX.');
    }
  };

  return (
    <div className="mt-6 rounded-xl border border-teal-200 bg-teal-50/50 p-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-teal-950">
            Ủy Quyền Người Khai Báo Hộ (MX • SUBTREE_EXPAND / UNANCHORED_5L)
          </h3>
          <p className="text-xs text-teal-800">
            Cấp quyền mở rộng nhánh dài đời hoặc dựng cụm dự bị 5 đời cho thành viên sau khi duyệt hồ sơ.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100"
        >
          {open ? 'Thu gọn' : '+ Cấp quyền MX'}
        </button>
      </div>

      {open && (
        <form onSubmit={handleSubmit} className="mt-3 grid grid-cols-1 gap-3 border-t border-teal-200 pt-3 md:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-stone-700">Thành viên nhận quyền MX *</label>
            <input
              type="text"
              value={granteeQuery}
              onChange={(e) => handleSearch(e.target.value, false)}
              placeholder="Gõ tên thành viên..."
              className="mt-1 w-full rounded border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            />
            {granteeList.length > 0 && (
              <select
                value={granteeId}
                onChange={(e) => setGranteeId(e.target.value)}
                className="mt-1 w-full rounded border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">-- Chọn thành viên --</option>
                {granteeList.map((m) => (
                  <option key={m.id} value={m.id}>{m.full_name} (Đời {m.generation || '?'})</option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700">Chế độ ủy quyền *</label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="mt-1 w-full rounded border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="SUBTREE_EXPAND">SUBTREE_EXPAND (Mở rộng nhánh từ điểm neo)</option>
              <option value="UNANCHORED_5L">UNANCHORED_5L (Dựng nhiều cụm dự bị chưa rõ nối)</option>
            </select>
          </div>

          {scope === 'SUBTREE_EXPAND' ? (
            <div>
              <label className="block text-xs font-semibold text-stone-700">Điểm neo gốc của nhánh *</label>
              <input
                type="text"
                value={targetQuery}
                onChange={(e) => handleSearch(e.target.value, true)}
                placeholder="Tìm cụ tổ nhánh..."
                className="mt-1 w-full rounded border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
              />
              {targetList.length > 0 && (
                <select
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  className="mt-1 w-full rounded border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">-- Chọn điểm neo --</option>
                  {targetList.map((m) => (
                    <option key={m.id} value={m.id}>{m.full_name} (Đời {m.generation || '?'})</option>
                  ))}
                </select>
              )}
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-stone-700">Giới hạn số cụm (để trống = không giới hạn)</label>
              <input
                type="number"
                min="1"
                value={quota}
                onChange={(e) => setQuota(e.target.value)}
                placeholder="VD: 5"
                className="mt-1 w-full rounded border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-stone-700">Tên nguồn tư liệu (DELEGATED_INFORMANT)</label>
            <input
              type="text"
              value={sourceTitle}
              onChange={(e) => setSourceTitle(e.target.value)}
              placeholder="VD: Sổ tay gia phả nhánh..."
              className="mt-1 w-full rounded border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>

          <div className="md:col-span-2 flex items-center justify-between">
            <span className="text-xs text-teal-900">{msg}</span>
            <button
              type="submit"
              className="rounded-lg bg-teal-800 px-4 py-1.5 text-xs font-bold text-white hover:bg-teal-900"
            >
              Xác nhận cấp quyền MX
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
