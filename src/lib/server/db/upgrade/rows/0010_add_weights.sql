-- Made up, like the rows before it.

UPDATE users SET weight_unit = 'lb' WHERE id = 1;

INSERT INTO weights (id, user_id, kg, day, time, source, created_at)
VALUES
	('6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1d01', 1, 71.4, '2026-12-25', '07:05', 'typed', 1798384900000),
	('6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1d02', 1, 71.15, '2026-12-26', '07:10', 'device', 1798470040000),
	('6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c1d03', 2, 88, '2026-12-26', '21:30', 'typed', 1798470050000);
