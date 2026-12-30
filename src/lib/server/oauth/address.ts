/**
 * The addresses apps are given. They all come from `ORIGIN`, never from a request, because anyone
 * can put another host in a request's headers.
 */
export interface Addresses {
	/** Where people open Macronaut, such as https://macronaut.example.com. Also the OAuth issuer. */
	origin: string;
	/** What someone types into Claude, ChatGPT or Gemini. A token only works for this. */
	mcp: string;
	mcpMetadata: string;
}

/** Undefined when `ORIGIN` isn't set, which turns connecting apps off. */
export function appAddresses(): Addresses | undefined {
	if (!process.env.ORIGIN) return;
	const { origin } = new URL(process.env.ORIGIN);
	return {
		origin,
		mcp: `${origin}/mcp`,
		mcpMetadata: `${origin}/.well-known/oauth-protected-resource/mcp`
	};
}

/** Says in the server's log if apps can't connect, and what to do about it. */
export function reportIfAppsAreOff() {
	if (appAddresses()) return;
	console.log(
		"Connecting apps such as Claude, ChatGPT and Gemini is off, because ORIGIN isn't set. To turn it on, " +
			'set ORIGIN to the address people open, such as https://macronaut.example.com, and restart.'
	);
}

/** The answer from every address an app calls while connecting apps is off. */
export const appsOffResponse = () =>
	Response.json(
		{ error: 'temporarily_unavailable', error_description: 'Connecting apps is turned off here' },
		{ status: 503 }
	);
