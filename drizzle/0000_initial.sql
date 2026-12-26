CREATE TABLE `cofid_foods` (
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
	`code` text NOT NULL,
	CONSTRAINT "cofid_foods_per" CHECK("cofid_foods"."per" in ('g', 'ml'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cofid_foods_code_unique` ON `cofid_foods` (`code`);--> statement-breakpoint
CREATE TABLE `cofid_servings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`food_id` integer NOT NULL,
	`name` text NOT NULL,
	`multiplier` real NOT NULL,
	FOREIGN KEY (`food_id`) REFERENCES `cofid_foods`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "cofid_servings_multiplier" CHECK("cofid_servings"."multiplier" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cofid_servings_food_id_name_unique` ON `cofid_servings` (`food_id`,`name`);--> statement-breakpoint
CREATE TABLE `created_foods` (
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
	`created_by` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "created_foods_per" CHECK("created_foods"."per" in ('g', 'ml'))
);
--> statement-breakpoint
CREATE TABLE `created_servings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`food_id` integer NOT NULL,
	`name` text NOT NULL,
	`multiplier` real NOT NULL,
	FOREIGN KEY (`food_id`) REFERENCES `created_foods`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "created_servings_multiplier" CHECK("created_servings"."multiplier" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `created_servings_food_id_name_unique` ON `created_servings` (`food_id`,`name`);--> statement-breakpoint
CREATE TABLE `goals` (
	`user_id` integer NOT NULL,
	`starts_on` text NOT NULL,
	`calories` real NOT NULL,
	`protein` real NOT NULL,
	`carbs` real NOT NULL,
	`fat` real NOT NULL,
	PRIMARY KEY(`user_id`, `starts_on`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "goals_starts_on" CHECK("goals"."starts_on" is date("goals"."starts_on"))
);
--> statement-breakpoint
CREATE TABLE `log_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`day` text NOT NULL,
	`meal` text NOT NULL,
	`name` text,
	`amount` real,
	`amount_unit` text,
	`calories` real,
	`protein` real,
	`carbs` real,
	`fat` real,
	`saturated_fat` real,
	`sugar` real,
	`fibre` real,
	`salt` real,
	`added_by` text NOT NULL,
	`is_estimate` integer NOT NULL,
	`created_at` integer NOT NULL,
	`cofid_food_id` integer,
	`off_food_id` integer,
	`created_food_id` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cofid_food_id`) REFERENCES `cofid_foods`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`off_food_id`) REFERENCES `off_foods`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_food_id`) REFERENCES `created_foods`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "log_entries_day" CHECK("log_entries"."day" is date("log_entries"."day")),
	CONSTRAINT "log_entries_meal" CHECK("log_entries"."meal" in ('breakfast', 'lunch', 'dinner', 'snacks')),
	CONSTRAINT "log_entries_added_by" CHECK("log_entries"."added_by" in ('person', 'ai')),
	CONSTRAINT "log_entries_amount_unit" CHECK("log_entries"."amount_unit" in ('g', 'ml')),
	CONSTRAINT "log_entries_amount_has_unit" CHECK(("log_entries"."amount" is null) = ("log_entries"."amount_unit" is null)),
	CONSTRAINT "log_entries_one_food" CHECK(("log_entries"."cofid_food_id" is not null) + ("log_entries"."off_food_id" is not null) + ("log_entries"."created_food_id" is not null) <= 1)
);
--> statement-breakpoint
CREATE INDEX `log_entries_user_day` ON `log_entries` (`user_id`,`day`);--> statement-breakpoint
CREATE TABLE `off_fixes` (
	`user_id` integer NOT NULL,
	`food_id` integer NOT NULL,
	`name` text,
	`per` text,
	`calories` real,
	`protein` real,
	`carbs` real,
	`fat` real,
	`saturated_fat` real,
	`sugar` real,
	`fibre` real,
	`salt` real,
	PRIMARY KEY(`user_id`, `food_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`food_id`) REFERENCES `off_foods`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "off_fixes_per" CHECK("off_fixes"."per" in ('g', 'ml'))
);
--> statement-breakpoint
CREATE TABLE `off_foods` (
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
	`barcode` text NOT NULL,
	CONSTRAINT "off_foods_per" CHECK("off_foods"."per" in ('g', 'ml'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `off_foods_barcode_unique` ON `off_foods` (`barcode`);--> statement-breakpoint
CREATE TABLE `off_servings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`food_id` integer NOT NULL,
	`name` text NOT NULL,
	`multiplier` real NOT NULL,
	FOREIGN KEY (`food_id`) REFERENCES `off_foods`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "off_servings_multiplier" CHECK("off_servings"."multiplier" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `off_servings_food_id_name_unique` ON `off_servings` (`food_id`,`name`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL
);
