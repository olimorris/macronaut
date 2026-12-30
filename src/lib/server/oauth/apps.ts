/**
 * The only apps that can ask to connect, by the web address each publishes its details at. These
 * are Claude (on the web, on the desktop and on phones) and ChatGPT. The server fetches no other
 * address, so nobody can make it fetch one of their choice.
 */
export const allowedApps: readonly string[] = [
	'https://claude.ai/oauth/mcp-oauth-client-metadata',
	'https://chatgpt.com/oauth/client.json'
];
