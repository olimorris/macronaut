CREATE TABLE `weights` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`kg` real NOT NULL,
	`day` text NOT NULL,
	`time` text NOT NULL,
	`source` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "weights_kg" CHECK("weights"."kg" > 0),
	CONSTRAINT "weights_day" CHECK("weights"."day" is date("weights"."day")),
	CONSTRAINT "weights_time" CHECK("weights"."time" is strftime('%H:%M', "weights"."time")),
	CONSTRAINT "weights_source" CHECK("weights"."source" in ('typed', 'device'))
);
--> statement-breakpoint
CREATE INDEX `weights_user_day_time` ON `weights` (`user_id`,`day`,`time`);--> statement-breakpoint
ALTER TABLE `users` ADD `weight_unit` text DEFAULT 'kg' NOT NULL;