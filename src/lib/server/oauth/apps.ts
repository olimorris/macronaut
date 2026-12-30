/**
 * The built-in apps, by the web address each publishes its details at. These are Claude (on the web,
 * on the desktop and on phones) and ChatGPT. Anyone's request to connect is shown for them. The
 * server fetches no other address, so nobody can make it fetch one of their choice. A person can also
 * add an app for themselves, which `added-apps.ts` looks after.
 */
export const allowedApps: readonly string[] = [
	'https://claude.ai/oauth/mcp-oauth-client-metadata',
	'https://chatgpt.com/oauth/client.json'
];
