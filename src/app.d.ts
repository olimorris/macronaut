// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			/** Who's signed in. Only null on the pages in the public list in `src/hooks.server.ts`. */
			user: { id: number; username: string; role: 'admin' | 'member' } | null;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
