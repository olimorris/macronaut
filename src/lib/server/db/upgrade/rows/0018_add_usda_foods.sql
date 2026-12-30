-- Made up, like the rows before it. The new entry, meal item and ingredient each point at a USDA
-- food, and everything from before this migration keeps pointing where it did.

INSERT INTO usda_foods (id, code, name, per, calories, protein, carbs, fat, saturated_fat, sugar, fibre, salt, alcohol, caffeine)
VALUES
	(1, 'fndds-99000001', 'Cheese, made up', 'g', 390, 27, 1.4, 31, 18, 0, 0, 0.47, 0, 0),
	(2, 'foundation-99002', 'Yoghurt, made up', 'g', NULL, 5.2, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);

INSERT INTO usda_servings (id, food_id, name, multiplier) VALUES (1, 1, '1 slice', 0.28), (2, 1, '1 cup', 1.32);

INSERT INTO recipe_ingredients (id, recipe_id, position, amount, usda_food_id)
VALUES (5, 1, 2, 40, 1);

INSERT INTO log_entries (id, user_id, day, meal, name, amount, amount_unit, calories, protein, carbs, fat, saturated_fat, sugar, fibre, salt, alcohol, caffeine, added_by, is_estimate, created_at, usda_food_id)
VALUES ('6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1c06', 1, '2026-12-30', 'lunch', 'Cheese, made up', 28, 'g', 109.2, 7.56, 0.392, 8.68, 5.04, 0, 0, 0.1316, 0, 0, 'person', 0, 1798600000000, 1);

INSERT INTO saved_meal_items (id, meal_id, position, kind, amount, is_estimate, usda_food_id)
VALUES (6, 1, 3, 'food', 28, 0, 1);
