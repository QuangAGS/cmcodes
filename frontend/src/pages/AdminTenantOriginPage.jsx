/**
 * PATH       : src/pages/AdminTenantOriginPage.jsx
 * DATETIME   : 2026-12-25T20:42:56+07:00
 * VERSION    : 2.0.0-ADMIN-SHELL-STANDARD
 * DESCRIPTION: CLAN_ADMIN — nơi phát tích dòng họ (addresses + tenants.origin_address_id).
 *              Đã chuẩn hóa theo AdminShellLayout, MfoAlarmOverlay & getAdminErrorMessage.
 */

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import apiClient from '../lib/apiClient.js';
import { enqueueMfoAlarm } from '../features/mfo/lib/mfoAlarmStore.js';
import { getAdminErrorMessage } from '../features/admin/utils/adminErrorMessages.js';
import AddressForm from '../features/member/components/AddressForm.jsx';
import {
  EMPTY_ADDRESS,
  addressFromApi,
  addressToPatch,
} from '../features/member/constants/addressCatalog.js';

export default function AdminTenantOriginPage() {
  const navigate = useNavigate();
  const home = '/admin/tenant/settings';
  const [addr, setAddr] = useState({ ...EMPTY_ADDRESS });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiClient.get('/tenants/me');
        const row = res.data?.data?.originAddress || res.data?.data?.origin_address;
        if (!cancelled) setAddr(row ? addressFromApi(row) : { ...EMPTY_ADDRESS });
      } catch (e) {
        enqueueMfoAlarm(
          getAdminErrorMessage(e, 'Không tải được nơi phát tích.'),
          { kind: 'error', type: 'ERROR' }
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onSubmit(ev) {
    ev.preventDefault();
    const payload = addressToPatch(addr);
    if (!payload) {
      enqueueMfoAlarm('Chọn tỉnh/xã hoặc nhập địa chỉ phát tích.', {
        kind: 'warning',
        type: 'WARNING',
      });
      return;
    }
    setSaving(true);
    try {
      await apiClient.patch('/tenants/me', {
        origin_address: { ...payload, reuse_place: !!addr.address_id },
      });
      enqueueMfoAlarm('Đã lưu nơi phát tích dòng họ.', {
        kind: 'success',
        type: 'SUCCESS',
      });
      navigate(home, { replace: true });
    } catch (e) {
      enqueueMfoAlarm(
        getAdminErrorMessage(e, 'Không lưu được nơi phát tích.'),
        { kind: 'error', type: 'ERROR' }
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 className="text-2xl font-black text-slate-900">Nơi phát tích dòng họ</h1>
        <p className="mt-1 text-[15px] text-slate-600">
          Chỉ dành cho quản trị viên. Thay đổi này không ảnh hưởng quê quán của từng thành viên.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-3xl border border-slate-200 bg-white py-16">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <AddressForm value={addr} onChange={setAddr} />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[48px] w-full rounded-2xl bg-indigo-600 py-3.5 text-base font-black text-white shadow-sm hover:bg-indigo-700 transition disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Đang lưu…' : 'Lưu phát tích'}
          </button>
        </form>
      )}
    </div>
  );
}
