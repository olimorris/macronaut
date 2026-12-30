import type { ActionResult } from '$app/forms';
import { enhance } from '$app/forms';
import { lostConnection } from '#lib/offline/connection.svelte.ts';
import { notice } from './log.svelte.ts';

/** How long the server has to answer, in milliseconds. */
const WAIT = 10_000;

const NOT_SAVED = "That wasn't saved. Check your connection, then try again.";
/** For a form that doesn't save anything, such as signing in. */
export const UNREACHABLE = "Couldn't reach Macronaut. Check your connection, then try again.";

interface Options {
	reset?: boolean;
	/** Said when the server can't be reached. */
	problem?: string;
	/** Called when the server can't be reached, to put back what the form showed. */
	onlost?: () => void;
}

/**
 * Sends a form without reloading the page: `<form method="POST" {@attach sendForm()}>`.
 *
 * If a field comes back with an error, it's focused. Screen readers then read the error each time,
 * even when it's the same as the last one.
 *
 * A form that goes through is emptied, unless `reset` is false. If the server can't be reached, the
 * page says so and keeps what was typed.
 */
export const sendForm = ({ reset = true, problem = NOT_SAVED, onlost }: Options = {}) =>
	enhance(({ formElement, controller }) => {
		const lost = async () => {
			onlost?.();
			await notSent(problem);
		};
		notice.problem = null;
		const timer = setTimeout(() => {
			// SvelteKit says nothing about a request that's stopped.
			controller.abort();
			lost();
		}, WAIT);

		return async ({ result, update }) => {
			clearTimeout(timer);
			if (wasLost(result)) return lost();
			await update({ reset });
			formElement.querySelector<HTMLElement>('[aria-invalid]')?.focus();
		};
	});

/** Whether a form never got to the server. An error from Macronaut itself has a status. */
export const wasLost = (result: ActionResult) =>
	result.type === 'error' && result.status === undefined;

export async function notSent(problem = NOT_SAVED) {
	notice.problem = problem;
	notice.lastChange = null;
	await lostConnection();
}
