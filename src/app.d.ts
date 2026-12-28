// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	/** The version in `package.json`. Vite puts it in the built files. */
	const __VERSION__: string;
	/** The commit that was checked out for the build, or null if it couldn't be read. */
	const __COMMIT__: { hash: string; subject: string } | null;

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
