CREATE TABLE `saved_meal_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`meal_id` integer NOT NULL,
	`position` integer NOT NULL,
	`kind` text NOT NULL,
	`amount` real,
	`amount_unit` text,
	`name` text,
	`calories` real,
	`protein` real,
	`carbs` real,
	`fat` real,
	`saturated_fat` real,
	`sugar` real,
	`fibre` real,
	`salt` real,
	`is_estimate` integer DEFAULT false NOT NULL,
	`cofid_food_id` integer,
	`off_food_id` integer,
	`created_food_id` integer,
	FOREIGN KEY (`meal_id`) REFERENCES `saved_meals`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cofid_food_id`) REFERENCES `cofid_foods`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`off_food_id`) REFERENCES `off_foods`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_food_id`) REFERENCES `created_foods`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "saved_meal_items_kind" CHECK("saved_meal_items"."kind" in ('food', 'typed')),
	CONSTRAINT "saved_meal_items_amount_unit" CHECK("saved_meal_items"."amount_unit" in ('g', 'ml')),
	CONSTRAINT "saved_meal_items_food_amount" CHECK("saved_meal_items"."kind" <> 'food' or "saved_meal_items"."amount" is not null),
	CONSTRAINT "saved_meal_items_typed_unit" CHECK("saved_meal_items"."kind" <> 'typed' or ("saved_meal_items"."amount" is null) = ("saved_meal_items"."amount_unit" is null)),
	CONSTRAINT "saved_meal_items_one_food" CHECK(("saved_meal_items"."cofid_food_id" is not null) + ("saved_meal_items"."off_food_id" is not null) + ("saved_meal_items"."created_food_id" is not null) <= 1)
);
--> statement-breakpoint
CREATE INDEX `saved_meal_items_meal` ON `saved_meal_items` (`meal_id`);--> statement-breakpoint
CREATE TABLE `saved_meals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `saved_meals_user` ON `saved_meals` (`user_id`);