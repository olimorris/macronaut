-- Made up, like the rows before it. An AI created these two. The rows not listed here were made in
-- the app, so they have no call.

INSERT INTO recipes (id, name, portions, cooked_weight, created_by, deleted_at, created_at, call_id)
VALUES (101, 'Example chilli', 4, NULL, 1, NULL, 1798470060000, '6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1f01');

INSERT INTO saved_meals (id, user_id, name, created_at, call_id)
VALUES (101, 1, 'Example lunch', 1798470070000, '6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1f02');
