/**
 * ============================================================================
 * PATH       : src/features/nop-onboarding/index.js
 * DATETIME   : 2026-12-14T12:20:00+07:00
 * VERSION    : 1.1.0-NOP-V3.1-SLICE4
 * DESCRIPTION:
 * - Barrel export tập trung cho toàn bộ feature nop-onboarding (Slice 3 & 4).
 * ============================================================================
 * CHANGELOGS:
 * - 2026-12-14T12:05:00+07:00: Tạo barrel export src/features/nop-onboarding/index.js (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * - 2026-12-14T12:20:00+07:00: Bổ sung FtbdAccordionBoard, NopReviewSubmitStep và NopOnboardingPage (Tuân thủ nghiêm ngặt QX Q1-Q4).
 * ============================================================================
 * QX: Tuân thủ chặt chẽ Q1–Q4.
 */

export * from './constants/nopDesignTokens.js';
export * from './constants/nopTerminology.js';
export * from './api/nopApi.js';
export * from './store/nopOnboardingStore.js';
export * from './hooks/useNopDraft.js';
export { default as SamfSpafWrapper } from './components/SamfSpafWrapper.jsx';
export { default as PreNopTriageWizard } from './components/PreNopTriageWizard.jsx';
export { default as FtbdAccordionBoard } from './components/FtbdAccordionBoard.jsx';
export { default as NopReviewSubmitStep } from './components/NopReviewSubmitStep.jsx';
export { default as NopOnboardingPage } from './pages/NopOnboardingPage.jsx';
