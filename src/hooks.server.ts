import { building } from '$app/env';
import { getDb } from './lib/server/db';
import { loadCofidFoods } from './lib/server/foods/cofid';
import type { ServerInit } from '@sveltejs/kit/hooks';

// The server waits for this before it listens. If it throws, the app exits.
export const init: ServerInit = () => {
	if (!building) loadCofidFoods(getDb());
};
