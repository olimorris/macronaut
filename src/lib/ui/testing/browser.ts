/** Shows the shared parts in Chrome without building the app, for what only a browser can test. */
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { mkdtempSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from 'puppeteer-core';
import { createServer, type ViteDevServer } from 'vite';
import { openChrome, remove } from '#lib/offline/testing.ts';

const PAGE = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"></head>
<body><script type="module" src="/src/lib/ui/testing/mount.ts"></script></body></html>`;

export interface Parts {
	/** Opens `Parts.svelte` afresh, on a phone. */
	open(): Promise<Page>;
	close(): Promise<void>;
}

export async function openParts(): Promise<Parts> {
	const cacheDir = mkdtempSync(join(tmpdir(), 'macronaut-parts-'));
	let server: ViteDevServer | undefined;
	let chrome: Browser | undefined;
	const close = async () => {
		await chrome?.close();
		await server?.close();
		remove(cacheDir);
	};
	try {
		server = await createServer({
			configFile: false,
			cacheDir,
			logLevel: 'error',
			appType: 'custom',
			server: { port: 0, hmr: false, watch: null },
			// Links go nowhere here, so they need no more of SvelteKit than this.
			resolve: { alias: { '$app/paths': '/src/lib/ui/testing/paths.ts' } },
			plugins: [
				svelte({ configFile: false }),
				{
					name: 'parts-page',
					configureServer: ({ middlewares }) => {
						middlewares.use((request, reply, next) => {
							if (request.url !== '/') return next();
							reply.setHeader('content-type', 'text/html').end(PAGE);
						});
					}
				}
			]
		});
		await server.listen();
		chrome = await openChrome();
	} catch (error) {
		await close();
		throw error;
	}
	const { port } = server.httpServer!.address() as AddressInfo;

	return {
		async open() {
			for (const page of await chrome.pages()) await page.close();
			const page = await chrome.newPage();
			await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
			await page.goto(`http://localhost:${port}/`);
			await page.waitForSelector('h1');
			return page;
		},
		close
	};
}
