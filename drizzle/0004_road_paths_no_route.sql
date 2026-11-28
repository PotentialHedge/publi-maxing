ALTER TABLE "road_paths" ALTER COLUMN "polyline" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "road_paths" ALTER COLUMN "distance_m" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "road_paths" ALTER COLUMN "duration_s" DROP NOT NULL;