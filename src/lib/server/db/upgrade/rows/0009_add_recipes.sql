-- Made-up rows for `bun run check:migrations`, which upgrades a database that has them (ADR 0002).
-- They go in straight after the migration this file is named after. When a later migration adds a
-- table or column, give it values in a new file named after that migration. This one stays as it is.
-- Every column needs a value in at least one row. None of this is from a real install.

INSERT INTO users (id, username, username_key, email, role, password_hash, created_at, main_number, time_zone)
VALUES
	(1, 'Ann', 'ann', 'ann@example.com', 'admin', '$argon2id$v=19$m=19456,t=2,p=1$bWFkZS11cA$bm90LWEtcmVhbC1oYXNo', 1798297300000, 'eaten', 'Europe/London'),
	(2, 'Zoë B', 'zoë b', NULL, 'member', '$argon2id$v=19$m=19456,t=2,p=1$bWFkZS11cA$YWxzby1ub3QtcmVhbA', 1798383700000, 'left', NULL);

INSERT INTO sessions (token_hash, user_id, created_at, last_used_at)
VALUES
	('made-up-session-1', 1, 1798297300000, 1798470100000),
	('made-up-session-2', 2, 1798383700000, 1798383700000);

INSERT INTO known_devices (token_hash, user_id, last_sign_in_at)
VALUES
	('made-up-device-1', 1, 1798297300000),
	('made-up-device-1', 2, 1798383700000);

INSERT INTO authenticators (user_id, key, created_at, enabled_at, last_period)
VALUES
	(1, 'MADEUPMADEUPMADEUPMADEUPMADEUP22', 1798297400000, 1798297460000, 59943248),
	(2, 'ALSOMADEUPALSOMADEUPALSOMADEUP22', 1798383800000, NULL, NULL);

INSERT INTO recovery_codes (user_id, code_hash)
VALUES (1, 'made-up-recovery-code-1'), (1, 'made-up-recovery-code-2');

INSERT INTO pending_sign_ins (token_hash, user_id, created_at)
VALUES ('made-up-pending-1', 1, 1798470000000);

INSERT INTO sign_in_limits (key, wrong_guesses, last_guess_at, wait_until)
VALUES
	('made-up-limit-1', 2, 1798470000000, NULL),
	('made-up-limit-2', 6, 1798470050000, 1798470110000);

INSERT INTO invites (id, token_hash, created_at, expires_at, used_at, cancelled_at)
VALUES
	(1, 'made-up-invite-1', 1798297500000, 1798902300000, 1798383700000, NULL),
	(2, 'made-up-invite-2', 1798297600000, 1798902400000, NULL, 1798297700000),
	(3, 'made-up-invite-3', 1798470000000, 1799074800000, NULL, NULL);

INSERT INTO connections (id, user_id, app_id, app_name, scope, created_at, last_used_at)
VALUES ('6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1a01', 1, 'https://app.example.com/client.json', 'Example app', 'log:read log:add', 1798384000000, 1798470000000);

INSERT INTO connection_tokens (token_hash, connection_id, kind, expires_at, used_at, details)
VALUES
	('made-up-code-1', '6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1a01', 'code', 1798384060000, 1798384010000, '{"scope":"log:read log:add"}'),
	('made-up-access-1', '6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1a01', 'access', 1798473600000, NULL, '{"scope":"log:read log:add"}'),
	('made-up-refresh-1', '6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1a01', 'refresh', 1801062000000, NULL, '{"scope":"log:read log:add"}');

INSERT INTO keys (id, user_id, name, token_hash, scope, created_at, last_used_at)
VALUES
	('6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1b01', 1, 'Laptop', 'made-up-key-1', 'log:read', 1798384100000, 1798470000000),
	('6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1b02', 2, 'Never used', 'made-up-key-2', 'log:read log:add', 1798384200000, NULL);

INSERT INTO cofid_foods (id, code, name, per, calories, protein, carbs, fat, saturated_fat, sugar, fibre, salt)
VALUES
	(1, '99-001', 'Rice, white, boiled', 'g', 131, 2.8, 31.1, 0.4, 0.1, 0, 0.5, 0.01),
	(2, '99-002', 'Water, tap', 'ml', 0, 0, 0, 0, NULL, 0, NULL, NULL);

INSERT INTO cofid_servings (id, food_id, name, multiplier) VALUES (1, 1, '1 bowl', 1.8);

INSERT INTO off_foods (id, barcode, name, per, calories, protein, carbs, fat, saturated_fat, sugar, fibre, salt)
VALUES
	(1, '0000000000017', 'Oat bar', 'g', 450, 7.5, 62, 18.2, 3.1, 24, 6.4, 0.35),
	(2, '0000000000024', 'Oat drink', 'ml', 46, NULL, 6.7, 1.5, NULL, NULL, NULL, 0.1);

INSERT INTO off_servings (id, food_id, name, multiplier) VALUES (1, 1, '1 bar', 0.4), (2, 2, '1 glass', 2);

INSERT INTO off_fixes (user_id, food_id, name, per, calories, protein, carbs, fat, saturated_fat, sugar, fibre, salt, made_unknown)
VALUES
	(1, 1, 'Oat bar, new recipe', 'g', 430, 8, 60, 17, 2.9, 21.5, 7, 0.3, '[]'),
	(2, 1, NULL, NULL, 440, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '["fibre","salt"]');

INSERT INTO created_foods (id, name, per, calories, protein, carbs, fat, saturated_fat, sugar, fibre, salt, created_by, barcode, deleted_at)
VALUES
	(1, 'Sourdough', 'g', 250, 8.9, 49, 1.2, 0.3, 2.1, 2.7, 1.1, 1, '0000000000031', NULL),
	(2, 'Old smoothie', 'ml', 55, NULL, 12.5, 0, NULL, NULL, NULL, NULL, 2, NULL, 1798384300000),
	(3, 'From someone who left', 'g', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);

INSERT INTO created_servings (id, food_id, name, multiplier) VALUES (1, 1, '1 slice', 0.45), (2, 2, '1 bottle', 2.5);

INSERT INTO recipes (id, name, portions, cooked_weight, created_by, deleted_at, created_at)
VALUES
	(1, 'Rice and toast', 2.5, 640, 1, NULL, 1798384400000),
	(2, 'Never again', 4, NULL, 2, 1798470000000, 1798384500000);

INSERT INTO recipe_ingredients (id, recipe_id, position, amount, cofid_food_id, off_food_id, created_food_id)
VALUES
	(1, 1, 0, 300, 1, NULL, NULL),
	(2, 1, 1, 90.5, NULL, NULL, 1),
	(3, 2, 0, 80, NULL, 1, NULL),
	(4, 2, 1, 10, NULL, NULL, NULL);

INSERT INTO log_entries (id, user_id, day, meal, name, amount, amount_unit, calories, protein, carbs, fat, saturated_fat, sugar, fibre, salt, added_by, is_estimate, created_at, cofid_food_id, off_food_id, created_food_id, recipe_id)
VALUES
	('6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1c01', 1, '2026-12-25', 'breakfast', 'Oat bar', 40, 'g', 180, 3, 24.8, 7.28, 1.24, 9.6, 2.56, 0.14, 'person', 0, 1798384600000, NULL, 1, NULL, NULL),
	('6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1c02', 1, '2026-12-25', 'lunch', 'Rice, white, boiled', 180, 'g', 235.8, 5.04, 55.98, 0.72, NULL, 0, 0.9, NULL, 'ai', 1, 1798384700000, 1, NULL, NULL, NULL),
	('6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1c03', 1, '2026-12-26', 'snacks', 'Sourdough', 45, 'g', 112.5, 4.005, 22.05, 0.54, NULL, NULL, NULL, NULL, 'person', 0, 1798470000000, NULL, NULL, 1, NULL),
	('6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1c04', 2, '2026-12-26', 'dinner', 'Rice and toast', 256, 'g', 247.7, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'person', 0, 1798470010000, NULL, NULL, NULL, 1),
	('6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1c05', 2, '2026-12-26', 'dinner', NULL, NULL, NULL, 600, 30, 70, 20, NULL, NULL, NULL, NULL, 'person', 1, 1798470020000, NULL, NULL, NULL, NULL);

INSERT INTO goals (user_id, starts_on, calories, protein, carbs, fat)
VALUES (1, '2026-12-01', 2000, 150, 200, 60), (1, '2026-12-20', 1850.5, 150, NULL, NULL), (2, '2026-12-26', NULL, 90, NULL, NULL);

INSERT INTO saved_meals (id, user_id, name, created_at)
VALUES (1, 1, 'Usual breakfast', 1798384800000), (2, 2, 'Rice night', 1798470030000);

INSERT INTO saved_meal_items (id, meal_id, position, kind, amount, amount_unit, name, calories, protein, carbs, fat, saturated_fat, sugar, fibre, salt, is_estimate, cofid_food_id, off_food_id, created_food_id, recipe_id)
VALUES
	(1, 1, 0, 'food', 40, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0, NULL, 1, NULL, NULL),
	(2, 1, 1, 'food', 90, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0, NULL, NULL, 1, NULL),
	(3, 1, 2, 'typed', 200, 'ml', 'Coffee with milk', 38, 2.1, 3, 2, 1.2, 2.9, 0, 0.06, 1, NULL, NULL, NULL, NULL),
	(4, 2, 0, 'food', 180, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0, 1, NULL, NULL, NULL),
	(5, 2, 1, 'food', 256, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0, NULL, NULL, NULL, 1);
