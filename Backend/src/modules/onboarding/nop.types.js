/**
 * ============================================================================
 * PATH       : src/modules/onboarding/nop.types.js
 * DATETIME   : 2026-12-14T11:10:00+07:00
 * VERSION    : 1.0.0-NOP-V3.1-SLICE1
 * DESCRIPTION:
 * - Khóa hợp đồng kiểu dữ liệu (JSDoc Type Definitions & Constants) cho
 *   SPAF v2.0-NOP, trạng thái luồng NOP và gói hạt giống MFO_BOOTSTRAP_SEED.
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T11:10:00+07:00: Khởi tạo nop.types.js phục vụ NOP v3.1.0-FINAL-FROZEN (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

/**
 * Các trạng thái hồ sơ được tính là Active/Unapproved trong Single Active Case Guard (HTTP 429)
 */
const ACTIVE_ONBOARDING_CASE_STATUSES = Object.freeze([
  'DRAFT',
  'PENDING_VERIFICATION',
  'PROFILE_COMPLETED',
  'FAMILY_TREE_DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'NEEDS_REVISION',
]);

module.exports = {
  ACTIVE_ONBOARDING_CASE_STATUSES,
};
