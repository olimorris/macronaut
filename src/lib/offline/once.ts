/** Runs `work` one at a time. If it's asked for while it's running, it runs once more afterwards. */
export function oneAtATime(work: () => Promise<unknown>): () => Promise<void> {
	let running: Promise<void> | undefined;
	let again = false;
	return () => {
		again = running !== undefined;
		running ??= (async () => {
			do {
				again = false;
				await work().catch(() => {});
			} while (again);
			running = undefined;
		})();
		return running;
	};
}
