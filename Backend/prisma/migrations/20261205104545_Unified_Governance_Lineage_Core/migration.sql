-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "citext";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- CreateEnum
CREATE TYPE "provisional_tree_status" AS ENUM ('DRAFT', 'SUBMITTED_GATE1', 'VERIFIED_CLUSTER', 'READY_FOR_GATE2', 'MERGED', 'REJECTED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "member_office_code" ADD VALUE 'THU_QUY';
ALTER TYPE "member_office_code" ADD VALUE 'BIEN_SOAN';
ALTER TYPE "member_office_code" ADD VALUE 'QUAN_LY_TU_DUONG';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "profile_grant_scope" ADD VALUE 'SUBTREE_EXPAND';
ALTER TYPE "profile_grant_scope" ADD VALUE 'UNANCHORED_5L';
ALTER TYPE "profile_grant_scope" ADD VALUE 'FUND_MANAGE';
ALTER TYPE "profile_grant_scope" ADD VALUE 'ASSET_WORSHIP_MANAGE';
ALTER TYPE "profile_grant_scope" ADD VALUE 'EVENT_MANAGE';

-- DropIndex
DROP INDEX "member_offices_branch_id_idx";

-- DropIndex
DROP INDEX "member_offices_member_id_idx";

-- DropIndex
DROP INDEX "member_offices_tenant_id_idx";

-- DropIndex
DROP INDEX "idx_peg_grantee_user";

-- DropIndex
DROP INDEX "profile_edit_grants_grantee_member_id_idx";

-- DropIndex
DROP INDEX "profile_edit_grants_tenant_id_idx";

-- AlterTable
ALTER TABLE "profile_edit_grants" ADD COLUMN     "default_source_id" VARCHAR(36),
ADD COLUMN     "quota" INTEGER DEFAULT 1,
ADD COLUMN     "used_count" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "target_member_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "user_member_links" ADD COLUMN     "approved_ep_member_id" VARCHAR(36);

-- CreateTable
CREATE TABLE "provisional_trees" (
    "id" VARCHAR(36) NOT NULL DEFAULT (gen_random_uuid())::text,
    "tenant_id" VARCHAR(36) NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "created_by_user_id" VARCHAR(36) NOT NULL,
    "created_by_member_id" VARCHAR(36),
    "grant_id" VARCHAR(36),
    "source_id" VARCHAR(36),
    "status" "provisional_tree_status" NOT NULL DEFAULT 'DRAFT',
    "proposed_anchor_member_id" VARCHAR(36),
    "proposed_anchor_relation" VARCHAR(30),
    "resolved_anchor_member_id" VARCHAR(36),
    "merged_into_branch_id" VARCHAR(36),
    "merged_at" TIMESTAMPTZ(6),
    "merged_by" VARCHAR(36),
    "reviewed_by" VARCHAR(36),
    "reviewed_at" TIMESTAMPTZ(6),
    "review_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "provisional_trees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provisional_tree_nodes" (
    "id" VARCHAR(36) NOT NULL DEFAULT (gen_random_uuid())::text,
    "tenant_id" VARCHAR(36) NOT NULL,
    "tree_id" VARCHAR(36) NOT NULL,
    "full_name" VARCHAR(255) NOT NULL,
    "alias" VARCHAR(255),
    "gender" "members_gender" NOT NULL,
    "relative_generation" INTEGER NOT NULL,
    "birth_year" INTEGER,
    "death_year" INTEGER,
    "is_alive" BOOLEAN NOT NULL DEFAULT true,
    "note" VARCHAR(500),
    "parent_node_id" VARCHAR(36),
    "spouse_of_node_id" VARCHAR(36),
    "spouse_order" INTEGER DEFAULT 1,
    "child_type" "members_child_type" DEFAULT 'CON_DE',
    "hint_main_member_id" VARCHAR(36),
    "hint_provisional_node_id" VARCHAR(36),
    "materialized_member_id" VARCHAR(36),
    "merged_at" TIMESTAMPTZ(6),

    CONSTRAINT "provisional_tree_nodes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_pt_tenant_status_created" ON "provisional_trees"("tenant_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "idx_pt_tenant_creator_member" ON "provisional_trees"("tenant_id", "created_by_member_id");

-- CreateIndex
CREATE UNIQUE INDEX "provisional_trees_tenant_id_code_key" ON "provisional_trees"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "idx_ptn_tenant_tree" ON "provisional_tree_nodes"("tenant_id", "tree_id");

-- CreateIndex
CREATE INDEX "idx_ptn_tenant_name_tree" ON "provisional_tree_nodes"("tenant_id", "full_name", "tree_id");

-- CreateIndex
CREATE INDEX "idx_ptn_hint_main" ON "provisional_tree_nodes"("hint_main_member_id");

-- CreateIndex
CREATE INDEX "idx_ptn_hint_prov" ON "provisional_tree_nodes"("hint_provisional_node_id");

-- CreateIndex
CREATE INDEX "idx_mo_tenant_member_status" ON "member_offices"("tenant_id", "member_id", "status");

-- CreateIndex
CREATE INDEX "idx_mo_tenant_branch_office_status" ON "member_offices"("tenant_id", "branch_id", "office", "status");

-- CreateIndex
CREATE INDEX "idx_mo_deleted_at" ON "member_offices"("deleted_at");

-- CreateIndex
CREATE INDEX "idx_members_tenant_creator_member" ON "members"("tenant_id", "created_by_member_id", "deleted_at");

-- CreateIndex
CREATE INDEX "idx_peg_tenant_grantee_member" ON "profile_edit_grants"("tenant_id", "grantee_member_id", "status");

-- CreateIndex
CREATE INDEX "idx_peg_tenant_grantee_user" ON "profile_edit_grants"("tenant_id", "grantee_user_id", "status");

-- CreateIndex
CREATE INDEX "idx_peg_target_branch" ON "profile_edit_grants"("target_branch_id");

-- CreateIndex
CREATE INDEX "idx_peg_default_source" ON "profile_edit_grants"("default_source_id");

-- CreateIndex
CREATE INDEX "idx_uml_tenant_approved_ep" ON "user_member_links"("tenant_id", "approved_ep_member_id");

-- AddForeignKey
ALTER TABLE "profile_edit_grants" ADD CONSTRAINT "fk_peg_tenant" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_edit_grants" ADD CONSTRAINT "fk_peg_target_member" FOREIGN KEY ("target_member_id") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_edit_grants" ADD CONSTRAINT "fk_peg_target_branch" FOREIGN KEY ("target_branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_edit_grants" ADD CONSTRAINT "fk_peg_grantor_member" FOREIGN KEY ("grantor_member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_edit_grants" ADD CONSTRAINT "fk_peg_grantee_member" FOREIGN KEY ("grantee_member_id") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_edit_grants" ADD CONSTRAINT "fk_peg_grantee_user" FOREIGN KEY ("grantee_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_edit_grants" ADD CONSTRAINT "fk_peg_approver" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_edit_grants" ADD CONSTRAINT "fk_peg_default_source" FOREIGN KEY ("default_source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_offices" ADD CONSTRAINT "fk_mo_tenant" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_offices" ADD CONSTRAINT "fk_mo_member" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_offices" ADD CONSTRAINT "fk_mo_branch" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_offices" ADD CONSTRAINT "fk_mo_appointer" FOREIGN KEY ("appointed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_member_links" ADD CONSTRAINT "fk_uml_approved_ep" FOREIGN KEY ("approved_ep_member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_trees" ADD CONSTRAINT "fk_pt_tenant" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_trees" ADD CONSTRAINT "fk_pt_creator_user" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_trees" ADD CONSTRAINT "fk_pt_creator_member" FOREIGN KEY ("created_by_member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_trees" ADD CONSTRAINT "fk_pt_grant" FOREIGN KEY ("grant_id") REFERENCES "profile_edit_grants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_trees" ADD CONSTRAINT "fk_pt_source" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_trees" ADD CONSTRAINT "fk_pt_proposed_anchor" FOREIGN KEY ("proposed_anchor_member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_trees" ADD CONSTRAINT "fk_pt_resolved_anchor" FOREIGN KEY ("resolved_anchor_member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_trees" ADD CONSTRAINT "fk_pt_merged_branch" FOREIGN KEY ("merged_into_branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_trees" ADD CONSTRAINT "fk_pt_reviewer" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_trees" ADD CONSTRAINT "fk_pt_merger" FOREIGN KEY ("merged_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_tree_nodes" ADD CONSTRAINT "fk_ptn_tree" FOREIGN KEY ("tree_id") REFERENCES "provisional_trees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_tree_nodes" ADD CONSTRAINT "fk_ptn_parent_node" FOREIGN KEY ("parent_node_id") REFERENCES "provisional_tree_nodes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_tree_nodes" ADD CONSTRAINT "fk_ptn_spouse_node" FOREIGN KEY ("spouse_of_node_id") REFERENCES "provisional_tree_nodes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_tree_nodes" ADD CONSTRAINT "fk_ptn_hint_main" FOREIGN KEY ("hint_main_member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_tree_nodes" ADD CONSTRAINT "fk_ptn_hint_prov" FOREIGN KEY ("hint_provisional_node_id") REFERENCES "provisional_tree_nodes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provisional_tree_nodes" ADD CONSTRAINT "fk_ptn_materialized" FOREIGN KEY ("materialized_member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "profile_edit_grants_target_member_id_idx" RENAME TO "idx_peg_target_member";

