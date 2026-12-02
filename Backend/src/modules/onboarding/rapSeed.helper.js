/**
 * ============================================================================
 * PATH       : src/modules/onboarding/rapSeed.helper.js
 * DATETIME   : 2026-12-02T07:58:00+07:00
 * VERSION    : 1.0.1-UNIFIED-E2E-V2.1-FIX
 * DESCRIPTION:
 * - [PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.1 Mục 2 & 4.3]
 *   Đóng gói Data Contract 1: `onboarding_cases.metadata.rap_seed` (SSOT).
 *   Phân tầng rõ `sp_core` (5 trường bắt buộc tối thiểu ở RAP) và `sp_extended`.
 * CHANGELOGS :
 * - 2026-12-01: Khởi tạo phục vụ Lát 1 (RP/OP Approval & Seed Capture).
 * ============================================================================
 */

'use strict';

/**
 * Xây dựng payload `rap_seed` chuẩn V2.1 từ dữ liệu form đăng ký / RAP.
 * Bảo toàn consumed_by_proposal_id / consumed_at nếu cập nhật lại từ bản nháp / revision.
 */
function buildRapSeedPayload({
  isClanSetup = false,
  rawPayload = {},
  validatedProfile = {},
  existingRapSeed = null,
}) {
  const incomingSeed =
    rawPayload.rap_seed && typeof rawPayload.rap_seed === 'object'
      ? rawPayload.rap_seed
      : {};
  const incomingCore =
    incomingSeed.sp_core && typeof incomingSeed.sp_core === 'object'
      ? incomingSeed.sp_core
      : rawPayload.sp_core && typeof rawPayload.sp_core === 'object'
        ? rawPayload.sp_core
        : {};
  const incomingExt =
    incomingSeed.sp_extended && typeof incomingSeed.sp_extended === 'object'
      ? incomingSeed.sp_extended
      : rawPayload.sp_extended && typeof rawPayload.sp_extended === 'object'
        ? rawPayload.sp_extended
        : {};

  const intent = isClanSetup
    ? 'CLAN_SETUP'
    : incomingSeed.intent === 'CLAN_SETUP'
      ? 'CLAN_SETUP'
      : 'CLAN_JOIN';

  const claimedMemberId =
    validatedProfile.claimed_member_id ||
    rawPayload.claimed_member_id ||
    null;

  const rawAnchorStatus =
    incomingSeed.anchor_discovery_status ||
    rawPayload.anchor_discovery_status ||
    validatedProfile.anchor_discovery_status ||
    null;

  let anchorDiscoveryStatus = null;
  if (intent === 'CLAN_JOIN') {
    if (claimedMemberId) {
      anchorDiscoveryStatus = 'KNOWN_EP';
    } else if (rawAnchorStatus === 'KNOWN_EP' || rawAnchorStatus === 'UNKNOWN_EP') {
      anchorDiscoveryStatus = rawAnchorStatus;
    } else if (
      rawPayload.needs_unanchored_grant === true ||
      incomingSeed.needs_unanchored_grant === true ||
      rawPayload.rap_scope === 'G1.3'
    ) {
      anchorDiscoveryStatus = 'UNKNOWN_EP';
    }
  }

  const needsUnanchoredGrant =
    intent === 'CLAN_JOIN' &&
    anchorDiscoveryStatus === 'UNKNOWN_EP' &&
    !claimedMemberId;

  const fullName =
    incomingCore.full_name ||
    validatedProfile.full_name ||
    rawPayload.full_name ||
    '';

  const primaryParentName =
    incomingCore.primary_parent_name ||
    validatedProfile.father_name ||
    validatedProfile.mother_name ||
    rawPayload.father_name ||
    rawPayload.mother_name ||
    '';

  const spCore = {
    full_name: String(fullName).trim(),
    gender: incomingCore.gender || validatedProfile.gender || 'NAM',
    birth_year:
      incomingCore.birth_year != null && incomingCore.birth_year !== ''
        ? Number(incomingCore.birth_year)
        : validatedProfile.birth_year != null
          ? Number(validatedProfile.birth_year)
          : null,
    is_alive:
      incomingCore.is_alive !== undefined
        ? Boolean(incomingCore.is_alive)
        : validatedProfile.is_alive !== undefined
          ? Boolean(validatedProfile.is_alive)
          : true,
    primary_parent_name: String(primaryParentName).trim(),
  };

  const spExtended = {
    alias: incomingExt.alias ?? validatedProfile.alias ?? null,
    birth_day: incomingExt.birth_day ?? validatedProfile.birth_day ?? null,
    birth_month: incomingExt.birth_month ?? validatedProfile.birth_month ?? null,
    death_year: incomingExt.death_year ?? validatedProfile.death_year ?? null,
    generation: incomingExt.generation ?? validatedProfile.generation ?? null,
    branch_name: incomingExt.branch_name ?? validatedProfile.branch_name ?? null,
    child_type: incomingExt.child_type ?? validatedProfile.child_type ?? null,
    father_name: incomingExt.father_name ?? validatedProfile.father_name ?? null,
    mother_name: incomingExt.mother_name ?? validatedProfile.mother_name ?? null,
    grandfather_name:
      incomingExt.grandfather_name ?? validatedProfile.grandfather_name ?? null,
    grandmother_name:
      incomingExt.grandmother_name ?? validatedProfile.grandmother_name ?? null,
    birth_place: incomingExt.birth_place ?? validatedProfile.birth_place ?? null,
    current_address:
      incomingExt.current_address ?? validatedProfile.address ?? null,
    social_profiles:
      incomingExt.social_profiles ?? validatedProfile.social_profiles ?? {},
    social_links:
      incomingExt.social_links ?? validatedProfile.social_links ?? [],
    earliest_ancestor_name:
      incomingExt.earliest_ancestor_name ??
      validatedProfile.earliest_ancestor_name ??
      null,
    clan_origin_place:
      incomingExt.clan_origin_place ??
      validatedProfile.clan_origin_place ??
      null,
    note: incomingExt.note ?? validatedProfile.note ?? null,
  };

  const suggestedLotTitle =
    incomingSeed.suggested_lot_title ||
    rawPayload.suggested_lot_title ||
    validatedProfile.suggested_lot_title ||
    (isClanSetup
      ? `Khởi tạo phả đồ ${rawPayload.clanName || spCore.full_name}`
      : spCore.full_name
        ? `Nhánh gia đình ${spCore.full_name}`
        : null);

  const sourceCitation =
    incomingSeed.source_citation ||
    rawPayload.source_citation ||
    validatedProfile.source_citation ||
    null;

  return {
    rap_version: '2.1',
    intent,
    needs_unanchored_grant: Boolean(needsUnanchoredGrant),
    anchor_discovery_status: anchorDiscoveryStatus,
    suggested_lot_title: suggestedLotTitle ? String(suggestedLotTitle).trim() : null,
    source_citation: sourceCitation ? String(sourceCitation).trim() : null,
    sp_core: spCore,
    sp_extended: spExtended,
    consumed_by_proposal_id: existingRapSeed?.consumed_by_proposal_id || null,
    consumed_at: existingRapSeed?.consumed_at || null,
  };
}

module.exports = {
  buildRapSeedPayload,
};
