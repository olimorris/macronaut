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

/** The same values as one request, to paste to whatever will build it or explain how. */
export function iftttPrompt(setup: ReturnType<typeof iftttSetup>) {
	return `Create an IFTTT Applet that sends my weight to Macronaut, my food and weight log. When Withings has a new weight, it makes a web request.

If This: the Withings trigger "When I have a new weight". Set the weight unit to kilograms.
Then That: the Webhooks action "Make a web request", with these values exactly as written, backslashes included:

URL:
${setup.url}

Method:
${setup.method}

Content Type:
${setup.contentType}

Additional Headers:
${setup.headers}

Body:
${setup.body}

The parts of the body in double curly brackets are IFTTT's own ingredients. Keep them as ingredients, not plain text, and keep the quotes around them.

Make this if you can. If you can't, walk me through it one step at a time.

Once it's saved, help me check two things:
1. The saved body still shows {{Weight}}, {{Unit}} and {{DateAndTime}} as ingredients.
2. After I next weigh myself, the code under Scale in Macronaut's Settings > Connections no longer says "Never used". IFTTT can take up to an hour, depending on my plan.`;
}
