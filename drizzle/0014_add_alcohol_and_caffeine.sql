ALTER TABLE `cofid_foods` ADD `alcohol` real;--> statement-breakpoint
ALTER TABLE `cofid_foods` ADD `caffeine` real;--> statement-breakpoint
ALTER TABLE `created_foods` ADD `alcohol` real;--> statement-breakpoint
ALTER TABLE `created_foods` ADD `caffeine` real;--> statement-breakpoint
ALTER TABLE `log_entries` ADD `alcohol` real;--> statement-breakpoint
ALTER TABLE `log_entries` ADD `caffeine` real;--> statement-breakpoint
ALTER TABLE `off_fixes` ADD `alcohol` real;--> statement-breakpoint
ALTER TABLE `off_fixes` ADD `caffeine` real;--> statement-breakpoint
ALTER TABLE `off_foods` ADD `alcohol` real;--> statement-breakpoint
ALTER TABLE `off_foods` ADD `caffeine` real;--> statement-breakpoint
ALTER TABLE `off_foods` ADD `asked_alcohol_caffeine` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `saved_meal_items` ADD `alcohol` real;--> statement-breakpoint
ALTER TABLE `saved_meal_items` ADD `caffeine` real;