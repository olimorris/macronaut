import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import {
	check,
	index,
	integer,
	primaryKey,
	real,
	sqliteTable,
	text,
	unique,
	uniqueIndex,
	type AnySQLiteColumn
} from 'drizzle-orm/sqlite-core';
import type { Nutrient } from '../log/nutrition.ts';

// These build new columns on each call, because a Drizzle column belongs to one table.

const id = () => integer('id').primaryKey({ autoIncrement: true });

/** Calories are kcal, caffeine is milligrams and the rest are grams. Null means unknown, never zero. */
const nutrition = () => ({
	calories: real('calories'),
	protein: real('protein'),
	carbs: real('carbs'),
	fat: real('fat'),
	saturatedFat: real('saturated_fat'),
	sugar: real('sugar'),
	fibre: real('fibre'),
	salt: real('salt'),
	alcohol: real('alcohol'),
	caffeine: real('caffeine')
});

/** What every food has, whichever source it came from. Its nutrition is per 100 of `per`. */
const food = () => ({
	id: id(),
	name: text('name').notNull(),
	per: text('per', { enum: ['g', 'ml'] }).notNull(),
	...nutrition()
});

/** A named serving. Multiply the food's per-100 values by `multiplier` to get its nutrition. */
const serving = (foodId: () => AnySQLiteColumn) => ({
	id: id(),
	foodId: integer('food_id').notNull().references(foodId, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	multiplier: real('multiplier').notNull()
});

/**
 * The ID an AI gave the call that created this, so that a repeat of it is recognised (ADR 0034).
 * Null for what a person made in the app.
 */
const callId = () => text('call_id');

/** Data that belongs to one person, and goes when they do. */
const userId = () =>
	integer('user_id')
		.notNull()
		.references(() => users.id, { onDelete: 'cascade' });

const createdAt = () =>
	integer('created_at', { mode: 'timestamp_ms' })
		.notNull()
		.$defaultFn(() => new Date());

const isGramsOrMl = (name: string, column: AnySQLiteColumn) =>
	check(name, sql`${column} in ('g', 'ml')`);

/** Days are compared as text, so each has to be a real date written as YYYY-MM-DD. */
const isDay = (name: string, column: AnySQLiteColumn) =>
	check(name, sql`${column} is date(${column})`);

/**
 * People with an account. Accounts are created in `src/lib/server/auth/accounts.ts`, which keeps
 * `usernameKey` and `email` in the form that sign-in looks up.
 */
export const users = sqliteTable(
	'users',
	{
		id: id(),
		/** As the person typed it. */
		username: text('username').notNull(),
		/** The username with case ignored, so that Ann and ann are the same account. */
		usernameKey: text('username_key').notNull().unique(),
		/** With case ignored, like `usernameKey`. */
		email: text('email').unique(),
		role: text('role', { enum: ['admin', 'member'] }).notNull(),
		/** Argon2id, with its parameters and salt. */
		passwordHash: text('password_hash').notNull(),
		createdAt: createdAt(),
		/** Which number the calorie ring shows first. */
		mainNumber: text('main_number', { enum: ['left', 'eaten'] })
			.notNull()
			.default('left'),
		/** What weights are shown and typed in. They're always saved in kg. `st` is stone and pounds. */
		weightUnit: text('weight_unit', { enum: ['kg', 'lb', 'st'] })
			.notNull()
			.default('kg'),
		/** The IANA time zone their browser last reported, such as Europe/London. Null until then. */
		timeZone: text('time_zone'),
		/** The country whose foods search puts first. Null until they pick, and then it's guessed. */
		country: text('country', { enum: ['uk', 'us', 'other'] }),
		/**
		 * What amounts of food are shown and typed in: `oz` is ounces, and US fluid ounces for drinks.
		 * They're always saved in g and ml. Null until they pick, and then it follows the country.
		 */
		foodUnit: text('food_unit', { enum: ['g', 'oz'] })
	},
	(t) => [check('users_role', sql`${t.role} in ('admin', 'member')`)]
);

/** Devices that are signed in. */
export const sessions = sqliteTable(
	'sessions',
	{
		/** The database never holds the token itself, so a copy of it can't be used to sign in. */
		tokenHash: text('token_hash').primaryKey(),
		userId: userId(),
		createdAt: createdAt(),
		lastUsedAt: integer('last_used_at', { mode: 'timestamp_ms' }).notNull()
	},
	(t) => [index('sessions_user').on(t.userId)]
);

/** Which accounts each device has signed in to. Kept after signing out. */
export const knownDevices = sqliteTable(
	'known_devices',
	{
		tokenHash: text('token_hash').notNull(),
		userId: userId(),
		lastSignInAt: integer('last_sign_in_at', { mode: 'timestamp_ms' }).notNull()
	},
	(t) => [primaryKey({ columns: [t.tokenHash, t.userId] })]
);

/**
 * Each person's authenticator app. Someone has 2FA on only if `enabledAt` is set. Until then they've
 * started setting it up, and it changes nothing about how they sign in.
 */
export const authenticators = sqliteTable('authenticators', {
	userId: userId().primaryKey(),
	/** In base32, unencrypted, because the server needs it to check a code (ADR 0011). */
	key: text('key').notNull(),
	createdAt: createdAt(),
	enabledAt: integer('enabled_at', { mode: 'timestamp_ms' }),
	/** The 30-second period of the last code accepted. That code and older ones are refused. */
	lastPeriod: integer('last_period')
});

/** Unused recovery codes. Using one deletes it. */
export const recoveryCodes = sqliteTable(
	'recovery_codes',
	{ userId: userId(), codeHash: text('code_hash').notNull() },
	(t) => [primaryKey({ columns: [t.userId, t.codeHash] })]
);

/** Devices that have given the right password and still have to give a code. */
export const pendingSignIns = sqliteTable(
	'pending_sign_ins',
	{
		tokenHash: text('token_hash').primaryKey(),
		userId: userId(),
		createdAt: createdAt()
	},
	(t) => [index('pending_sign_ins_user').on(t.userId)]
);

/** Wrong guesses at passwords and codes, counted per account, visitor address or known device. */
export const signInLimits = sqliteTable('sign_in_limits', {
	/** A hash, so that what people type into the sign-in form isn't kept. */
	key: text('key').primaryKey(),
	wrongGuesses: integer('wrong_guesses').notNull(),
	lastGuessAt: integer('last_guess_at', { mode: 'timestamp_ms' }).notNull(),
	/** No guess is checked before this time. Null when there's no wait. */
	waitUntil: integer('wait_until', { mode: 'timestamp_ms' })
});

/**
 * Links that each let one person create an account. They're kept after they stop working, so that
 * the page can say why. An invite is used or cancelled, never both.
 */
export const invites = sqliteTable(
	'invites',
	{
		id: id(),
		/** The link itself is shown once and never stored, so a copy of the database can't be used to join. */
		tokenHash: text('token_hash').notNull().unique(),
		createdAt: createdAt(),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
		usedAt: integer('used_at', { mode: 'timestamp_ms' }),
		cancelledAt: integer('cancelled_at', { mode: 'timestamp_ms' })
	},
	(t) => [check('invites_one_ending', sql`${t.usedAt} is null or ${t.cancelledAt} is null`)]
);

/** Apps a person has allowed to use their account, such as Claude. One for each approval. */
export const connections = sqliteTable(
	'connections',
	{
		/** Random, but not a secret: it opens nothing. */
		id: text('id').primaryKey().$defaultFn(randomUUID),
		userId: userId(),
		/** The web address the app publishes its details at. */
		appId: text('app_id').notNull(),
		appName: text('app_name').notNull(),
		/** What it's allowed to do: OAuth scopes with spaces between them. */
		scope: text('scope').notNull(),
		createdAt: createdAt(),
		lastUsedAt: integer('last_used_at', { mode: 'timestamp_ms' }).notNull()
	},
	(t) => [index('connections_user').on(t.userId)]
);

/**
 * Apps a person has added for themselves, which connect with an ID and a secret. Only that person
 * can approve one (ADR 0064). Its connections have its ID as their app ID.
 */
export const addedApps = sqliteTable(
	'added_apps',
	{
		/** The client ID it's given. It's random, but not a secret. */
		id: text('id').primaryKey().$defaultFn(randomUUID),
		userId: userId(),
		/** What the person called it. */
		name: text('name').notNull(),
		/** The one address it can be answered at. Null until the person has it from the app. */
		redirectUri: text('redirect_uri'),
		/** The secret is shown once and never stored, so a copy of the database can't use it. */
		secretHash: text('secret_hash').notNull(),
		createdAt: createdAt()
	},
	(t) => [index('added_apps_user').on(t.userId)]
);

/** The codes and tokens each connection has been given. They go when it does. */
export const connectionTokens = sqliteTable(
	'connection_tokens',
	{
		/** The database never holds the code or token itself, so a copy of it opens nothing. */
		tokenHash: text('token_hash').primaryKey(),
		connectionId: text('connection_id')
			.notNull()
			.references(() => connections.id, { onDelete: 'cascade' }),
		kind: text('kind', { enum: ['code', 'access', 'refresh'] }).notNull(),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
		/** When a code or refresh token was used. It works once, and is kept to spot a second use. */
		usedAt: integer('used_at', { mode: 'timestamp_ms' }),
		/** What the OAuth library needs back, without the code or token. */
		details: text('details', { mode: 'json' }).$type<Record<string, unknown>>().notNull()
	},
	(t) => [
		index('connection_tokens_connection').on(t.connectionId),
		check('connection_tokens_kind', sql`${t.kind} in ('code', 'access', 'refresh')`)
	]
);

/** Keys a person has made for tools that send a fixed token to `/mcp`, such as Codex. */
export const keys = sqliteTable(
	'keys',
	{
		/** Random, but not a secret: it opens nothing. */
		id: text('id').primaryKey().$defaultFn(randomUUID),
		userId: userId(),
		/** What the person called it. */
		name: text('name').notNull(),
		/** The key itself is shown once and never stored, so a copy of the database opens nothing. */
		tokenHash: text('token_hash').notNull().unique(),
		/** What it's allowed to do, in the same form as a connection's. */
		scope: text('scope').notNull(),
		createdAt: createdAt(),
		/** Null until it's used. */
		lastUsedAt: integer('last_used_at', { mode: 'timestamp_ms' })
	},
	(t) => [index('keys_user').on(t.userId)]
);

/** Codes a person has made for sending weights to `/api/weight`. They open nothing else (ADR 0031). */
export const weightCodes = sqliteTable(
	'weight_codes',
	{
		/** Random, but not a secret: it opens nothing. */
		id: text('id').primaryKey().$defaultFn(randomUUID),
		userId: userId(),
		/** What the person called it. */
		name: text('name').notNull(),
		/** The code itself is shown once and never stored, so a copy of the database opens nothing. */
		tokenHash: text('token_hash').notNull().unique(),
		/**
		 * The owner's `usernameKey` when it was made, which the scale goes on sending after a rename
		 * (ADR 0051). Always set: it's nullable only because SQLite can't add a required column to
		 * existing rows without a made-up default.
		 */
		usernameKey: text('username_key'),
		createdAt: createdAt(),
		/** Null until it's used. */
		lastUsedAt: integer('last_used_at', { mode: 'timestamp_ms' })
	},
	(t) => [index('weight_codes_user').on(t.userId)]
);

export const cofidFoods = sqliteTable(
	'cofid_foods',
	{ ...food(), code: text('code').notNull().unique() },
	(t) => [isGramsOrMl('cofid_foods_per', t.per)]
);

/** Open Food Facts data stays in its own `off_` tables, for licensing. */
export const offFoods = sqliteTable(
	'off_foods',
	{
		...food(),
		barcode: text('barcode').notNull().unique(),
		/**
		 * Kept apart from the name (ADR 0028). Null means it was saved before brands were kept, and an
		 * empty string that Open Food Facts gives none.
		 */
		brand: text('brand'),
		/**
		 * Whether Open Food Facts has been asked for its alcohol and caffeine. Most products give
		 * neither, so null in those can't say (ADR 0032).
		 */
		askedAlcoholCaffeine: integer('asked_alcohol_caffeine', { mode: 'boolean' })
			.notNull()
			.default(false)
	},
	(t) => [isGramsOrMl('off_foods_per', t.per)]
);

/** Both USDA datasets, told apart by the start of each food's code (ADR 0061). */
export const usdaFoods = sqliteTable(
	'usda_foods',
	{ ...food(), code: text('code').notNull().unique() },
	(t) => [isGramsOrMl('usda_foods_per', t.per)]
);

export const createdFoods = sqliteTable(
	'created_foods',
	{
		...food(),
		/** Null once that person's account is removed. The food stays, and nobody can edit it. */
		createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
		/** As printed on the packet. Two foods can have the same one. */
		barcode: text('barcode'),
		/** Set when its creator deletes it, which hides it. The row and its portions stay (ADR 0018). */
		deletedAt: integer('deleted_at', { mode: 'timestamp_ms' })
	},
	(t) => [isGramsOrMl('created_foods_per', t.per)]
);

export const cofidServings = sqliteTable(
	'cofid_servings',
	serving(() => cofidFoods.id),
	(t) => [
		unique().on(t.foodId, t.name),
		check('cofid_servings_multiplier', sql`${t.multiplier} > 0`)
	]
);

export const usdaServings = sqliteTable(
	'usda_servings',
	serving(() => usdaFoods.id),
	(t) => [
		unique().on(t.foodId, t.name),
		check('usda_servings_multiplier', sql`${t.multiplier} > 0`)
	]
);

export const offServings = sqliteTable(
	'off_servings',
	serving(() => offFoods.id),
	(t) => [unique().on(t.foodId, t.name), check('off_servings_multiplier', sql`${t.multiplier} > 0`)]
);

export const createdServings = sqliteTable(
	'created_servings',
	serving(() => createdFoods.id),
	(t) => [
		unique().on(t.foodId, t.name),
		check('created_servings_multiplier', sql`${t.multiplier} > 0`)
	]
);

/**
 * One person's corrections to an Open Food Facts food. Null here means "not corrected". A value
 * they've made unknown is listed in `madeUnknown` (ADR 0018).
 */
export const offFixes = sqliteTable(
	'off_fixes',
	{
		userId: userId(),
		foodId: integer('food_id')
			.notNull()
			.references(() => offFoods.id, { onDelete: 'cascade' }),
		name: text('name'),
		per: text('per', { enum: ['g', 'ml'] }),
		...nutrition(),
		madeUnknown: text('made_unknown', { mode: 'json' }).$type<Nutrient[]>().notNull().default([])
	},
	(t) => [primaryKey({ columns: [t.userId, t.foodId] }), isGramsOrMl('off_fixes_per', t.per)]
);

/**
 * A dish made from foods, which anyone on the install can log (ADR 0019). Its nutrition isn't
 * stored: it's worked out from its ingredients each time it's read.
 */
export const recipes = sqliteTable(
	'recipes',
	{
		id: id(),
		name: text('name').notNull(),
		/** How many portions it makes. */
		portions: real('portions').notNull(),
		/** In grams. Null when it wasn't weighed. */
		cookedWeight: real('cooked_weight'),
		/** Null once that person's account is removed. The recipe stays, and nobody can edit it. */
		createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
		/** Set when its creator deletes it, which hides it. The row and its ingredients stay. */
		deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
		createdAt: createdAt(),
		callId: callId()
	},
	(t) => [
		// A deleted recipe leaves its call free, as a deleted saved meal does.
		uniqueIndex('recipes_call')
			.on(t.createdBy, t.callId)
			.where(sql`${t.deletedAt} is null`),
		check('recipes_portions', sql`${t.portions} > 0`),
		check('recipes_cooked_weight', sql`${t.cookedWeight} > 0`)
	]
);

/** What went into a recipe. A recipe can't be an ingredient, so there's no link to one. */
export const recipeIngredients = sqliteTable(
	'recipe_ingredients',
	{
		id: id(),
		recipeId: integer('recipe_id')
			.notNull()
			.references(() => recipes.id, { onDelete: 'cascade' }),
		/** The order in the recipe, from 0. */
		position: integer('position').notNull(),
		/** In the food's unit. 1 ml counts as 1 g. */
		amount: real('amount').notNull(),
		// The food. All are null only if its row is gone, and then its values are unknown.
		cofidFoodId: integer('cofid_food_id').references(() => cofidFoods.id, { onDelete: 'set null' }),
		usdaFoodId: integer('usda_food_id').references(() => usdaFoods.id, { onDelete: 'set null' }),
		offFoodId: integer('off_food_id').references(() => offFoods.id, { onDelete: 'set null' }),
		createdFoodId: integer('created_food_id').references(() => createdFoods.id, {
			onDelete: 'set null'
		})
	},
	(t) => [
		index('recipe_ingredients_recipe').on(t.recipeId),
		check('recipe_ingredients_amount', sql`${t.amount} > 0`),
		check(
			'recipe_ingredients_one_food',
			sql`(${t.cofidFoodId} is not null) + (${t.usdaFoodId} is not null) + (${t.offFoodId} is not null) + (${t.createdFoodId} is not null) <= 1`
		)
	]
);

/**
 * Something a person ate. The name, amount and nutrition are the entry's own copy, so changing or
 * deleting the food leaves them alone. The nutrition is the total eaten, not per 100.
 */
export const logEntries = sqliteTable(
	'log_entries',
	{
		/** A UUID. The phone can create it, so that sending an entry again is harmless. */
		id: text('id').primaryKey().$defaultFn(randomUUID),
		userId: userId(),
		/** A plain date with no time zone, such as 2026-12-26. */
		day: text('day').notNull(),
		meal: text('meal', { enum: ['breakfast', 'lunch', 'dinner', 'snacks'] }).notNull(),
		/** Name and amount are null when only calories and macros were typed in. */
		name: text('name'),
		amount: real('amount'),
		amountUnit: text('amount_unit', { enum: ['g', 'ml'] }),
		...nutrition(),
		addedBy: text('added_by', { enum: ['person', 'ai'] }).notNull(),
		isEstimate: integer('is_estimate', { mode: 'boolean' }).notNull(),
		createdAt: createdAt(),
		/**
		 * Where it goes in its meal, on the same scale as `created_at`. Null until it changes meal, and
		 * then it goes by when it was added (ADR 0039).
		 */
		place: real('place'),
		// The food it came from, if any. Deleting the food clears the link.
		cofidFoodId: integer('cofid_food_id').references(() => cofidFoods.id, { onDelete: 'set null' }),
		usdaFoodId: integer('usda_food_id').references(() => usdaFoods.id, { onDelete: 'set null' }),
		offFoodId: integer('off_food_id').references(() => offFoods.id, { onDelete: 'set null' }),
		createdFoodId: integer('created_food_id').references(() => createdFoods.id, {
			onDelete: 'set null'
		}),
		recipeId: integer('recipe_id').references(() => recipes.id, { onDelete: 'set null' })
	},
	(t) => [
		index('log_entries_user_day').on(t.userId, t.day),
		isDay('log_entries_day', t.day),
		check('log_entries_meal', sql`${t.meal} in ('breakfast', 'lunch', 'dinner', 'snacks')`),
		check('log_entries_added_by', sql`${t.addedBy} in ('person', 'ai')`),
		isGramsOrMl('log_entries_amount_unit', t.amountUnit),
		check('log_entries_amount_has_unit', sql`(${t.amount} is null) = (${t.amountUnit} is null)`),
		check(
			'log_entries_one_food',
			sql`(${t.cofidFoodId} is not null) + (${t.usdaFoodId} is not null) + (${t.offFoodId} is not null) + (${t.createdFoodId} is not null) + (${t.recipeId} is not null) <= 1`
		)
	]
);

/** What people weighed. Only `src/lib/server/weight/` reads and writes these. */
export const weights = sqliteTable(
	'weights',
	{
		/** A UUID. A device's is worked out from its reading, so a repeat isn't saved (ADR 0031). */
		id: text('id').primaryKey().$defaultFn(randomUUID),
		userId: userId(),
		kg: real('kg').notNull(),
		/** The date where the person was, with no time zone, such as 2026-12-26. */
		day: text('day').notNull(),
		/** The time there, such as 07:05. */
		time: text('time').notNull(),
		/** Whether the person typed it in, or a device such as a scale sent it. */
		source: text('source', { enum: ['typed', 'device'] }).notNull(),
		createdAt: createdAt()
	},
	(t) => [
		index('weights_user_day_time').on(t.userId, t.day, t.time),
		check('weights_kg', sql`${t.kg} > 0`),
		isDay('weights_day', t.day),
		check('weights_time', sql`${t.time} is strftime('%H:%M', ${t.time})`),
		check('weights_source', sql`${t.source} in ('typed', 'device')`)
	]
);

/**
 * Days a person has marked complete, with a row for each. It's only a mark, and has nothing to do
 * with totals that are incomplete because a value is unknown (ADR 0027).
 */
export const completeDays = sqliteTable(
	'complete_days',
	{ userId: userId(), day: text('day').notNull() },
	(t) => [primaryKey({ columns: [t.userId, t.day] }), isDay('complete_days_day', t.day)]
);

/**
 * A person's daily targets from `startsOn` until their next goal starts. A null target means they
 * have none for that number.
 */
export const goals = sqliteTable(
	'goals',
	{
		userId: userId(),
		startsOn: text('starts_on').notNull(),
		calories: real('calories'),
		protein: real('protein'),
		carbs: real('carbs'),
		fat: real('fat')
	},
	(t) => [primaryKey({ columns: [t.userId, t.startsOn] }), isDay('goals_starts_on', t.startsOn)]
);

/** Meals a person has saved, to log again in one go. Theirs alone. */
export const savedMeals = sqliteTable(
	'saved_meals',
	{
		id: id(),
		userId: userId(),
		name: text('name').notNull(),
		createdAt: createdAt(),
		callId: callId()
	},
	(t) => [
		index('saved_meals_user').on(t.userId),
		uniqueIndex('saved_meals_call').on(t.userId, t.callId)
	]
);

/**
 * What a saved meal is made of (ADR 0016). A `food` item is a link and an amount, and takes the
 * food's name and values when it's logged. A `typed` item has its own, as the total eaten.
 */
export const savedMealItems = sqliteTable(
	'saved_meal_items',
	{
		id: id(),
		mealId: integer('meal_id')
			.notNull()
			.references(() => savedMeals.id, { onDelete: 'cascade' }),
		/** The order in the meal, from 0. */
		position: integer('position').notNull(),
		kind: text('kind', { enum: ['food', 'typed'] }).notNull(),
		/** A food's amount is in whatever unit the food has when it's read, so it has no unit here. */
		amount: real('amount'),
		amountUnit: text('amount_unit', { enum: ['g', 'ml'] }),
		/** The rest is only for a typed item. */
		name: text('name'),
		...nutrition(),
		isEstimate: integer('is_estimate', { mode: 'boolean' }).notNull().default(false),
		// A food item's link. All are null once the food is gone, and it can't be logged.
		cofidFoodId: integer('cofid_food_id').references(() => cofidFoods.id, { onDelete: 'set null' }),
		usdaFoodId: integer('usda_food_id').references(() => usdaFoods.id, { onDelete: 'set null' }),
		offFoodId: integer('off_food_id').references(() => offFoods.id, { onDelete: 'set null' }),
		createdFoodId: integer('created_food_id').references(() => createdFoods.id, {
			onDelete: 'set null'
		}),
		recipeId: integer('recipe_id').references(() => recipes.id, { onDelete: 'set null' })
	},
	(t) => [
		index('saved_meal_items_meal').on(t.mealId),
		check('saved_meal_items_kind', sql`${t.kind} in ('food', 'typed')`),
		isGramsOrMl('saved_meal_items_amount_unit', t.amountUnit),
		check('saved_meal_items_food_amount', sql`${t.kind} <> 'food' or ${t.amount} is not null`),
		check(
			'saved_meal_items_typed_unit',
			sql`${t.kind} <> 'typed' or (${t.amount} is null) = (${t.amountUnit} is null)`
		),
		check(
			'saved_meal_items_one_food',
			sql`(${t.cofidFoodId} is not null) + (${t.usdaFoodId} is not null) + (${t.offFoodId} is not null) + (${t.createdFoodId} is not null) + (${t.recipeId} is not null) <= 1`
		)
	]
);
