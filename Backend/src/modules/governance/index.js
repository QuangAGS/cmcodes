/**
 * ============================================================================
 * PATH        : gia-pha-backend/src/modules/governance/index.js
 * DATETIME    : 2026-12-05T21:15:00+07:00
 * VERSION     : 1.1.0-WAVE5-L1
 * DESCRIPTION : Public Barrel Export cho module Governance (Phân quyền 4 tầng,
 *               Quản lý Chức danh member_offices & Ủy quyền profile_edit_grants).
 * SSOT        : ARCH-SPEC-RBAC-REBAC-2026-V1.3
 * CHANGELOGS  :
 *   - [v1.1.0-WAVE5-L1] (2026-12-05): Bổ sung export từ office.service.js và
 *     grant.service.js.
 *   - [v1.0.0-WAVE5-L0] (2026-12-05): Export authority-scope.service.js.
 * ============================================================================
 */

const authorityScopeService = require('./authority-scope.service');
const officeService = require('./office.service');
const grantService = require('./grant.service');

module.exports = {
  ...authorityScopeService,
  ...officeService,
  ...grantService,
};
