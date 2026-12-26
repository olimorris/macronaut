import { enhance } from '$app/forms';

/**
 * Sends a form without reloading the page: `<form method="POST" {@attach sendForm()}>`.
 *
 * If a field comes back with an error, it's focused. Screen readers then read the error each time,
 * even when it's the same as the last one.
 *
 * A form that goes through is emptied, unless `reset` is false.
 */
export const sendForm = ({ reset = true } = {}) =>
	enhance(({ formElement }) => async ({ update }) => {
		await update({ reset });
		formElement.querySelector<HTMLElement>('[aria-invalid]')?.focus();
	});
