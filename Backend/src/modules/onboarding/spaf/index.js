/**
 * ============================================================================
 * PATH       : src/modules/onboarding/spaf/index.js
 * DATETIME   : 2026-12-14T11:10:00+07:00
 * VERSION    : 1.0.0-NOP-V3.1-SLICE1
 * DESCRIPTION:
 * - Barrel export tập trung cho toàn bộ lõi SPAF v2.0-NOP (Slice 1).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T11:10:00+07:00: Tạo barrel export src/modules/onboarding/spaf/index.js (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

'use strict';

const spafSchema = require('./spaf.schema');
const spafMapper = require('./spafMapper.service');
const legacyToSpafAdapter = require('./legacyToSpafAdapter');

module.exports = {
  ...spafSchema,
  ...spafMapper,
  ...legacyToSpafAdapter,
};
