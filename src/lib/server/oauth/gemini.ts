/**
 * Gemini, the built-in app with no fixed ID. Google makes one for each connection or person, and
 * publishes a document at it, so it's known by the exact shape of its ID. Google doesn't document
 * any of this. See ADR 0065.
 */
const ID =
	/^https:\/\/accountlinking\.google\.com\/clientidmetadata\/user_bound_provider\/(user_bound_custom-mcp-[0-9a-f]{24})$/;

export const isGemini = (id: string) => ID.test(id);

/** The only address Gemini is answered at. It ends in the same characters as the ID. */
const redirectAddress = (id: string) =>
	`https://oauth-redirect.googleusercontent.com/r/${ID.exec(id)![1]}`;

/**
 * Fetches what an app publishes about itself, for `oidc-provider`. Gemini's is changed before the
 * library reads it:
 * - `scope` goes, because the library refuses a document that names any. The request has its own
 * - of its six redirect addresses, only the one above stays. Any other is then unknown to the
 *   library, which never redirects to it, even to report another fault
 * - it's called Gemini, because the document says Google
 */
export const fetchDetails: typeof fetch = async (url, options) => {
	const response = await fetch(url, options);
	const id = String(url);
	if (!isGemini(id) || response.status !== 200) return response;

	// If this throws, the library treats it as a failed fetch.
	const details = await response.json();
	delete details.scope;
	const address = redirectAddress(id);
	details.redirect_uris = details.redirect_uris.filter((listed: unknown) => listed === address);
	details.client_name = 'Gemini';
	return new Response(JSON.stringify(details), { headers: response.headers });
};
