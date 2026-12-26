ALTER TABLE `created_foods` ADD `barcode` text;--> statement-breakpoint
ALTER TABLE `created_foods` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `off_fixes` ADD `made_unknown` text DEFAULT '[]' NOT NULL;