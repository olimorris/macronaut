CREATE TABLE `invites` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`token_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`cancelled_at` integer,
	CONSTRAINT "invites_one_ending" CHECK("invites"."used_at" is null or "invites"."cancelled_at" is null)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invites_token_hash_unique` ON `invites` (`token_hash`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_created_foods` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`per` text NOT NULL,
	`calories` real,
	`protein` real,
	`carbs` real,
	`fat` real,
	`saturated_fat` real,
	`sugar` real,
	`fibre` real,
	`salt` real,
	`created_by` integer,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "created_foods_per" CHECK("__new_created_foods"."per" in ('g', 'ml'))
);
--> statement-breakpoint
INSERT INTO `__new_created_foods`("id", "name", "per", "calories", "protein", "carbs", "fat", "saturated_fat", "sugar", "fibre", "salt", "created_by") SELECT "id", "name", "per", "calories", "protein", "carbs", "fat", "saturated_fat", "sugar", "fibre", "salt", "created_by" FROM `created_foods`;--> statement-breakpoint
DROP TABLE `created_foods`;--> statement-breakpoint
ALTER TABLE `__new_created_foods` RENAME TO `created_foods`;--> statement-breakpoint
PRAGMA foreign_keys=ON;