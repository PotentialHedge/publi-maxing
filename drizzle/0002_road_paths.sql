CREATE TABLE "road_paths" (
	"from_id" text NOT NULL,
	"to_id" text NOT NULL,
	"polyline" text NOT NULL,
	"distance_m" integer NOT NULL,
	"duration_s" integer NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "road_paths_pair" ON "road_paths" USING btree ("from_id","to_id");