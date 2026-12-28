/// <reference types="vitest/config" />
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import adapter from '@sveltejs/adapter-node';
import type { Adapter } from '@sveltejs/kit';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const { version } = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8'));

export default defineConfig(({ command }) => ({
	define: {
		__VERSION__: JSON.stringify(version),
		__COMMIT__: JSON.stringify(readCommit())
	},
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for our own components, not for libraries.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: checkServiceWorkerEachTime(adapter()),
			// SvelteKit's cross-site check has no way to let the token endpoint through. The same check is
			// in `src/lib/server/auth/cross-site.ts`, which `src/hooks.server.ts` runs on every request.
			csrf: { trustedOrigins: ['*'] },
			// The offline page is opened at any address, so its links to files can't be relative to it.
			paths: { relative: false },
			// Only the offline page is prerendered. Following its links would reach closed pages.
			prerender: { crawl: false },
			// The dev server has no list of files to keep.
			serviceWorker: { register: command === 'build' }
		})
	],
	test: {
		// Fails any test whose code tries to reach the real Open Food Facts.
		setupFiles: ['src/lib/server/open-food-facts/no-live-calls.ts'],
		// Tests that take well under 5s alone can pass it on a machine busy with other work.
		testTimeout: 30_000,
		// Many test files start their own Chrome and app, so leave half the cores for other work.
		// CI has the machine to itself.
		maxWorkers: process.env.CI ? undefined : Math.max(1, Math.floor(availableParallelism() / 2))
	}
}));

/**
 * The hash of the commit that's checked out, or null if it can't be read, as in a zip download. It
 * only looks in this folder's `.git`, never in a repository that the folder happens to be inside.
 */
function readCommit() {
	try {
		return execFileSync('git', ['--git-dir=.git', 'rev-parse', 'HEAD'], {
			cwd: import.meta.dirname,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore']
		}).trim();
	} catch {
		return null;
	}
}

/**
 * Has `/service-worker.js` served with `no-cache`. Cloudflare keeps `.js` files for hours
 * otherwise, and people would go on getting the old version. The adapter has no option for this,
 * and serves the file without going through our hooks, so this adds it to the adapter's own list.
 */
function checkServiceWorkerEachTime(adapter: Adapter): Adapter {
	return {
		...adapter,
		async adapt(builder) {
			await adapter.adapt(builder);
			const list = 'build/adapter-node.js';
			const before = readFileSync(list, 'utf8');
			const entry = String.raw`{\"file\":\"service-worker.js\",`;
			if (!before.includes(entry)) throw new Error(`The service worker isn't in ${list}`);
			writeFileSync(
				list,
				before.replace(entry, () => entry + String.raw`\"cache_control\":\"no-cache\",`)
			);
		}
	};
}
