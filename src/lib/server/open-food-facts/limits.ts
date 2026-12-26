/** Allows so many requests in any minute, counted across everyone on the install. */
export class MinuteLimit {
	/** When each request in the last minute was made, oldest first. */
	#made: number[] = [];

	constructor(readonly perMinute: number) {}

	/** Counts a request and returns true, or returns false if it mustn't be made. */
	take() {
		// Not the time of day, which can be set back.
		const now = performance.now();
		this.#made = this.#made.filter((at) => now - at <= 60_000);
		if (this.#made.length >= this.perMinute) return false;
		this.#made.push(now);
		return true;
	}

	/** For tests, which share the server's memory. */
	reset() {
		this.#made = [];
	}
}

/** Open Food Facts allows this many from one address. Going over can get the address banned. */
export const productLimit = new MinuteLimit(15);
export const searchLimit = new MinuteLimit(10);
