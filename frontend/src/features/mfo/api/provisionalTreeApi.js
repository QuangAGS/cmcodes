/**
 * ============================================================================
 * PATH        : FrontEnd/gia-pha-frontend/src/features/mfo/api/provisionalTreeApi.js
 * DATETIME    : 2026-12-05T22:25:00+07:00
 * VERSION     : 1.0.0-WAVE5-L3
 * DESCRIPTION : API Client cho Kho Cụm Phả hệ Dự bị (/api/provisional-trees/*)
 *               và Ngữ cảnh Quản trị 4 tầng (/api/governance/context).
 * SSOT        : PLAN-MFO-2026-UNIFIED-E2E-SPEC-V2.3 (Mục 7)
 * CHANGELOGS  :
 *   - [v1.0.0-WAVE5-L3] (2026-12-05): Khởi tạo mới trong Wave 5.3 (Lát 3).
 * ============================================================================
 */

import apiClient from '../../../lib/apiClient';

export async function fetchAuthorityContext() {
  const res = await apiClient.get('/governance/context');
  return res.data?.data || res.data;
}

export async function listProvisionalTrees(params = {}) {
  const res = await apiClient.get('/provisional-trees', { params });
  return res.data?.data || [];
}

export async function createProvisionalTree(payload) {
  const res = await apiClient.post('/provisional-trees', payload);
  return res.data?.data || res.data;
}

export async function getProvisionalTreeDetail(treeId) {
  const res = await apiClient.get(`/provisional-trees/${treeId}`);
  return res.data?.data || res.data;
}

export async function saveProvisionalTreeNodes(treeId, nodes) {
  const res = await apiClient.put(`/provisional-trees/${treeId}/nodes`, { nodes });
  return res.data?.data || [];
}

export async function submitProvisionalTreeGate1(treeId) {
  const res = await apiClient.post(`/provisional-trees/${treeId}/submit-gate1`);
  return res.data?.data || res.data;
}

export async function verifyProvisionalTreeGate1(treeId, payload = {}) {
  const res = await apiClient.post(`/provisional-trees/${treeId}/verify-gate1`, payload);
  return res.data?.data || res.data;
}

export async function attachAnchorToProvisionalTree(treeId, payload) {
  const res = await apiClient.post(`/provisional-trees/${treeId}/attach-anchor`, payload);
  return res.data?.data || res.data;
}

export async function commitProvisionalTreeGate2(treeId, payload = {}) {
  const res = await apiClient.post(`/provisional-trees/${treeId}/gate2-commit`, payload);
  return res.data?.data || res.data;
}

export async function searchClusterReferences(q, excludeTreeId = null) {
  const res = await apiClient.get('/provisional-trees/search', {
    params: { q, exclude_tree_id: excludeTreeId || undefined },
  });
  return res.data?.data || { main_members: [], provisional_nodes: [] };
}
