ALTER TABLE `recipes` ADD `call_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `recipes_call` ON `recipes` (`created_by`,`call_id`) WHERE "recipes"."deleted_at" is null;--> statement-breakpoint
ALTER TABLE `saved_meals` ADD `call_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `saved_meals_call` ON `saved_meals` (`user_id`,`call_id`);