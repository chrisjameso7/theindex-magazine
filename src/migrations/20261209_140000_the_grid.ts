import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// The Grid: daily film puzzle tables. Plain tables (not Payload collections) so
// answer counting stays a single cheap query on the Worker.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql.raw(`CREATE TABLE IF NOT EXISTS "lumiere_index"."grid_films" (
  "id" text PRIMARY KEY,
  "title" text NOT NULL,
  "year" integer NOT NULL,
  "pop" integer NOT NULL DEFAULT 0,
  "enwiki" text,
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "lumiere_index"."grid_puzzles" (
  "day" date PRIMARY KEY,
  "rows" jsonb NOT NULL,
  "cols" jsonb NOT NULL,
  "cells" jsonb NOT NULL,
  "status" text NOT NULL DEFAULT 'live' CHECK ("status" IN ('live', 'skipped')),
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "lumiere_index"."grid_picks" (
  "day" date NOT NULL,
  "cell" smallint NOT NULL CHECK ("cell" BETWEEN 0 AND 8),
  "film_id" text NOT NULL,
  "n" integer NOT NULL DEFAULT 0,
  PRIMARY KEY ("day", "cell", "film_id")
);
CREATE TABLE IF NOT EXISTS "lumiere_index"."grid_days" (
  "day" date PRIMARY KEY,
  "starts" integer NOT NULL DEFAULT 0,
  "finishes" integer NOT NULL DEFAULT 0,
  "shares" integer NOT NULL DEFAULT 0,
  "correct_total" integer NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS "lumiere_index"."grid_players" (
  "pid" uuid PRIMARY KEY,
  "first_day" date NOT NULL,
  "last_day" date NOT NULL,
  "days" integer NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS "lumiere_index"."grid_plays" (
  "pid" uuid NOT NULL,
  "day" date NOT NULL,
  PRIMARY KEY ("pid", "day")
);
CREATE TABLE IF NOT EXISTS "lumiere_index"."grid_meta" (
  "key" text PRIMARY KEY,
  "value" text NOT NULL,
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['grid_films','grid_puzzles','grid_picks','grid_days','grid_players','grid_plays','grid_meta'] LOOP
    EXECUTE format('ALTER TABLE lumiere_index.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON lumiere_index.%I FROM PUBLIC', t);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON lumiere_index.%I FROM anon', t); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON lumiere_index.%I FROM authenticated', t); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lumiere_runtime') THEN EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON lumiere_index.%I TO lumiere_runtime', t); END IF;
  END LOOP;
END $$;
`))
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql.raw(`DROP TABLE IF EXISTS "lumiere_index"."grid_meta", "lumiere_index"."grid_plays", "lumiere_index"."grid_players", "lumiere_index"."grid_days", "lumiere_index"."grid_picks", "lumiere_index"."grid_puzzles", "lumiere_index"."grid_films";`))
}
