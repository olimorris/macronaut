/**
 * The only apps that can ask to connect, by the web address each publishes its details at. This is
 * Claude on the web, on the desktop and on phones. The server fetches no other address, so nobody
 * can make it fetch one of their choice.
 */
export const allowedApps: readonly string[] = ['https://claude.ai/oauth/mcp-oauth-client-metadata'];
