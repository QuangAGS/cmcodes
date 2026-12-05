/**
 * ============================================================================
 * PATH        : FrontEnd/gia-pha-frontend/src/features/mfo/components/SubmitterProvenanceBadge.jsx
 * DATETIME    : 2026-12-05T22:25:00+07:00
 * VERSION     : 1.0.0-WAVE5-L3
 * DESCRIPTION : Huy hiệu hiển thị Nguồn sử liệu & Source Tier của người khai
 *               (Tier 2: Trưởng chi | Tier 3: Người ủy quyền MX | Tier 4: Tự khai)
 *               tại Cửa 1 và Cửa 2.
 * SSOT        : PLAN-MFO-2026-UNIFIED-E2E-IMPL-V2.3-FINAL (Lát 3)
 * CHANGELOGS  :
 *   - [v1.0.0-WAVE5-L3] (2026-12-05): Khởi tạo mới trong Wave 5.3 (Lát 3).
 * ============================================================================
 */

import React from 'react';

const SOURCE_LABELS = {
  CLAN_CANONICAL_BOOK: { label: 'Tier 1 • Gia phả gốc chuẩn y', cls: 'bg-purple-100 text-purple-800 border-purple-300' },
  BRANCH_HEAD_ATTESTED: { label: 'Tier 2 • Trưởng chi xác nhận', cls: 'bg-teal-100 text-teal-800 border-teal-300' },
  DELEGATED_INFORMANT: { label: 'Tier 3 • Ủy quyền khai báo (MX)', cls: 'bg-amber-100 text-amber-900 border-amber-300' },
  SELF_REPORTED: { label: 'Tier 4 • Thành viên tự khai', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
};

export default function SubmitterProvenanceBadge({ source, submitterName }) {
  const sourceType = source?.source_type || 'SELF_REPORTED';
  const meta = SOURCE_LABELS[sourceType] || SOURCE_LABELS.SELF_REPORTED;

  return (
    <div className="inline-flex flex-wrap items-center gap-2 text-xs">
      <span className={`px-2.5 py-0.5 rounded-full border font-semibold ${meta.cls}`}>
        {meta.label}
      </span>
      {source?.title && (
        <span className="text-slate-600 italic truncate max-w-xs" title={source.title}>
          Nguồn: {source.title}
        </span>
      )}
      {submitterName && (
        <span className="text-slate-500">
          (Người lập: <strong>{submitterName}</strong>)
        </span>
      )}
    </div>
  );
}
