CREATE TABLE "consents" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "consents_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"rider_id" text NOT NULL,
	"version" integer NOT NULL,
	"is_public" boolean NOT NULL,
	"resync" boolean NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_runs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "import_runs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"rider_id" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"rides_seen" integer,
	"rides_new" integer,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "pb_tokens" (
	"rider_id" text PRIMARY KEY NOT NULL,
	"token_enc" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"invalid_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "riders" (
	"id" text PRIMARY KEY NOT NULL,
	"pb_user_id" text NOT NULL,
	"phone_hash" text NOT NULL,
	"nickname" text NOT NULL,
	"is_public" boolean DEFAULT false NOT NULL,
	"show_on_routes" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_import_at" timestamp with time zone,
	CONSTRAINT "riders_pb_user_id_unique" UNIQUE("pb_user_id")
);
--> statement-breakpoint
CREATE TABLE "rides" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "rides_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"rider_id" text NOT NULL,
	"pb_ride_id" text NOT NULL,
	"start_station_id" text,
	"end_station_id" text,
	"start_station_name" text NOT NULL,
	"end_station_name" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone NOT NULL,
	"duration_s" integer NOT NULL,
	"vehicle_type" smallint,
	"distance_m" integer,
	"implausible" boolean DEFAULT false NOT NULL,
	"raw" jsonb NOT NULL,
	CONSTRAINT "rides_pb_ride_id_unique" UNIQUE("pb_ride_id")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id_hash" text PRIMARY KEY NOT NULL,
	"rider_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stations" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"lat" double precision NOT NULL,
	"lon" double precision NOT NULL,
	"region_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_rider_id_riders_id_fk" FOREIGN KEY ("rider_id") REFERENCES "public"."riders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_runs" ADD CONSTRAINT "import_runs_rider_id_riders_id_fk" FOREIGN KEY ("rider_id") REFERENCES "public"."riders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pb_tokens" ADD CONSTRAINT "pb_tokens_rider_id_riders_id_fk" FOREIGN KEY ("rider_id") REFERENCES "public"."riders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rides" ADD CONSTRAINT "rides_rider_id_riders_id_fk" FOREIGN KEY ("rider_id") REFERENCES "public"."riders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_rider_id_riders_id_fk" FOREIGN KEY ("rider_id") REFERENCES "public"."riders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consents_rider" ON "consents" USING btree ("rider_id");--> statement-breakpoint
CREATE INDEX "import_runs_rider" ON "import_runs" USING btree ("rider_id");--> statement-breakpoint
CREATE UNIQUE INDEX "riders_nickname_lower" ON "riders" USING btree (lower("nickname"));--> statement-breakpoint
CREATE INDEX "rides_started" ON "rides" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "rides_rider_started" ON "rides" USING btree ("rider_id","started_at");--> statement-breakpoint
CREATE INDEX "rides_route" ON "rides" USING btree ("start_station_id","end_station_id","duration_s");--> statement-breakpoint
CREATE INDEX "sessions_rider" ON "sessions" USING btree ("rider_id");--> statement-breakpoint
CREATE INDEX "stations_name" ON "stations" USING btree ("name");--> statement-breakpoint
CREATE INDEX "stations_region" ON "stations" USING btree ("region_id");