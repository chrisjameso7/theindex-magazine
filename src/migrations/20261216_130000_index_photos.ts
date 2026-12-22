import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Photo columns for The Index. The daily job also adds these if missing.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql.raw(`ALTER TABLE "lumiere_index"."idx_people"
    ADD COLUMN IF NOT EXISTS "image_url" text, ADD COLUMN IF NOT EXISTS "image_credit" text,
    ADD COLUMN IF NOT EXISTS "image_page" text, ADD COLUMN IF NOT EXISTS "image_checked_at" timestamptz;`))
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql.raw(`ALTER TABLE "lumiere_index"."idx_people" DROP COLUMN IF EXISTS "image_url",
    DROP COLUMN IF EXISTS "image_credit", DROP COLUMN IF EXISTS "image_page", DROP COLUMN IF EXISTS "image_checked_at";`))
}
