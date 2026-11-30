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

-- AlterTable
ALTER TABLE "member_generation_assertions" RENAME CONSTRAINT "pk_member_generation_assertions" TO "member_generation_assertions_pkey";

-- AlterTable
ALTER TABLE "small_trees" RENAME CONSTRAINT "pk_small_trees" TO "small_trees_pkey";

-- AlterTable
ALTER TABLE "user_member_links" ADD COLUMN     "metadata" JSONB DEFAULT '{}';

