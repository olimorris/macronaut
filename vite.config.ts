import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for our own components, not for libraries.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
			// SvelteKit's cross-site check has no way to let the token endpoint through. The same check is
			// in `src/lib/server/auth/cross-site.ts`, which `src/hooks.server.ts` runs on every request.
			csrf: { trustedOrigins: ['*'] }
		})
	]
});
