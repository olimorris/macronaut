/**
 * Runs a search as text is typed, and only shows the answer for the latest text. An older answer
 * that arrives late is dropped. Empty text shows nothing, without a search.
 */
export function latestOnly<Result>(
	search: (query: string, signal: AbortSignal) => Promise<Result>,
	show: (answer: { query: string; result: Result | 'failed' } | null) => void,
	delay = 150
) {
	let latest = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let running: AbortController | undefined;

	return (query: string) => {
		const turn = ++latest;
		clearTimeout(timer);
		running?.abort();
		if (!query.trim()) return show(null);

		timer = setTimeout(async () => {
			running = new AbortController();
			let result: Result | 'failed';
			try {
				result = await search(query, running.signal);
			} catch {
				result = 'failed';
			}
			if (turn === latest) show({ query, result });
		}, delay);
	};
}
