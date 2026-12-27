/** What to run or paste so that each tool sends the key to `/mcp`. */
export function setupFor(mcp: string, key: string) {
	return {
		// `--header` takes several values, so it goes last.
		claudeCode: `claude mcp add --transport http --scope user macronaut ${mcp} --header "Authorization: Bearer ${key}"`,
		codex: `export MACRONAUT_KEY="${key}"
codex mcp add macronaut --url ${mcp} --bearer-token-env-var MACRONAUT_KEY`,
		codexConfig: `[mcp_servers.macronaut]
url = "${mcp}"
bearer_token_env_var = "MACRONAUT_KEY"`,
		/** For any other tool. */
		address: mcp,
		header: `Authorization: Bearer ${key}`
	};
}

/** What to paste into each field of IFTTT's "Make a web request". IFTTT fills in the {{ }} parts. */
export function iftttSetup(origin: string, username: string, code: string) {
	// IFTTT gives {{ }} and <<< >>> a meaning of its own, and a username can have them in it.
	const name = JSON.stringify(username).replace(
		/[{}<>]/g,
		(character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`
	);
	return {
		url: `${origin}/api/weight`,
		method: 'POST',
		contentType: 'application/json',
		headers: `Authorization: Bearer ${code}`,
		body: `{"username": ${name}, "weight": "{{Weight}}", "unit": "{{Unit}}", "time": "{{DateAndTime}}"}`
	};
}
