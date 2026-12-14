/**
 * =============================================================================
 * PATH        : src/types/metadata.js
 * DATETIME    : 2026-12-14T11:10:00+07:00
 * VERSION     : 2.1.0-NOP-V3.1-SLICE1
 * DESCRIPTION :
 * - Chuẩn hóa đọc/ghi namespace cho onboarding_cases.metadata [ARCH-06].
 * - [WP-U5L-01] Bổ sung chuẩn hóa namespace cho user_member_links.metadata
 *   (`ALLOWED_UML_METADATA_KEYS`: `unanchored_grant`) để tránh xung đột khóa lạ.
 * CHANGELOGS  :
 * - 2026-11-05: Khởi tạo ALLOWED_METADATA_KEYS và mergeOnboardingMetadata.
 * - 2026-11-29: Bổ sung ALLOWED_UML_METADATA_KEYS và mergeUserMemberLinkMetadata.
 * =============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4. Bảo toàn 100% logic onboarding_cases.metadata cũ.
 */

const ALLOWED_METADATA_KEYS = Object.freeze([
  'staging_cleanup',
  'offline_verifications',
  'referral_history',
  'spaf',
  'draft_version',
  'legacy_snapshot',
  'rap_seed',
  'registration_profile',
]);

const ALLOWED_UML_METADATA_KEYS = Object.freeze([
  'unanchored_grant',
  'source_onboarding_case_id',
]);

/**
 * @typedef {Object} OnboardingCaseMetadata
 * @property {{ cleanup_status: 'PENDING' | 'CLEANED' | 'FAILED', prefix: string }} [staging_cleanup]
 * @property {Array<{ id: string, endorser_name: string, call_status: 'VERIFIED' | 'UNREACHABLE', notes?: string }>} [offline_verifications]
 * @property {Array<{ referrer_id: string, status: 'DECLINED', decided_at: string }>} [referral_history]
 */

/**
 * @typedef {Object} UnanchoredGrantPayload
 * @property {number} version
 * @property {boolean} enabled
 * @property {number} max_open_lots
 * @property {number} duration_days
 * @property {string} granted_by
 * @property {string} granted_at
 * @property {string} expires_at
 * @property {string|null} [revoked_by]
 * @property {string|null} [revoked_at]
 * @property {string|null} [reason]
 */

/**
 * @typedef {Object} UserMemberLinkMetadata
 * @property {UnanchoredGrantPayload} [unanchored_grant]
 */

/**
 * Hợp nhất dữ liệu metadata hiện có với patch mới, loại bỏ mọi key lạ ngoài quy chuẩn [ARCH-06].
 * @param {unknown} currentMetadata
 * @param {Partial<OnboardingCaseMetadata>} patch
 * @returns {OnboardingCaseMetadata}
 */
function mergeOnboardingMetadata(currentMetadata, patch = {}) {
  const base =
    currentMetadata && typeof currentMetadata === 'object' && !Array.isArray(currentMetadata)
      ? currentMetadata
      : {};
  const next = {};

  for (const key of ALLOWED_METADATA_KEYS) {
    if (patch[key] !== undefined) {
      next[key] = patch[key];
    } else if (base[key] !== undefined) {
      next[key] = base[key];
    }
  }
  return next;
}

/**
 * Hợp nhất an toàn user_member_links.metadata theo whitelist ALLOWED_UML_METADATA_KEYS.
 * Mục đích: Bảo toàn các khóa hợp lệ khác và chỉ cập nhật đúng namespace `unanchored_grant`.
 *
 * @param {unknown} currentMetadata
 * @param {Partial<UserMemberLinkMetadata>} patch
 * @returns {UserMemberLinkMetadata}
 */
function mergeUserMemberLinkMetadata(currentMetadata, patch = {}) {
  const base =
    currentMetadata && typeof currentMetadata === 'object' && !Array.isArray(currentMetadata)
      ? currentMetadata
      : {};
  const next = {};

  for (const key of ALLOWED_UML_METADATA_KEYS) {
    if (patch[key] !== undefined) {
      next[key] = patch[key];
    } else if (base[key] !== undefined) {
      next[key] = base[key];
    }
  }
  return next;
}

module.exports = {
  ALLOWED_METADATA_KEYS,
  ALLOWED_UML_METADATA_KEYS,
  mergeOnboardingMetadata,
  mergeUserMemberLinkMetadata,
};
