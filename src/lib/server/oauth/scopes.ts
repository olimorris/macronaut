/** Lets an app read the person's log, goals, saved meals and weight, and search the foods. */
export const READ_LOG = 'log:read';

/** Lets an app add, change and remove log entries, mark days complete, and create foods. It's never given alone. */
export const ADD_LOG = 'log:add';

/**
 * Lets an app set goals, create saved meals and recipes, and edit foods. It's never given without
 * the other two. See ADR 0034.
 */
export const MANAGE_LOG = 'log:manage';

export const SCOPES: readonly string[] = [READ_LOG, ADD_LOG, MANAGE_LOG];

/** Something a person can pick when they approve an app or make a key. */
export interface Permission {
	/** The scopes it gives, with spaces between them. */
	scope: string;
	label: string;
	/** What it means, for the person deciding. */
	meaning: string;
}

/** The first is selected until the person picks another. */
export const PERMISSIONS: readonly Permission[] = [
	{
		scope: READ_LOG,
		label: 'Read only',
		meaning:
			"It can read your food log, goals, saved meals and weight, and search for foods. It can't add, change or remove anything."
	},
	{
		scope: `${READ_LOG} ${ADD_LOG}`,
		label: 'Read and add',
		meaning:
			'It can also add to your food log, change and remove log entries, including ones you added yourself, mark days complete or undo that, and create foods that everyone on this Macronaut can find. It can read your weight, but not add or change it.'
	},
	{
		scope: `${READ_LOG} ${ADD_LOG} ${MANAGE_LOG}`,
		label: 'Read, add and manage',
		meaning:
			"It can do everything in Read and add. It can also set your goals, create saved meals and recipes, and edit foods. Everyone on this Macronaut sees the recipes it creates, and its edits to foods you created. It still can't add or change your weight."
	}
];

/** The scopes in a list like `log:read other` that Macronaut has. */
export const knownScopes = (scope: string) =>
	scope.split(' ').filter((name) => SCOPES.includes(name));

const within = (permission: Permission, scope: string) => {
	const allowed = scope.split(' ');
	return permission.scope.split(' ').every((name) => allowed.includes(name));
};

/** What a person can pick for an app that asked for these scopes. It's never more than it asked. */
export const permissionsWithin = (scope: string) =>
	PERMISSIONS.filter((permission) => within(permission, scope));

/** What a connection or key with these scopes was allowed, in a word or two. */
export const permissionLabel = (scope: string) =>
	permissionsWithin(scope).at(-1)?.label ?? 'Nothing allowed';
