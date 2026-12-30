<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import Icon from './Icon.svelte';

	type Props = Omit<HTMLInputAttributes, 'value'> & {
		/**
		 * `search` is the round box. `row` has its label on the left, for a list of values such as
		 * nutrients, where an empty one can have the placeholder "Unknown". `form` has its label above.
		 */
		variant: 'search' | 'row' | 'form';
		/** Shown in a row or form. A search box only reads it to screen readers. */
		label: string;
		value?: string;
		/** What a `row` is measured in, shown after its value. The label doesn't need to say it too. */
		unit?: string;
		/** Help shown under the label of a `form` field. */
		hint?: string;
		/** What's wrong with the value, shown under a `form` or `row` field and read out. */
		error?: string;
	};

	const uid = $props.id();

	let {
		variant,
		label,
		value = $bindable(''),
		unit,
		hint,
		error,
		id = uid,
		...rest
	}: Props = $props();

	let describedBy = $derived(
		[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
	);
</script>

<div class={['field', variant]}>
	{#if variant === 'search'}<Icon name="search" size={20} />{/if}
	<label for={id} class={{ 'visually-hidden': variant === 'search' }}>
		{label}{#if unit}<span class="visually-hidden">, {unit}</span>{/if}
	</label>
	{#if hint}
		<p id="{id}-hint" class="hint">{hint}</p>
	{/if}
	<input
		type="text"
		aria-describedby={describedBy}
		aria-invalid={error ? 'true' : undefined}
		{...rest}
		{id}
		bind:value
	/>
	{#if unit}<span class="unit" aria-hidden="true">{unit}</span>{/if}
	{#if variant !== 'search'}
		<!-- Always here, because screen readers only announce changes to an alert they know about. -->
		<div id="{id}-error" class="error" role="alert">
			{#if error}<Icon name="warning" size={18} />{error}{/if}
		</div>
	{/if}
</div>

<style>
	input {
		min-width: 0;
		border: 1.5px solid var(--color-field);
		background: var(--color-card);
		color: var(--color-text);
		font-size: var(--text-section);
	}

	input::placeholder {
		color: var(--color-quiet);
		opacity: 1;
	}

	input[aria-invalid] {
		border: 2px solid var(--color-danger);
	}

	.search {
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		min-height: var(--height-button);
		padding: 0 var(--space-3-5);
		border: 1.5px solid var(--color-field);
		border-radius: var(--radius-button);
		background: var(--color-card);
		color: var(--color-quiet);
	}

	.search:focus-within {
		outline: 3px solid var(--color-main);
		outline-offset: 2px;
	}

	/* The box around it shows the focus. */
	.search input {
		flex: 1;
		align-self: stretch;
		padding: 0;
		border: 0;
		background: transparent;
		outline: 0;
	}

	.row {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0 var(--space-2);
		min-height: var(--height-button);
		padding: var(--space-1) 0;
		border-bottom: 1px solid var(--color-line);
	}

	.row:last-child {
		border-bottom: 0;
	}

	.row label {
		flex: 1;
		font-weight: 500;
	}

	.row input {
		width: 6.5rem;
		height: var(--tap);
		padding: 0 10px;
		border-radius: var(--radius-input-small);
		text-align: right;
		font-weight: 600;
	}

	.row input::placeholder {
		font-size: var(--text-label);
		font-weight: 400;
	}

	/* "fl oz" is wider than the rest. */
	.unit {
		min-width: 1.875rem;
		white-space: nowrap;
		color: var(--color-quiet);
	}

	.form {
		display: flex;
		flex-direction: column;
		gap: var(--space-1-5);
	}

	.form label {
		font-size: var(--text-label);
		font-weight: 600;
	}

	.form input {
		width: 100%;
		height: var(--height-button);
		padding: 0 var(--space-3-5);
		border-radius: var(--radius-input);
	}

	/* iOS sizes its own date and time boxes, which makes them wider than the space they're given. */
	/* `:global`, or Svelte sees only the `type="text"` below and drops the rule. */
	input:global([type='date']),
	input:global([type='time']) {
		-webkit-appearance: none;
		appearance: none;
		box-sizing: border-box;
		max-width: 100%;
	}

	.hint {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-second);
	}

	.error {
		display: flex;
		align-items: center;
		gap: var(--space-1-5);
		color: var(--color-danger);
		font-size: var(--text-label);
		font-weight: 600;
	}

	.row .error {
		justify-content: flex-end;
		width: 100%;
		padding: var(--space-1) 0 var(--space-2);
	}

	.error:not(:has(*)) {
		display: none;
	}
</style>
