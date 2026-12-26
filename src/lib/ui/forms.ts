import { enhance } from '$app/forms';

/**
 * Sends a form without reloading the page: `<form method="POST" {@attach sendForm()}>`.
 *
 * If a field comes back with an error, it's focused. Screen readers then read the error each time,
 * even when it's the same as the last one.
 */
export const sendForm = () =>
	enhance(({ formElement }) => async ({ update }) => {
		await update();
		formElement.querySelector<HTMLElement>('[aria-invalid]')?.focus();
	});
