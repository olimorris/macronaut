CREATE TABLE `recipe_ingredients` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`recipe_id` integer NOT NULL,
	`position` integer NOT NULL,
	`amount` real NOT NULL,
	`cofid_food_id` integer,
	`off_food_id` integer,
	`created_food_id` integer,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cofid_food_id`) REFERENCES `cofid_foods`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`off_food_id`) REFERENCES `off_foods`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_food_id`) REFERENCES `created_foods`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "recipe_ingredients_amount" CHECK("recipe_ingredients"."amount" > 0),
	CONSTRAINT "recipe_ingredients_one_food" CHECK(("recipe_ingredients"."cofid_food_id" is not null) + ("recipe_ingredients"."off_food_id" is not null) + ("recipe_ingredients"."created_food_id" is not null) <= 1)
);
--> statement-breakpoint
CREATE INDEX `recipe_ingredients_recipe` ON `recipe_ingredients` (`recipe_id`);--> statement-breakpoint
CREATE TABLE `recipes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`portions` real NOT NULL,
	`cooked_weight` real,
	`created_by` integer,
	`deleted_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "recipes_portions" CHECK("recipes"."portions" > 0),
	CONSTRAINT "recipes_cooked_weight" CHECK("recipes"."cooked_weight" > 0)
);
--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_log_entries` (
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
	`recipe_id` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cofid_food_id`) REFERENCES `cofid_foods`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`off_food_id`) REFERENCES `off_foods`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_food_id`) REFERENCES `created_foods`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "log_entries_day" CHECK("__new_log_entries"."day" is date("__new_log_entries"."day")),
	CONSTRAINT "log_entries_meal" CHECK("__new_log_entries"."meal" in ('breakfast', 'lunch', 'dinner', 'snacks')),
	CONSTRAINT "log_entries_added_by" CHECK("__new_log_entries"."added_by" in ('person', 'ai')),
	CONSTRAINT "log_entries_amount_unit" CHECK("__new_log_entries"."amount_unit" in ('g', 'ml')),
	CONSTRAINT "log_entries_amount_has_unit" CHECK(("__new_log_entries"."amount" is null) = ("__new_log_entries"."amount_unit" is null)),
	CONSTRAINT "log_entries_one_food" CHECK(("__new_log_entries"."cofid_food_id" is not null) + ("__new_log_entries"."off_food_id" is not null) + ("__new_log_entries"."created_food_id" is not null) + ("__new_log_entries"."recipe_id" is not null) <= 1)
);
--> statement-breakpoint
INSERT INTO `__new_log_entries`("id", "user_id", "day", "meal", "name", "amount", "amount_unit", "calories", "protein", "carbs", "fat", "saturated_fat", "sugar", "fibre", "salt", "added_by", "is_estimate", "created_at", "cofid_food_id", "off_food_id", "created_food_id") SELECT "id", "user_id", "day", "meal", "name", "amount", "amount_unit", "calories", "protein", "carbs", "fat", "saturated_fat", "sugar", "fibre", "salt", "added_by", "is_estimate", "created_at", "cofid_food_id", "off_food_id", "created_food_id" FROM `log_entries`;--> statement-breakpoint
DROP TABLE `log_entries`;--> statement-breakpoint
ALTER TABLE `__new_log_entries` RENAME TO `log_entries`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `log_entries_user_day` ON `log_entries` (`user_id`,`day`);--> statement-breakpoint
CREATE TABLE `__new_saved_meal_items` (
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
	`recipe_id` integer,
	FOREIGN KEY (`meal_id`) REFERENCES `saved_meals`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cofid_food_id`) REFERENCES `cofid_foods`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`off_food_id`) REFERENCES `off_foods`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_food_id`) REFERENCES `created_foods`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "saved_meal_items_kind" CHECK("__new_saved_meal_items"."kind" in ('food', 'typed')),
	CONSTRAINT "saved_meal_items_amount_unit" CHECK("__new_saved_meal_items"."amount_unit" in ('g', 'ml')),
	CONSTRAINT "saved_meal_items_food_amount" CHECK("__new_saved_meal_items"."kind" <> 'food' or "__new_saved_meal_items"."amount" is not null),
	CONSTRAINT "saved_meal_items_typed_unit" CHECK("__new_saved_meal_items"."kind" <> 'typed' or ("__new_saved_meal_items"."amount" is null) = ("__new_saved_meal_items"."amount_unit" is null)),
	CONSTRAINT "saved_meal_items_one_food" CHECK(("__new_saved_meal_items"."cofid_food_id" is not null) + ("__new_saved_meal_items"."off_food_id" is not null) + ("__new_saved_meal_items"."created_food_id" is not null) + ("__new_saved_meal_items"."recipe_id" is not null) <= 1)
);
--> statement-breakpoint
INSERT INTO `__new_saved_meal_items`("id", "meal_id", "position", "kind", "amount", "amount_unit", "name", "calories", "protein", "carbs", "fat", "saturated_fat", "sugar", "fibre", "salt", "is_estimate", "cofid_food_id", "off_food_id", "created_food_id") SELECT "id", "meal_id", "position", "kind", "amount", "amount_unit", "name", "calories", "protein", "carbs", "fat", "saturated_fat", "sugar", "fibre", "salt", "is_estimate", "cofid_food_id", "off_food_id", "created_food_id" FROM `saved_meal_items`;--> statement-breakpoint
DROP TABLE `saved_meal_items`;--> statement-breakpoint
ALTER TABLE `__new_saved_meal_items` RENAME TO `saved_meal_items`;--> statement-breakpoint
CREATE INDEX `saved_meal_items_meal` ON `saved_meal_items` (`meal_id`);