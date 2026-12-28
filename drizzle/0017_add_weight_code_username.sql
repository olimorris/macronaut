ALTER TABLE `weight_codes` ADD `username_key` text;--> statement-breakpoint
UPDATE `weight_codes` SET `username_key` = (SELECT `username_key` FROM `users` WHERE `users`.`id` = `weight_codes`.`user_id`);
