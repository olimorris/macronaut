<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	type Props = Omit<HTMLInputAttributes, 'value'> & {
		/**
		 * `search` is the outlined box. `row` is a Settings row, with the value on the right.
		 * `form` has its label above, for forms that are filled in and sent.
		 */
		variant: 'search' | 'row' | 'form';
		/** Shown in a row or form. A search box only reads it to screen readers. */
		label: string;
		value?: string;
		/** Help shown under the label of a `form` field. */
		hint?: string;
		/** What's wrong with the value, shown under a `form` or `row` field and read out. */
		error?: string;
	};

	const uid = $props.id();

	let { variant, label, value = $bindable(''), hint, error, id = uid, ...rest }: Props = $props();

	let describedBy = $derived(
		[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
	);
</script>

<div class={['field', variant]}>
	<label for={id} class={{ 'visually-hidden': variant === 'search' }}>{label}</label>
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
	{#if variant !== 'search'}
		<!-- Always here, because screen readers only announce changes to an alert they know about. -->
		<div id="{id}-error" class="error" role="alert">{error}</div>
	{/if}
</div>

<style>
	input {
		min-width: 0;
		background: var(--color-bg);
		color: var(--color-text);
	}

	input::placeholder {
		color: var(--color-quiet);
	}

	.search {
		display: flex;
		flex: 1;
		min-width: 0;
	}

	.search input {
		flex: 1;
		height: 3.5rem;
		padding: 0 var(--space-4);
		border: 2px solid var(--color-accent);
		border-radius: var(--radius-large);
		font-size: var(--text-large);
	}

	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		column-gap: var(--space-3);
		border-bottom: 1px solid var(--color-line);
		font-size: var(--text-large);
	}

	.row:last-child {
		border-bottom: 0;
	}

	.row input {
		width: 6rem;
		height: 3.25rem;
		padding: 0;
		border: 0;
		text-align: right;
		font-weight: 600;
	}

	.form {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.form label {
		font-size: var(--text-base);
		font-weight: 600;
	}

	.form input {
		height: 3.25rem;
		padding: 0 var(--space-4);
		border: 1px solid var(--color-quiet);
		border-radius: var(--radius-medium);
		font-size: var(--text-medium);
	}

	.form input[aria-invalid] {
		border: 2px solid var(--color-text);
	}

	.hint {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-small);
		line-height: 1.4;
	}

	.error {
		font-size: var(--text-small);
		font-weight: 600;
		line-height: 1.4;
	}

	.row .error {
		width: 100%;
		padding-bottom: var(--space-2);
		text-align: right;
	}

	.form .error:empty,
	.row .error:empty {
		display: none;
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .search input {
			height: 3.25rem;
			padding: 0 18px;
			border-radius: var(--radius-medium);
			font-size: var(--text-medium);
		}
	}
</style>
