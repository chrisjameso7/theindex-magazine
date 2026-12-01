import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "lumiere_index"."enum_artists_scene" AS ENUM('pop', 'afrobeats');
  CREATE TYPE "lumiere_index"."enum_artists_status" AS ENUM('active', 'suggested', 'retired');
  CREATE TABLE "lumiere_index"."artists" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"scene" "lumiere_index"."enum_artists_scene" NOT NULL,
  	"status" "lumiere_index"."enum_artists_status" DEFAULT 'suggested' NOT NULL,
  	"youtube_channel_id" varchar,
  	"wikipedia_title" varchar,
  	"lastfm_name" varchar,
  	"photo_id" integer,
  	"suggested_by_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "lumiere_index"."artist_snapshots" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"artist_id" integer NOT NULL,
  	"taken_on" timestamp(3) with time zone NOT NULL,
  	"yt_views" numeric,
  	"yt_subs" numeric,
  	"wiki_views7d" numeric,
  	"lastfm_listeners" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "lumiere_index"."players" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"email" varchar NOT NULL,
  	"handle" varchar NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "lumiere_index"."player_logins" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"email" varchar NOT NULL,
  	"token_hash" varchar NOT NULL,
  	"expires_at" timestamp(3) with time zone NOT NULL,
  	"used_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "lumiere_index"."picks_choices" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"artist_id" integer NOT NULL,
  	"size_percentile" numeric,
  	"bonus" numeric,
  	"points" numeric
  );
  
  CREATE TABLE "lumiere_index"."picks" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"player_id" integer NOT NULL,
  	"week" timestamp(3) with time zone NOT NULL,
  	"points" numeric DEFAULT 0,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "lumiere_index"."index_page" ALTER COLUMN "rules" SET DEFAULT 'Nobody already famous. If they’ve headlined arenas, won a major award or already have a mainstream following, they’re too big for this list.
  Growth over size. We build the shortlist from public numbers like streams, views, followers and search interest, and we look at how fast someone is rising, not how big they already are.
  Editors set the order, and can move anyone five places at most from where the numbers put them.
  Nobody pays to be here, and we don’t list friends or anyone we work with.';
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" ADD COLUMN "artists_id" integer;
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" ADD COLUMN "artist_snapshots_id" integer;
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" ADD COLUMN "players_id" integer;
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" ADD COLUMN "player_logins_id" integer;
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" ADD COLUMN "picks_id" integer;
  ALTER TABLE "lumiere_index"."artists" ADD CONSTRAINT "artists_photo_id_media_id_fk" FOREIGN KEY ("photo_id") REFERENCES "lumiere_index"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lumiere_index"."artists" ADD CONSTRAINT "artists_suggested_by_id_players_id_fk" FOREIGN KEY ("suggested_by_id") REFERENCES "lumiere_index"."players"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lumiere_index"."artist_snapshots" ADD CONSTRAINT "artist_snapshots_artist_id_artists_id_fk" FOREIGN KEY ("artist_id") REFERENCES "lumiere_index"."artists"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lumiere_index"."picks_choices" ADD CONSTRAINT "picks_choices_artist_id_artists_id_fk" FOREIGN KEY ("artist_id") REFERENCES "lumiere_index"."artists"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lumiere_index"."picks_choices" ADD CONSTRAINT "picks_choices_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "lumiere_index"."picks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "lumiere_index"."picks" ADD CONSTRAINT "picks_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "lumiere_index"."players"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "artists_slug_idx" ON "lumiere_index"."artists" USING btree ("slug");
  CREATE INDEX "artists_scene_idx" ON "lumiere_index"."artists" USING btree ("scene");
  CREATE INDEX "artists_status_idx" ON "lumiere_index"."artists" USING btree ("status");
  CREATE INDEX "artists_photo_idx" ON "lumiere_index"."artists" USING btree ("photo_id");
  CREATE INDEX "artists_suggested_by_idx" ON "lumiere_index"."artists" USING btree ("suggested_by_id");
  CREATE INDEX "artists_updated_at_idx" ON "lumiere_index"."artists" USING btree ("updated_at");
  CREATE INDEX "artists_created_at_idx" ON "lumiere_index"."artists" USING btree ("created_at");
  CREATE INDEX "artist_snapshots_artist_idx" ON "lumiere_index"."artist_snapshots" USING btree ("artist_id");
  CREATE INDEX "artist_snapshots_taken_on_idx" ON "lumiere_index"."artist_snapshots" USING btree ("taken_on");
  CREATE INDEX "artist_snapshots_updated_at_idx" ON "lumiere_index"."artist_snapshots" USING btree ("updated_at");
  CREATE INDEX "artist_snapshots_created_at_idx" ON "lumiere_index"."artist_snapshots" USING btree ("created_at");
  CREATE UNIQUE INDEX "artist_takenOn_idx" ON "lumiere_index"."artist_snapshots" USING btree ("artist_id","taken_on");
  CREATE UNIQUE INDEX "players_email_idx" ON "lumiere_index"."players" USING btree ("email");
  CREATE UNIQUE INDEX "players_handle_idx" ON "lumiere_index"."players" USING btree ("handle");
  CREATE INDEX "players_updated_at_idx" ON "lumiere_index"."players" USING btree ("updated_at");
  CREATE INDEX "players_created_at_idx" ON "lumiere_index"."players" USING btree ("created_at");
  CREATE INDEX "player_logins_email_idx" ON "lumiere_index"."player_logins" USING btree ("email");
  CREATE UNIQUE INDEX "player_logins_token_hash_idx" ON "lumiere_index"."player_logins" USING btree ("token_hash");
  CREATE INDEX "player_logins_updated_at_idx" ON "lumiere_index"."player_logins" USING btree ("updated_at");
  CREATE INDEX "player_logins_created_at_idx" ON "lumiere_index"."player_logins" USING btree ("created_at");
  CREATE INDEX "picks_choices_order_idx" ON "lumiere_index"."picks_choices" USING btree ("_order");
  CREATE INDEX "picks_choices_parent_id_idx" ON "lumiere_index"."picks_choices" USING btree ("_parent_id");
  CREATE INDEX "picks_choices_artist_idx" ON "lumiere_index"."picks_choices" USING btree ("artist_id");
  CREATE INDEX "picks_player_idx" ON "lumiere_index"."picks" USING btree ("player_id");
  CREATE INDEX "picks_week_idx" ON "lumiere_index"."picks" USING btree ("week");
  CREATE INDEX "picks_points_idx" ON "lumiere_index"."picks" USING btree ("points");
  CREATE INDEX "picks_updated_at_idx" ON "lumiere_index"."picks" USING btree ("updated_at");
  CREATE INDEX "picks_created_at_idx" ON "lumiere_index"."picks" USING btree ("created_at");
  CREATE UNIQUE INDEX "player_week_idx" ON "lumiere_index"."picks" USING btree ("player_id","week");
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_artists_fk" FOREIGN KEY ("artists_id") REFERENCES "lumiere_index"."artists"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_artist_snapshots_fk" FOREIGN KEY ("artist_snapshots_id") REFERENCES "lumiere_index"."artist_snapshots"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_players_fk" FOREIGN KEY ("players_id") REFERENCES "lumiere_index"."players"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_player_logins_fk" FOREIGN KEY ("player_logins_id") REFERENCES "lumiere_index"."player_logins"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_picks_fk" FOREIGN KEY ("picks_id") REFERENCES "lumiere_index"."picks"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_artists_id_idx" ON "lumiere_index"."payload_locked_documents_rels" USING btree ("artists_id");
  CREATE INDEX "payload_locked_documents_rels_artist_snapshots_id_idx" ON "lumiere_index"."payload_locked_documents_rels" USING btree ("artist_snapshots_id");
  CREATE INDEX "payload_locked_documents_rels_players_id_idx" ON "lumiere_index"."payload_locked_documents_rels" USING btree ("players_id");
  CREATE INDEX "payload_locked_documents_rels_player_logins_id_idx" ON "lumiere_index"."payload_locked_documents_rels" USING btree ("player_logins_id");
  CREATE INDEX "payload_locked_documents_rels_picks_id_idx" ON "lumiere_index"."payload_locked_documents_rels" USING btree ("picks_id");
  DO $$ DECLARE t text; BEGIN
    FOREACH t IN ARRAY ARRAY['artists','artist_snapshots','players','player_logins','picks','picks_choices'] LOOP
      EXECUTE format('ALTER TABLE lumiere_index.%I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('REVOKE ALL ON lumiere_index.%I FROM PUBLIC', t);
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON lumiere_index.%I FROM anon', t); END IF;
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON lumiere_index.%I FROM authenticated', t); END IF;
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lumiere_runtime') THEN EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON lumiere_index.%I TO lumiere_runtime', t); END IF;
    END LOOP;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lumiere_runtime') THEN
      GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA lumiere_index TO lumiere_runtime;
    END IF;
  END $$;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "lumiere_index"."artists" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "lumiere_index"."artist_snapshots" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "lumiere_index"."players" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "lumiere_index"."player_logins" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "lumiere_index"."picks_choices" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "lumiere_index"."picks" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "lumiere_index"."artists" CASCADE;
  DROP TABLE "lumiere_index"."artist_snapshots" CASCADE;
  DROP TABLE "lumiere_index"."players" CASCADE;
  DROP TABLE "lumiere_index"."player_logins" CASCADE;
  DROP TABLE "lumiere_index"."picks_choices" CASCADE;
  DROP TABLE "lumiere_index"."picks" CASCADE;
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_artists_fk";
  
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_artist_snapshots_fk";
  
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_players_fk";
  
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_player_logins_fk";
  
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_picks_fk";
  
  DROP INDEX "lumiere_index"."payload_locked_documents_rels_artists_id_idx";
  DROP INDEX "lumiere_index"."payload_locked_documents_rels_artist_snapshots_id_idx";
  DROP INDEX "lumiere_index"."payload_locked_documents_rels_players_id_idx";
  DROP INDEX "lumiere_index"."payload_locked_documents_rels_player_logins_id_idx";
  DROP INDEX "lumiere_index"."payload_locked_documents_rels_picks_id_idx";
  ALTER TABLE "lumiere_index"."index_page" ALTER COLUMN "rules" SET DEFAULT 'Nobody already famous. If they’ve headlined arenas, won a major award or already have a mainstream following, they’re too big for this list.
  Growth over size. We build the shortlist from public numbers like streams, views, followers and search interest, and we look at how fast someone is rising, not how big they already are.
  Editors set the order, and can move anyone five places at most from where the numbers put them.
  Nobody pays to be here, and we don’t list friends or anyone we work with.
  A new list comes out every Thursday.';
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" DROP COLUMN "artists_id";
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" DROP COLUMN "artist_snapshots_id";
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" DROP COLUMN "players_id";
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" DROP COLUMN "player_logins_id";
  ALTER TABLE "lumiere_index"."payload_locked_documents_rels" DROP COLUMN "picks_id";
  DROP TYPE "lumiere_index"."enum_artists_scene";
  DROP TYPE "lumiere_index"."enum_artists_status";`)
}
