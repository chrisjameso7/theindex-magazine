import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// The Index: who's biggest each month (page views) plus fan votes. Plain tables.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql.raw(`CREATE TABLE IF NOT EXISTS "lumiere_index"."idx_people" (
  "kind" text NOT NULL CHECK ("kind" IN ('actors', 'music')),
  "qid" text NOT NULL,
  "name" text NOT NULL,
  "slug" text NOT NULL,
  "title" text NOT NULL,
  "links" integer NOT NULL DEFAULT 0,
  "active" boolean NOT NULL DEFAULT true,
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("kind", "qid"),
  UNIQUE ("kind", "slug")
);
CREATE TABLE IF NOT EXISTS "lumiere_index"."idx_views" (
  "qid" text NOT NULL,
  "day" date NOT NULL,
  "views" integer NOT NULL,
  PRIMARY KEY ("qid", "day")
);
CREATE TABLE IF NOT EXISTS "lumiere_index"."idx_month" (
  "month" text NOT NULL,
  "kind" text NOT NULL,
  "qid" text NOT NULL,
  "rank" integer NOT NULL,
  "views" integer NOT NULL,
  "days" integer NOT NULL,
  "prev_views" integer NOT NULL DEFAULT 0,
  "prev_days" integer NOT NULL DEFAULT 0,
  PRIMARY KEY ("month", "kind", "qid")
);
CREATE INDEX IF NOT EXISTS "idx_month_rank" ON "lumiere_index"."idx_month" ("month", "kind", "rank");
CREATE TABLE IF NOT EXISTS "lumiere_index"."idx_voters" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" text NOT NULL UNIQUE,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS "lumiere_index"."idx_logins" (
  "token_hash" text PRIMARY KEY,
  "email" text NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "used_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_logins_email" ON "lumiere_index"."idx_logins" ("email", "created_at");
CREATE TABLE IF NOT EXISTS "lumiere_index"."idx_votes" (
  "month" text NOT NULL,
  "kind" text NOT NULL,
  "voter_id" uuid NOT NULL,
  "qid" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("month", "kind", "voter_id", "qid")
);
CREATE INDEX IF NOT EXISTS "idx_votes_count" ON "lumiere_index"."idx_votes" ("month", "kind", "qid");
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['idx_people','idx_views','idx_month','idx_voters','idx_logins','idx_votes'] LOOP
    EXECUTE format('ALTER TABLE lumiere_index.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON lumiere_index.%I FROM PUBLIC', t);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON lumiere_index.%I FROM anon', t); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON lumiere_index.%I FROM authenticated', t); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lumiere_runtime') THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON lumiere_index.%I TO lumiere_runtime', t);
      EXECUTE format('DROP POLICY IF EXISTS runtime_all ON lumiere_index.%I', t);
      EXECUTE format('CREATE POLICY runtime_all ON lumiere_index.%I FOR ALL TO lumiere_runtime USING (true) WITH CHECK (true)', t);
    END IF;
  END LOOP;
END $$;
`))
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql.raw(`DROP TABLE IF EXISTS "lumiere_index"."idx_votes", "lumiere_index"."idx_logins", "lumiere_index"."idx_voters", "lumiere_index"."idx_month", "lumiere_index"."idx_views", "lumiere_index"."idx_people";`))
}
