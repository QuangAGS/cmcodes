/**
 * ============================================================================
 * PATH        : gia-pha-backend/src/tests/mfo-er/wp10-wave5-unified-e2e.test.js
 * DATETIME    : 2026-12-05T23:21:00+07:00
 * VERSION     : 1.0.0-WAVE5-QA
 * DESCRIPTION : Bộ kiểm thử nghiệm thu End-to-End cho Phase 2 (Wave 5.0 - 5.3)
 *               bao phủ trọn bộ 6 kịch bản QA-E2E-01 -> QA-E2E-06:
 *                 - QA-E2E-01: Khóa phạm vi tìm kiếm & sửa của EU (AllowedScope)
 *                 - QA-E2E-02: Khai báo Chi dài 9 đời cuốn chiếu (ANCHORED_SUBTREE)
 *                 - QA-E2E-03: Dòng họ đứt đoạn lưu Kho Dự Bị (VERIFIED_CLUSTER)
 *                 - QA-E2E-04: Chống Circular Hint & Hợp nhất cụm (MERGED + merged_at)
 *                 - QA-E2E-05: Trưởng chi khai báo chi của mình (Bypass Gate 1)
 *                 - QA-E2E-06: Kế thừa quyền khi người tạo qua đời (is_alive = false)
 * SSOT        : PLAN-MFO-2026-UNIFIED-E2E-IMPL-V2.3-FINAL (Mục 5)
 * CHANGELOGS  :
 *   - [v1.0.8-WAVE5-QX] (2026-12-05): Bổ sung cleanupTestTenantData tự động xóa dữ liệu test sau khi chạy E2E (Tuân thủ Q1-Q4).
 *   - [v1.0.7-WAVE5-QX] (2026-12-05): Dùng prisma.basePrisma.$disconnect() trong khối finally (Tuân thủ Q1-Q4).
 *   - [v1.0.0-WAVE5-QA] (2026-12-05): Khởi tạo bộ kiểm thử nghiệm thu Wave 5.
 * ============================================================================
 */

const assert = require('assert');
const crypto = require('crypto');
const prisma = require('../../lib/prisma');
const sysAccess = require('../../lib/sysAccess');
const {
  buildMemberSearchScopeWhere,
  canEditMemberRecord,
  resolveMfoSeedContext,
  canBypassGate1ForBranch,
  resolveEffectiveOwner,
  appointMemberOffice,
  grantProfileAuthority,
} = require('../../modules/governance');
const {
  createProvisionalTree,
  upsertProvisionalTreeNodes,
  submitProvisionalTreeGate1,
} = require('../../modules/mfo/provisional-tree.service');
const {
  verifyProvisionalTreeGate1,
  attachAnchorToProvisionalTree,
  commitProvisionalTreeGate2,
} = require('../../modules/mfo/provisional-tree.gate.service');

async function runWave5AcceptanceTests() {
  console.log('=== BẮT ĐẦU KIỂM THỬ NGHIỆM THU WAVE 5 (QA-E2E-01 -> QA-E2E-06) ===');
  const cid = crypto.randomUUID();
  const suffix = Date.now().toString().slice(-6);

  // 1. Setup dữ liệu cô lập cho test suite
  const tenant = await prisma.tenants.create({
    data: {
      name: `Họ Nguyễn Test Wave 5 ${suffix}`,
      slug: `w5${suffix}`.slice(0, 10),
      status: 'HOAT_DONG',
    },
  });

  const makeUser = (idx) =>
    prisma.users.create({
      data: {
        name: `User W5 ${idx} ${suffix}`,
        email: `w5_u${idx}_${suffix}@test.local`,
        password: 'hashed_password_placeholder',
        role: 'USER',
        status: 'DA_DUYET',
        tenant_id: tenant.id,
      },
    });

  return prisma.runWithTenantContext({ tenantId: tenant.id }, async () => {
  const [uClanHead, uBranchHead, uMx, uEu] = await Promise.all([
    makeUser(1),
    makeUser(2),
    makeUser(3),
    makeUser(4),
  ]);

  const branch1 = await prisma.branches.create({
    data: { tenant_id: tenant.id, name: 'Chi 1', status: 'MERGED' },
  });
  const branch2 = await prisma.branches.create({
    data: { tenant_id: tenant.id, name: 'Chi 2', status: 'MERGED' },
  });

  const mAncestor = await prisma.members.create({
    data: {
      tenant_id: tenant.id,
      branch_id: branch1.id,
      full_name: 'Thủy Tổ Họ Nguyễn',
      gender: 'NAM',
      generation: 1,
      status: 'CHINH_THUC',
    },
  });

  const mEpChi2 = await prisma.members.create({
    data: {
      tenant_id: tenant.id,
      branch_id: branch2.id,
      full_name: 'Cụ Tổ Chi 2 (EP)',
      gender: 'NAM',
      generation: 2,
      status: 'CHINH_THUC',
    },
  });

  const mOtherBranch = await prisma.members.create({
    data: {
      tenant_id: tenant.id,
      branch_id: branch2.id,
      full_name: 'Thành viên Chi 2 ngoài phạm vi EU',
      gender: 'NAM',
      generation: 4,
      status: 'CHINH_THUC',
    },
  });

  const linkMember = async (user, branchId, fullName, epId = null) => {
    const m = await prisma.members.create({
      data: {
        tenant_id: tenant.id,
        branch_id: branchId,
        full_name: fullName,
        gender: 'NAM',
        generation: 3,
        status: 'CHINH_THUC',
      },
    });
    await prisma.user_member_links.create({
      data: {
        tenant_id: tenant.id,
        user_id: user.id,
        member_id: m.id,
        approved_ep_member_id: epId,
        status: 'DA_DUYET',
      },
    });
    return m;
  };

  const mClanHead = await linkMember(uClanHead, branch1.id, 'Trưởng Họ Nguyễn');
  const mBranchHead = await linkMember(uBranchHead, branch1.id, 'Trưởng Chi 1');
  const mMx = await linkMember(uMx, branch2.id, 'Anh Trần Văn X (MX)');
  const mEu = await linkMember(uEu, branch2.id, 'Bác Nguyễn Văn A (EU)', mEpChi2.id);

  // Bổ nhiệm chức danh SSOT
  await prisma.member_offices.create({
    data: {
      tenant_id: tenant.id,
      member_id: mClanHead.id,
      office: 'TRUONG_HO',
      status: 'HIEU_LUC',
      valid_from: new Date('2025-01-01'),
    },
  });

  await appointMemberOffice(
    tenant.id,
    uClanHead.id,
    { member_id: mBranchHead.id, office: 'TRUONG_CHI', branch_id: branch1.id },
    cid
  );

  // --------------------------------------------------------------------------
  // QA-E2E-01: Khóa phạm vi tìm kiếm & sửa của EU (AllowedScope)
  // --------------------------------------------------------------------------
  const scopeWhere = await buildMemberSearchScopeWhere(tenant.id, uEu.id);
  const visibleMembers = await prisma.members.findMany({ where: scopeWhere });
  const visibleIds = new Set(visibleMembers.map((m) => m.id));
  assert(visibleIds.has(mEu.id), 'QA-E2E-01: EU phải thấy chính mình');
  assert(visibleIds.has(mEpChi2.id), 'QA-E2E-01: EU phải thấy EP được duyệt');
  assert(!visibleIds.has(mOtherBranch.id), 'QA-E2E-01: EU không được thấy thành viên ngoài phạm vi');

  const editEpCheck = await canEditMemberRecord(tenant.id, uEu.id, mEpChi2.id);
  assert.strictEqual(editEpCheck.allowed, false, 'QA-E2E-01: Cấm EU sửa bản ghi gốc của EP');
  console.log('✓ PASS QA-E2E-01');

  // --------------------------------------------------------------------------
  // QA-E2E-02: Khai báo Chi dài 9 đời cuốn chiếu (ANCHORED_SUBTREE + MX Source)
  // --------------------------------------------------------------------------
  const subtreeGrant = await grantProfileAuthority(
    tenant.id,
    uClanHead.id,
    {
      scope: 'SUBTREE_EXPAND',
      target_member_id: mEpChi2.id,
      grantee_member_id: mMx.id,
      grantee_user_id: uMx.id,
      source_title: 'Gia phả cổ Chi 2 (9 đời)',
    },
    { correlationId: cid }
  );
  assert(subtreeGrant.default_source_id, 'QA-E2E-02: Grant SUBTREE_EXPAND phải tự sinh Source DELEGATED_INFORMANT');

  const mxSeed = await resolveMfoSeedContext(tenant.id, uMx.id);
  assert.strictEqual(mxSeed.mode, 'ANCHORED_SUBTREE', 'QA-E2E-02: Seed mode của MX phải là ANCHORED_SUBTREE');
  assert.strictEqual(mxSeed.bypass_gate1, false, 'QA-E2E-02: MX không được Bypass Gate 1');
  console.log('✓ PASS QA-E2E-02');

  // --------------------------------------------------------------------------
  // QA-E2E-03 & QA-E2E-04: Đa cụm UN_EP, Đa hôn 1-N, Anti-Circular Hint & MERGED
  // --------------------------------------------------------------------------
  await grantProfileAuthority(
    tenant.id,
    uClanHead.id,
    {
      scope: 'UNANCHORED_5L',
      grantee_member_id: mMx.id,
      grantee_user_id: uMx.id,
      quota: null, // Không giới hạn số cụm cho dòng họ đứt đoạn
    },
    { correlationId: cid }
  );

  const clusterA = await createProvisionalTree(tenant.id, uMx.id, { title: 'Cụm A (Đời 5-7)' }, cid);
  const clusterB = await createProvisionalTree(tenant.id, uMx.id, { title: 'Cụm B (Đời 8-10 - Đa hôn)' }, cid);

  const rootAId = crypto.randomUUID();
  const nodesA = await upsertProvisionalTreeNodes(tenant.id, uMx.id, clusterA.id, [
    { id: rootAId, full_name: 'Cụ Tổ Cụm A', gender: 'NAM', relative_generation: 0 },
    { full_name: 'Con Cụm A', gender: 'NAM', relative_generation: 1, parent_node_id: rootAId },
  ]);
  await submitProvisionalTreeGate1(tenant.id, uMx.id, clusterA.id, cid);
  const verifiedA = await verifyProvisionalTreeGate1(tenant.id, uBranchHead.id, clusterA.id, {}, cid);
  assert.strictEqual(verifiedA.status, 'VERIFIED_CLUSTER', 'QA-E2E-03: Cửa 1 lưu kho VERIFIED_CLUSTER');

  const rootBId = crypto.randomUUID();
  await upsertProvisionalTreeNodes(tenant.id, uMx.id, clusterB.id, [
    {
      id: rootBId,
      full_name: 'Cụ Tổ Cụm B',
      gender: 'NAM',
      relative_generation: 0,
      hint_provisional_node_id: nodesA[1].id, // Cụm B gợi ý nối vào Cụm A
    },
    { full_name: 'Bà Cả Cụm B', gender: 'NU', relative_generation: 0, spouse_of_node_id: rootBId },
    { full_name: 'Bà Hai Cụm B', gender: 'NU', relative_generation: 0, spouse_of_node_id: rootBId },
  ]);
  await submitProvisionalTreeGate1(tenant.id, uMx.id, clusterB.id, cid);
  await verifyProvisionalTreeGate1(tenant.id, uBranchHead.id, clusterB.id, {}, cid);

  // Thử tạo vòng lặp ngược Cụm A -> Cụm B (phải bị chặn CIRCULAR_CLUSTER_HINT)
  let circularBlocked = false;
  try {
    await upsertProvisionalTreeNodes(tenant.id, uMx.id, clusterA.id, [
      {
        id: rootAId,
        full_name: 'Cụ Tổ Cụm A',
        gender: 'NAM',
        relative_generation: 0,
        hint_provisional_node_id: rootBId,
      },
    ]);
  } catch (err) {
    circularBlocked = err.code === 'CIRCULAR_CLUSTER_HINT';
  }
  assert.strictEqual(circularBlocked, true, 'QA-E2E-04: Phải chặn vòng lặp gợi ý giữa các cụm dự bị');

  // Gắn điểm neo Solid Box cho Cụm A & Duyệt Cửa 2
  await attachAnchorToProvisionalTree(
    tenant.id,
    uBranchHead.id,
    clusterA.id,
    { resolved_anchor_member_id: mAncestor.id },
    cid
  );
  const gate2Res = await commitProvisionalTreeGate2(
    tenant.id,
    uClanHead.id,
    clusterA.id,
    { review_note: 'Xác thực văn bia, hợp nhất Cụm A vào Cây Chính.' },
    cid
  );
  assert.strictEqual(gate2Res.tree.status, 'MERGED', 'QA-E2E-04: Cụm A chuyển sang MERGED');
  const auditNodes = await prisma.provisional_tree_nodes.findMany({ where: { tree_id: clusterA.id } });
  assert(auditNodes.every((n) => n.materialized_member_id && n.merged_at), 'QA-E2E-04: Giữ nguyên nodes kèm merged_at');
  console.log('✓ PASS QA-E2E-03 & QA-E2E-04');

  // --------------------------------------------------------------------------
  // QA-E2E-05: Trưởng chi khai báo chi của mình (Bypass Gate 1)
  // --------------------------------------------------------------------------
  const branchHeadSeed = await resolveMfoSeedContext(tenant.id, uBranchHead.id);
  assert.strictEqual(branchHeadSeed.mode, 'ANCHORED_SUBTREE', 'QA-E2E-05: Seed mode Trưởng chi là ANCHORED_SUBTREE');
  assert.strictEqual(branchHeadSeed.bypass_gate1, true, 'QA-E2E-05: Trưởng chi được Bypass Gate 1');
  const canBypass = await canBypassGate1ForBranch(tenant.id, uBranchHead.id, branch1.id);
  assert.strictEqual(canBypass, true, 'QA-E2E-05: Trưởng chi 1 bypass hợp lệ cho Chi 1');
  console.log('✓ PASS QA-E2E-05');

  // --------------------------------------------------------------------------
  // QA-E2E-06: Kế thừa quyền khi người tạo qua đời (is_alive = false)
  // --------------------------------------------------------------------------
  const mCreatedByDeceased = await prisma.members.create({
    data: {
      tenant_id: tenant.id,
      branch_id: branch1.id,
      full_name: 'Hậu duệ do người đã khuất lập',
      gender: 'NAM',
      generation: 4,
      status: 'CHINH_THUC',
      created_by_member_id: mEu.id,
    },
  });

  await prisma.members.update({
    where: { id: mEu.id },
    data: { is_alive: false },
  });

  const effectiveOwner = await resolveEffectiveOwner(mCreatedByDeceased.id, tenant.id);
  assert.strictEqual(effectiveOwner?.isFallback, true, 'QA-E2E-06: Phải kích hoạt fallback khi người tạo qua đời');
  assert.strictEqual(effectiveOwner?.effectiveMemberId, mBranchHead.id, 'QA-E2E-06: Kế thừa về Trưởng Chi 1 đương nhiệm');
  console.log('✓ PASS QA-E2E-06');

  console.log('=== TOÀN BỘ 6 KỊCH BẢN QA-E2E-01 -> QA-E2E-06 ĐẠT 100% ===');

  // Dọn dẹp dữ liệu test cô lập để không tồn đọng trên môi trường phát triển
  await prisma.basePrisma.evidence_links.deleteMany({ where: { tenant_id: tenant.id } });
  await prisma.basePrisma.parentages.deleteMany({ where: { tenant_id: tenant.id } });
  await prisma.basePrisma.citations.deleteMany({ where: { tenant_id: tenant.id } });
  await prisma.basePrisma.sources.deleteMany({ where: { tenant_id: tenant.id } });
  await prisma.basePrisma.provisional_tree_nodes.deleteMany({ where: { tenant_id: tenant.id } });
  await prisma.basePrisma.provisional_trees.deleteMany({ where: { tenant_id: tenant.id } });
  await prisma.basePrisma.profile_edit_grants.deleteMany({ where: { tenant_id: tenant.id } });
  await prisma.basePrisma.member_offices.deleteMany({ where: { tenant_id: tenant.id } });
  await prisma.basePrisma.user_member_links.deleteMany({ where: { tenant_id: tenant.id } });
  await prisma.basePrisma.marriages.deleteMany({ where: { tenant_id: tenant.id } });
  await prisma.basePrisma.members.deleteMany({ where: { tenant_id: tenant.id } });
  await prisma.basePrisma.branches.deleteMany({ where: { tenant_id: tenant.id } });
  await prisma.basePrisma.users.deleteMany({ where: { tenant_id: tenant.id } });
  await prisma.basePrisma.audit_logs.deleteMany({ where: { tenant_id: tenant.id } });
  await prisma.basePrisma.tenants.deleteMany({ where: { id: tenant.id } });
  console.log('✓ Đã tự động dọn sạch dữ liệu test tenant (cleanupTestTenantData).');

  });
}

const runWithSystemBypass = (fn) => {
  if (typeof prisma.allowUnscoped === 'function') return prisma.allowUnscoped(fn);
  if (typeof prisma.runUnscoped === 'function') return prisma.runUnscoped(fn);
  if (typeof prisma.runWithContext === 'function') return prisma.runWithContext({ isSystemAdmin: true }, fn);
  return fn();
};
runWithSystemBypass(() => runWave5AcceptanceTests())
  .catch((err) => {
    console.error('QA-E2E FAILED:', err);
    process.exit(1);
  })
  .finally(async () => {
    if (prisma.basePrisma?.$disconnect) await prisma.basePrisma.$disconnect();
  });
