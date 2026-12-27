-- Made up, like the rows before it. Alcohol is in grams and caffeine in milligrams. Foods not listed
-- here keep neither, as if they were saved before these were tracked.

UPDATE cofid_foods SET alcohol = 0, caffeine = 0 WHERE id = 2;

UPDATE off_foods SET alcohol = 0, caffeine = 1.5, asked_alcohol_caffeine = 1 WHERE id = 1;

UPDATE off_fixes SET alcohol = 0.1, caffeine = 2 WHERE user_id = 1 AND food_id = 1;

UPDATE created_foods SET alcohol = 0.4, caffeine = 12.5 WHERE id = 2;

UPDATE log_entries SET alcohol = 14.2, caffeine = 80 WHERE id = '6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1c05';

UPDATE saved_meal_items SET alcohol = 0, caffeine = 95 WHERE id = 3;
