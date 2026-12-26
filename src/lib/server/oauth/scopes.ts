/** Lets an app read the person's food log and goals. The only thing an app can be allowed so far. */
export const READ_LOG = 'log:read';

/** Every scope an app can ask for, and what it means in words for the person deciding. */
const meanings: Record<string, string> = {
	[READ_LOG]: 'Read your food log and your goals'
};

export const SCOPES = Object.keys(meanings);

/** The scopes in a list like `log:read other` that Macronaut has. */
export const knownScopes = (scope: string) =>
	scope.split(' ').filter((name) => SCOPES.includes(name));

export const scopeMeanings = (scope: string) => knownScopes(scope).map((name) => meanings[name]);
