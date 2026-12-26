/** The MCP server at `/mcp`, where a connected app or a key reads a person's data. */
import {
	bearerAuthChallengeResponse,
	createMcpHandler,
	McpServer,
	OAuthError,
	OAuthErrorCode,
	requireBearerAuth,
	requireScopes,
	type AuthInfo
} from '@modelcontextprotocol/server';
import { getDb } from '../db/index.ts';
import { openWithKey, withoutKeys } from '../keys/keys.ts';
import { appAddresses, appsAreOff } from '../oauth/address.ts';
import { openWithAccessToken } from '../oauth/connections.ts';
import { READ_LOG } from '../oauth/scopes.ts';
import { dayInput, dayOutput, readDay } from './read-day.ts';

/**
 * Answers a request to `/mcp`. Only a key or a connection's access token opens it, never a session
 * cookie. Keys work whether or not `ORIGIN` is set.
 */
export async function answerMcp(request: Request): Promise<Response> {
	const token = bearerToken(request);
	const key = token && openWithKey(getDb(), token);
	if (key) {
		// Not through `requireBearerAuth`, which refuses anything without an end date.
		const scopes = key.scope.split(' ');
		const extra = { userId: key.userId };
		return handler.fetch(request, {
			authInfo: { token, clientId: `key:${key.id}`, scopes, extra }
		});
	}

	const addresses = appAddresses();
	if (!addresses) return token ? bearerAuthChallengeResponse(noLongerWorks()) : appsAreOff();

	const auth = await requireBearerAuth({
		verifier: { verifyAccessToken },
		expectedResource: new URL(addresses.mcp),
		resourceMetadataUrl: addresses.mcpMetadata
	})(request);
	return auth instanceof Response ? auth : handler.fetch(request, { authInfo: auth });
}

const bearerToken = (request: Request) =>
	/^Bearer +([^\s,]+)/i.exec(request.headers.get('authorization') ?? '')?.[1];

const noLongerWorks = () =>
	new OAuthError(OAuthErrorCode.InvalidToken, 'This token no longer works');

async function verifyAccessToken(token: string): Promise<AuthInfo> {
	const opened = openWithAccessToken(getDb(), token);
	if (!opened) throw noLongerWorks();
	const { connection, details, expiresAt } = opened;

	// An app can ask for a token that does less than its connection, but never more.
	const inToken = String(details.scope ?? '').split(' ');
	return {
		token,
		clientId: connection.appId,
		scopes: connection.scope.split(' ').filter((scope) => inToken.includes(scope)),
		expiresAt: Math.floor(expiresAt.getTime() / 1000),
		resource: new URL(String(details.aud)),
		extra: { userId: connection.userId }
	};
}

/** Each request gets its own server, for the person whose token it came with. */
const handler = createMcpHandler(({ authInfo }) => serverFor(authInfo?.extra?.userId as number), {
	// The message can quote what was sent, and someone may have put their key in the wrong place.
	onerror: ({ message }) =>
		console.error(`An app's request to /mcp failed: ${withoutKeys(message)}`)
});

function serverFor(userId: number) {
	const server = new McpServer(
		{ name: 'macronaut', title: 'Macronaut', version: '1.0.0' },
		{ instructions: "Macronaut is this person's own food log. It can be read but not changed." }
	);

	server.registerTool(
		'read_day',
		{
			title: 'Read a day',
			description:
				"Reads one day of this person's food log: what they ate at each meal, the day's totals and " +
				'their goals for it. Leave the date out for today. A value given as "unknown" was never ' +
				"recorded, so say it's unknown and don't treat it as zero. When a total is incomplete, say so.",
			inputSchema: dayInput,
			outputSchema: dayOutput,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false
			},
			scopeChallenge: requireScopes(READ_LOG)
		},
		({ date }) => {
			const day = readDay(getDb(), userId, date);
			return { content: [{ type: 'text', text: JSON.stringify(day) }], structuredContent: day };
		}
	);
	return server;
}
