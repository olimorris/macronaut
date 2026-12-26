PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_goals` (
	`user_id` integer NOT NULL,
	`starts_on` text NOT NULL,
	`calories` real,
	`protein` real,
	`carbs` real,
	`fat` real,
	PRIMARY KEY(`user_id`, `starts_on`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "goals_starts_on" CHECK("__new_goals"."starts_on" is date("__new_goals"."starts_on"))
);
--> statement-breakpoint
INSERT INTO `__new_goals`("user_id", "starts_on", "calories", "protein", "carbs", "fat") SELECT "user_id", "starts_on", "calories", "protein", "carbs", "fat" FROM `goals`;--> statement-breakpoint
DROP TABLE `goals`;--> statement-breakpoint
ALTER TABLE `__new_goals` RENAME TO `goals`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
ALTER TABLE `users` ADD `main_number` text DEFAULT 'left' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `time_zone` text;