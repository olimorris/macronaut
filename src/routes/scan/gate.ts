/** Which of the barcodes in the camera's pictures to act on. */

/**
 * How many pictures in a row have to miss a held barcode before it counts as taken away: about a
 * second and a half. Fewer can just be blur.
 */
export const AWAY = 8;

export function makeGate() {
	let last: string | null = null;
	/** The barcode that was just added, while it's still in view. */
	let held: string | null = null;
	let missed = 0;

	return {
		/** Doesn't pass this barcode on again until it's been out of view. */
		hold(barcode: string) {
			held = barcode;
			missed = 0;
			last = null;
		},
		/** The pictures stopped, so the next one doesn't follow on from the last. */
		stopped() {
			last = null;
		},
		/** Takes what's in the next picture, and returns true if it should be looked up. */
		sees(barcode: string | null) {
			if (held !== null && barcode === held) {
				missed = 0;
				last = null;
				return false;
			}
			if (held !== null && ++missed >= AWAY) held = null;
			// Seen twice running, because a blurred picture can be misread.
			const read = barcode !== null && barcode === last;
			last = read ? null : barcode;
			if (read) held = null;
			return read;
		}
	};
}

export type Gate = ReturnType<typeof makeGate>;
