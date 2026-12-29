/**
 * ============================================================================
 * PATH       : frontend/src/features/nop-onboarding/components/NopRevisionHistoryPanel.jsx
 * DATETIME   : 2026-12-29T17:15:00+07:00
 * VERSION    : 1.0.0-PHASE2-CODE-GAP-14
 * DESCRIPTION:
 * - Component hiển thị toàn bộ lịch sử các vòng yêu cầu bổ sung (revisionHistory[])
 *   cho End-User (EU) trong luồng NOP onboarding: số vòng, thời điểm, bút phê
 *   từng mục của Ban Quản trị và giải trình từng mục ở các vòng trước của EU.
 * - Tuân thủ Elder Support & Mobile-First (chữ >= 14px, nút >= 44px).
 * CHANGELOGS :
 *   - 2026-12-29 (v1.0.0-PHASE2-CODE-GAP-14): Khởi tạo NopRevisionHistoryPanel hiển thị revisionHistory[] cho EU (Tuân thủ QX Q1-Q4).
 * ============================================================================
 */

import React, { useState } from 'react';

function formatViDateTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('vi-VN');
  } catch {
    return String(iso);
  }
}

export default function NopRevisionHistoryPanel({ revisionHistory = [] }) {
  const [expanded, setExpanded] = useState(true);
  const rounds = Array.isArray(revisionHistory) ? revisionHistory : [];
  if (rounds.length === 0) return null;

  return (
    <section
      aria-label="Lịch sử các vòng yêu cầu bổ sung hồ sơ"
      className="mx-auto mb-5 w-full max-w-4xl rounded-2xl border-2 border-amber-300 bg-amber-50/80 p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-amber-950">
            Lịch sử trao đổi & Bổ sung hồ sơ ({rounds.length} vòng)
          </h2>
          <p className="text-sm text-amber-900">
            Xem lại đầy đủ bút phê của Ban Quản trị và giải trình của bác qua từng vòng.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="min-h-[44px] rounded-xl border border-amber-400 bg-white px-4 py-2 text-sm font-bold text-amber-950 hover:bg-amber-100"
        >
          {expanded ? 'Thu gọn lịch sử' : 'Mở xem lịch sử'}
        </button>
      </div>

      {expanded && (
        <div className="mt-4 space-y-3">
          {rounds.map((round, idx) => {
            const roundNo = round?.round || idx + 1;
            const sectionNotes =
              round?.section_notes && typeof round.section_notes === 'object'
                ? Object.entries(round.section_notes).filter(([, v]) => String(v || '').trim())
                : [];
            const guestReplies =
              round?.guest_section_replies && typeof round.guest_section_replies === 'object'
                ? Object.entries(round.guest_section_replies).filter(([, v]) => String(v || '').trim())
                : [];

            return (
              <article
                key={roundNo + '-' + (round?.requested_at || idx)}
                className="rounded-xl border border-amber-200 bg-white p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <span className="text-sm font-extrabold text-slate-900">
                    Vòng #{roundNo}
                  </span>
                  {round?.requested_at ? (
                    <span className="text-sm text-slate-600">
                      Yêu cầu lúc: {formatViDateTime(round.requested_at)}
                    </span>
                  ) : null}
                </div>

                {round?.admin_note ? (
                  <p className="text-sm text-slate-800">
                    <strong className="text-rose-900">Ghi chú chung của Ban Quản trị:</strong>{' '}
                    {round.admin_note}
                  </p>
                ) : null}

                {sectionNotes.length > 0 && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3 space-y-1.5">
                    <p className="text-sm font-bold text-rose-950">Bút phê theo từng mục:</p>
                    {sectionNotes.map(([secKey, noteText]) => (
                      <p key={secKey} className="text-sm text-rose-900">
                        <span className="font-bold">{secKey}:</span> {String(noteText)}
                      </p>
                    ))}
                  </div>
                )}

                {(round?.guest_overall_reply || guestReplies.length > 0) && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <p className="text-sm font-bold text-emerald-950">
                        Giải trình đã nộp của bác:
                      </p>
                      {round?.guest_submitted_at ? (
                        <span className="text-sm text-emerald-800">
                          {formatViDateTime(round.guest_submitted_at)}
                        </span>
                      ) : null}
                    </div>
                    {round?.guest_overall_reply ? (
                      <p className="text-sm text-emerald-900">
                        <span className="font-bold">Ghi chú chung:</span> {round.guest_overall_reply}
                      </p>
                    ) : null}
                    {guestReplies.map(([secKey, replyText]) => (
                      <p key={secKey} className="text-sm text-emerald-900">
                        <span className="font-bold">{secKey}:</span> {String(replyText)}
                      </p>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
