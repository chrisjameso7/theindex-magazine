import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "lumiere_index"."enum_artists_scene" ADD VALUE IF NOT EXISTS 'rnb' BEFORE 'afrobeats';
  ALTER TYPE "lumiere_index"."enum_artists_scene" ADD VALUE IF NOT EXISTS 'country' BEFORE 'afrobeats';
  ALTER TYPE "lumiere_index"."enum_artists_scene" ADD VALUE IF NOT EXISTS 'alternative' BEFORE 'afrobeats';
  ALTER TYPE "lumiere_index"."enum_artists_scene" ADD VALUE IF NOT EXISTS 'latin' BEFORE 'afrobeats';
  ALTER TYPE "lumiere_index"."enum_artists_scene" ADD VALUE IF NOT EXISTS 'kpop' BEFORE 'afrobeats';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "lumiere_index"."artists" ALTER COLUMN "scene" SET DATA TYPE text;
  DROP TYPE "lumiere_index"."enum_artists_scene";
  CREATE TYPE "lumiere_index"."enum_artists_scene" AS ENUM('pop', 'afrobeats');
  ALTER TABLE "lumiere_index"."artists" ALTER COLUMN "scene" SET DATA TYPE "lumiere_index"."enum_artists_scene" USING "scene"::"lumiere_index"."enum_artists_scene";`)
}
