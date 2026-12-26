/** What to run or paste so that each tool sends the key to `/mcp`. */
export function setupFor(mcp: string, key: string) {
	return {
		// `--header` takes several values, so it goes last.
		claudeCode: `claude mcp add --transport http --scope user macronaut ${mcp} --header "Authorization: Bearer ${key}"`,
		codex: `export MACRONAUT_KEY="${key}"
codex mcp add macronaut --url ${mcp} --bearer-token-env-var MACRONAUT_KEY`,
		codexConfig: `[mcp_servers.macronaut]
url = "${mcp}"
bearer_token_env_var = "MACRONAUT_KEY"`
	};
}
