/** What the server, the service worker and the pages agree on. */
import type { OftenFoods } from '#lib/server/log/often.ts';
import type { MealToLog } from '#lib/server/meals/index.ts';
import type { DayData } from '#lib/server/offline/days.ts';

/**
 * The format of a saved day. Raise it whenever `DayData` changes, so that a copy saved by another
 * version is thrown away instead of being shown wrongly.
 */
export const FORMAT = 3;

/** What `/api/days` answers. */
export interface DaysReply {
	format: number;
	/** The seven days ending on the person's today. */
	days: DayData[];
}

/** As `FORMAT`, for `Lists`. */
export const LISTS_FORMAT = 1;

/** What `/api/lists` answers: everything that can be added without a connection. */
export interface Lists {
	format: number;
	often: OftenFoods;
	meals: MealToLog[];
}

/**
 * On every reply Macronaut makes itself: the ID of the account it's for, or `NOBODY`. A reply
 * without it came from something in between, such as a proxy.
 */
export const ACCOUNT_HEADER = 'x-macronaut-account';
export const NOBODY = 'none';
