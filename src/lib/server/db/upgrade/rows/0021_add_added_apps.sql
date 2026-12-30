-- Made up, like the rows before it. One app has its redirect address and one is still waiting for it.

INSERT INTO added_apps (id, user_id, name, redirect_uri, secret_hash, created_at)
VALUES
	('6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c2001', 1, 'Example app', 'https://app.example.com/callback',
		'0000000000000000000000000000000000000000000000000000000000000001', 1798470080000),
	('6f0f5c0e-54cb-4d55-8f0c-0d9a3c1c2002', 1, 'Example without an address', NULL,
		'0000000000000000000000000000000000000000000000000000000000000002', 1798470090000);
