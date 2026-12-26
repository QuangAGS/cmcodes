import { confirmMfoAlarm } from '../../mfo/lib/mfoAlarmStore.js';
/**
 * ============================================================================
 * PATH       : src/features/member/components/AddressForm.jsx
 * DATETIME   : 2026-12-08T14:56:00+07:00
 * VERSION    : 1.7.0-DOCTRINE-JWT-GUARD
 * DESCRIPTION:
 * - Biểu mẫu địa chỉ chuẩn dùng chung cho cả Hồ sơ thành viên (đã đăng nhập) và
 *   SAMF / Đăng ký gia nhập (công khai chưa đăng nhập).
 * - [Zero-Exposure Doctrine]: Khối "Tìm trong tỉnh/xã đã chọn" (truy vấn bảng
 *   addresses qua GET /me/addresses) CHỈ hiển thị và kích hoạt khi trình duyệt có
 *   JWT token hợp lệ (auth_token / token) VÀ enableServerSearch=true.
 * - [UAT-IMP8]: Trường "Loại địa chỉ" đặt ở vị trí đầu tiên của biểu mẫu.
 * ============================================================================
 * CHANGELOGS:
 *   - [v1.7.0-DOCTRINE-JWT-GUARD] (2026-12-08): Tự động kiểm tra JWT token
 *     (auth_token / token) ngay bên trong AddressForm; ẩn hoàn toàn khối
 *     "Tìm trong tỉnh/xã đã chọn" và chặn gọi GET /me/addresses khi chưa có token
 *     xác thực (nhất quán Zero-Exposure Doctrine & UAT-Bug9) (Tuân thủ QX Q1-Q4).
 *   - [v1.6.0-UAT-IMP8] (2026-12-07): Đưa trường 'Việc dùng chỗ' lên vị trí đầu
 *     tiên và đổi nhãn thành 'Loại địa chỉ', đồng bộ callback onUsageKindChange.
 *   - [v1.4.8-KIND-SYNC] (2026-08-29): Search chỗ: tỉnh (bắt buộc) → xã tùy chọn
 *     → gõ ≥2 ký tự trong tập đó.
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

import { RESIDENCE_KIND_LABELS } from '../constants/enumLabels.js';
import { useEffect, useMemo, useState } from 'react';
import apiClient from '../../../lib/apiClient.js';
import {
  COMMON_COUNTRIES,
  VN_PROVINCES,
  EMPTY_ADDRESS,
  wardsOfProvince,
  addressFromApi,
  matchProvinceName,
  matchWardName,
  mapHref,
} from '../constants/addressCatalog.js';

const inputCls =
  'w-full rounded-2xl border border-slate-200 px-4 py-3 text-base font-medium outline-none focus:border-indigo-400';

function hasValidAuthToken() {
  if (typeof window === 'undefined') return false;
  try {
    const token =
      window.localStorage.getItem('auth_token') ||
      window.localStorage.getItem('token') ||
      '';
    return String(token).trim().length > 0;
  } catch {
    return false;
  }
}

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-bold text-slate-700">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}


/** Tự động bóc tách lat, lng từ các dạng Link Google Maps phổ biến */
function parseLatLngFromUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return null;
  const patterns = [
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&]q=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&]ll=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        return { lat: String(Number(lat.toFixed(6))), lng: String(Number(lng.toFixed(6))) };
      }
    }
  }
  return null;
}

export default function AddressForm({
  value,
  onChange,
  usageKind = '',
  onUsageKindChange,
  enableServerSearch = true,
  showGeoFields = true,
}) {
  const addr = { ...EMPTY_ADDRESS, ...(value || {}) };
  const isVn = (addr.country_code || 'VN') === 'VN';
  const wards = useMemo(
    () => (isVn ? wardsOfProvince(addr.admin_area) : []),
    [isVn, addr.admin_area]
  );

  // Chỉ cho phép tìm kiếm địa chỉ trong DB khi đã có JWT token hợp lệ
  const canSearchSavedAddresses = Boolean(enableServerSearch) && hasValidAuthToken();

  const [q, setQ] = useState('');
  const [hits, setHits] = useState([]);
  const [openList, setOpenList] = useState(false);
  const [pickedId, setPickedId] = useState('');
  const [searchKind, setSearchKind] = useState(usageKind || '');
  const [geoLoading, setGeoLoading] = useState(false);

  // Tự động xác định lat/lng & Link bản đồ khi EU chọn/nhập địa chỉ (Elder-First)
  useEffect(() => {
    if (!showGeoFields) return undefined;
    const parts = [
      String(addr.line1 || '').trim(),
      String(addr.line2 || '').trim(),
      String(addr.sub_locality || '').trim(),
      String(addr.locality || '').trim(),
      String(addr.admin_area || '').trim(),
      addr.country_code === 'VN' || !addr.country_code ? 'Vietnam' : String(addr.country_code),
    ].filter(Boolean);

    // Ít nhất cần Tỉnh/Thành phố (hoặc hơn) mới tự động tra bản đồ
    if (!String(addr.admin_area || '').trim() || parts.length < 2) {
      return undefined;
    }

    const queryText = parts.join(', ');
    let cancelled = false;
    const timer = setTimeout(async () => {
      setGeoLoading(true);
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
          queryText
        )}`;
        const res = await fetch(url, {
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return;
        const rows = await res.json();
        const first = Array.isArray(rows) ? rows[0] : null;
        if (!cancelled && first?.lat && first?.lon) {
          const lat = String(Number(Number(first.lat).toFixed(6)));
          const lng = String(Number(Number(first.lon).toFixed(6)));
          const autoUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            `${lat},${lng}`
          )}`;
          patch({
            latitude: lat,
            longitude: lng,
            location_url: autoUrl,
          });
        }
      } catch {
        // Không làm gián đoạn thao tác nhập địa chỉ nếu mạng chậm
      } finally {
        if (!cancelled) setGeoLoading(false);
      }
    }, 900);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    showGeoFields,
    addr.country_code,
    addr.admin_area,
    addr.locality,
    addr.sub_locality,
    addr.line1,
    addr.line2,
  ]);

  useEffect(() => {
    setSearchKind(usageKind || '');
  }, [usageKind]);

  useEffect(() => {
    if (!canSearchSavedAddresses) {
      setHits([]);
      setOpenList(false);
      return undefined;
    }
    const text = q.trim();
    if (text.length < 2) {
      setHits([]);
      return undefined;
    }
    const t = setTimeout(async () => {
      try {
        const res = await apiClient.get('/me/addresses', {
          params: {
            q: text,
            country_code: addr.country_code || 'VN',
            admin_area: addr.admin_area,
            sub_locality: addr.sub_locality || undefined,
            kind: searchKind || undefined,
          },
        });
        setHits(res.data?.data?.items || []);
        setOpenList(true);
      } catch {
        setHits([]);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [
    canSearchSavedAddresses,
    q,
    addr.country_code,
    addr.admin_area,
    addr.sub_locality,
    searchKind,
  ]);

  function patch(partial) {
    const nextId = Object.prototype.hasOwnProperty.call(partial, 'address_id')
      ? partial.address_id
      : addr.address_id;
    onChange({ ...addr, ...partial, address_id: nextId || '' });
  }

  async function pickExisting(row) {
    if (!canSearchSavedAddresses) return;
    setQ('');
    setOpenList(false);
    let raw = row;
    try {
      const res = await apiClient.get('/me/addresses', {
        params: { id: row.id, limit: 1 },
      });
      raw = res.data?.data?.items?.[0] || row;
    } catch {
      raw = row;
    }
    const mapped = addressFromApi(raw);
    const admin = matchProvinceName(mapped.admin_area);
    const ward = matchWardName(admin, mapped.sub_locality);
    onChange({
      ...EMPTY_ADDRESS,
      ...mapped,
      address_id: raw.id || mapped.address_id,
      admin_area: admin,
      sub_locality: ward,
      notes: raw.notes || mapped.notes || '',
    });
  }

  return (
    <div className="space-y-3">
      <Field label="Loại địa chỉ">
        <select
          className={inputCls}
          value={searchKind}
          onChange={(e) => {
            const nextKind = e.target.value;
            setSearchKind(nextKind);
            setHits([]);
            onUsageKindChange?.(nextKind);
          }}
        >
          {canSearchSavedAddresses ? <option value="">Tất cả</option> : null}
          {Object.entries(RESIDENCE_KIND_LABELS).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Country (Quốc gia)">
        <select
          className={inputCls}
          value={addr.country_code || 'VN'}
          onChange={(e) =>
            patch({
              country_code: e.target.value,
              admin_area: '',
              locality: '',
              sub_locality: '',
              address_id: '',
              full_address: '',
            })
          }
        >
          {COMMON_COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Administrative area (Tỉnh/Thành phố)">
        {isVn ? (
          <select
            className={inputCls}
            value={addr.admin_area || ''}
            onChange={(e) => {
              setQ('');
              setHits([]);
              patch({
                admin_area: e.target.value,
                sub_locality: '',
                locality: '',
              });
            }}
          >
            <option value="">— Chọn tỉnh/thành —</option>
            {addr.admin_area && !VN_PROVINCES.includes(addr.admin_area) ? (
              <option value={addr.admin_area}>{addr.admin_area}</option>
            ) : null}
            {VN_PROVINCES.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        ) : (
          <input
            className={inputCls}
            value={addr.admin_area}
            onChange={(e) => patch({ admin_area: e.target.value })}
          />
        )}
      </Field>

      {!isVn ? (
        <Field label="Locality (Quận/Huyện / thành phố)">
          <input
            className={inputCls}
            value={addr.locality}
            onChange={(e) => patch({ locality: e.target.value })}
          />
        </Field>
      ) : null}

      <Field label="Dependent locality (Phường/Xã)">
        {isVn && wards.length > 0 ? (
          <select
            className={inputCls}
            value={addr.sub_locality || ''}
            onChange={(e) => patch({ sub_locality: e.target.value })}
          >
            <option value="">— Chọn xã/phường —</option>
            {addr.sub_locality && !wards.includes(addr.sub_locality) ? (
              <option value={addr.sub_locality}>{addr.sub_locality}</option>
            ) : null}
            {wards.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        ) : (
          <input
            className={inputCls}
            value={addr.sub_locality}
            onChange={(e) => patch({ sub_locality: e.target.value })}
          />
        )}
      </Field>

      {/* Khối tìm kiếm địa chỉ trong DB: CHỈ hiển thị khi đã đăng nhập (có JWT token) */}
      {canSearchSavedAddresses && (
        <>
          <Field
            label="Tìm trong tỉnh/xã đã chọn"
            hint="Gõ ≥ 2 ký tự: số nhà, thôn, hoặc tên cũ trong ghi chú. Không thấy thì nhập Line 1–2."
          >
            <input
              className={inputCls}
              value={q}
              placeholder="Tỉnh, xã, hoặc tên cũ trong ghi chú"
              onChange={(e) => setQ(e.target.value)}
              onFocus={() => hits.length && setOpenList(true)}
            />
          </Field>
          {!addr.admin_area && q.trim().length >= 2 ? (
            <p className="text-xs text-slate-500">
              Chưa chọn tỉnh: chỉ tìm theo tên tỉnh/xã/ghi chú.
            </p>
          ) : null}
          {openList && hits.length > 0 ? (
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-2">
              <ul className="min-h-[16.5rem] max-h-[16.5rem] overflow-y-auto">
                {hits.map((row) => (
                  <li
                    key={row.id}
                    className="border-b border-slate-100 last:border-0"
                  >
                    <label className="flex cursor-pointer items-start gap-2 px-2 py-2 text-sm">
                      <input
                        type="checkbox"
                        className="mt-1 h-4 w-4"
                        checked={pickedId === row.id}
                        onChange={async () => {
                          if (pickedId === row.id) {
                            setPickedId('');
                            return;
                          }
                          if (!await confirmMfoAlarm('Bạn chắc chắn dùng địa chỉ này?'))
                            return;
                          setPickedId(row.id);
                          pickExisting(row);
                        }}
                      />
                      <span>
                        {row.full_address}
                        {row.notes ? (
                          <span className="block text-xs text-slate-500">
                            {row.notes}
                          </span>
                        ) : null}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {addr.address_id ? (
            <p className="text-xs font-semibold text-emerald-700">
              Đã chọn chỗ có sẵn.
            </p>
          ) : null}
        </>
      )}

      <Field label="Address line 1 (Số nhà, đường)">
        <input
          className={inputCls}
          value={addr.line1}
          onChange={(e) => patch({ line1: e.target.value })}
        />
      </Field>
      <Field label="Address line 2 (Tòa nhà, ngõ, thôn)">
        <input
          className={inputCls}
          value={addr.line2}
          onChange={(e) => patch({ line2: e.target.value })}
        />
      </Field>
      <Field label="Zip code (mã bưu chính)">
        <input
          className={inputCls}
          value={addr.postal_code}
          onChange={(e) => patch({ postal_code: e.target.value })}
        />
      </Field>

      {showGeoFields && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
          {geoLoading ? (
            <p className="text-xs font-semibold text-indigo-700">
              Đang tự động xác định vị trí trên bản đồ từ địa chỉ đã chọn…
            </p>
          ) : null}

          <Field
            label="Link bản đồ (dán link Google Maps)"
            hint="Dán link từ Zalo / Google Maps, hệ thống sẽ tự lấy vị trí và hiện bản đồ xem trước."
          >
            <input
              className={`${inputCls} bg-white`}
              value={addr.location_url || ''}
              onChange={(e) => {
                const nextUrl = e.target.value;
                const parsed = parseLatLngFromUrl(nextUrl);
                if (parsed) {
                  patch({
                    location_url: nextUrl,
                    latitude: parsed.lat,
                    longitude: parsed.lng,
                  });
                } else {
                  patch({ location_url: nextUrl });
                }
              }}
              placeholder="https://maps.google.com/..."
            />
          </Field>

          {Number.isFinite(Number(addr.latitude)) &&
          Number.isFinite(Number(addr.longitude)) &&
          String(addr.latitude || '').trim() !== '' &&
          String(addr.longitude || '').trim() !== '' ? (
            <div className="overflow-hidden rounded-2xl border-2 border-slate-200 bg-white shadow-sm">
              <iframe
                title="Xem trước bản đồ"
                src={`https://maps.google.com/maps?q=${encodeURIComponent(
                  `${addr.latitude},${addr.longitude}`
                )}&z=15&output=embed`}
                className="h-[220px] w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3.5 py-2.5 text-sm">
                <span className="font-semibold text-slate-600">
                  Vị trí: {addr.latitude}, {addr.longitude}
                </span>
                <a
                  href={
                    mapHref(addr) ||
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${addr.latitude},${addr.longitude}`
                    )}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-extrabold text-indigo-700 hover:underline"
                >
                  Mở chỉ đường →
                </a>
              </div>
            </div>
          ) : mapHref(addr) ? (
            <a
              className="inline-block text-sm font-black text-indigo-700 underline"
              href={mapHref(addr)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Mở bản đồ
            </a>
          ) : (
            <span className="block text-xs text-slate-500">
              Chưa có link hoặc tọa độ.
            </span>
          )}

          <details className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
            <summary className="cursor-pointer select-none text-sm font-bold text-slate-600">
              Xem / sửa tọa độ số (nâng cao)
            </summary>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Field label="Vĩ độ (lat)" hint="-90 … 90">
                <input
                  className={inputCls}
                  inputMode="decimal"
                  value={addr.latitude || ''}
                  onChange={(e) => patch({ latitude: e.target.value })}
                  placeholder="18.444"
                />
              </Field>
              <Field label="Kinh độ (lng)" hint="-180 … 180">
                <input
                  className={inputCls}
                  inputMode="decimal"
                  value={addr.longitude || ''}
                  onChange={(e) => patch({ longitude: e.target.value })}
                  placeholder="105.374"
                />
              </Field>
            </div>
          </details>

          <button
            type="button"
            className="min-h-[48px] w-full rounded-2xl border-2 border-indigo-200 bg-white px-4 py-3 text-base font-black text-indigo-700 shadow-sm hover:bg-indigo-50 transition cursor-pointer"
            onClick={() => {
              if (!navigator.geolocation) return;
              navigator.geolocation.getCurrentPosition(
                (pos) =>
                  patch({
                    latitude: String(Number(pos.coords.latitude.toFixed(6))),
                    longitude: String(Number(pos.coords.longitude.toFixed(6))),
                  }),
                () => {},
                { enableHighAccuracy: true, timeout: 12000 }
              );
            }}
          >
            Lấy vị trí hiện tại
          </button>
        </div>
      )}

      <Field
        label="Note (Ghi chú)"
        hint="Tên cũ, chữ gia phả / bia, hoặc ghi chú khác của chỗ này."
      >
        <textarea
          className={inputCls}
          rows={3}
          value={addr.notes}
          onChange={(e) => patch({ notes: e.target.value })}
        />
      </Field>
    </div>
  );
}
