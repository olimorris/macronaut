CREATE TABLE `weight_codes` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`name` text NOT NULL,
	`token_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`last_used_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `weight_codes_token_hash_unique` ON `weight_codes` (`token_hash`);--> statement-breakpoint
CREATE INDEX `weight_codes_user` ON `weight_codes` (`user_id`);