/** What the server, the service worker and the pages agree on. */
import type { DayData } from '#lib/server/offline/days.ts';

/**
 * The format of a saved day. Raise it whenever `DayData` changes, so that a copy saved by another
 * version is thrown away instead of being shown wrongly.
 */
export const FORMAT = 1;

/** What `/api/days` answers. */
export interface DaysReply {
	format: number;
	/** The seven days ending on the person's today. */
	days: DayData[];
}

/**
 * On every reply Macronaut makes itself: the ID of the account it's for, or `NOBODY`. A reply
 * without it came from something in between, such as a proxy.
 */
export const ACCOUNT_HEADER = 'x-macronaut-account';
export const NOBODY = 'none';
