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

-- DropForeignKey
ALTER TABLE "small_trees" DROP CONSTRAINT "fk_small_trees_creator_member";

-- DropForeignKey
ALTER TABLE "small_trees" DROP CONSTRAINT "fk_small_trees_owner_user";

-- DropForeignKey
ALTER TABLE "small_trees" DROP CONSTRAINT "fk_small_trees_root_member";

-- DropForeignKey
ALTER TABLE "small_trees" DROP CONSTRAINT "fk_small_trees_tenant";

-- DropTable
DROP TABLE "small_trees";

-- DropEnum
DROP TYPE "small_tree_status";

