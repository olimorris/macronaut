<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	type Props = Omit<HTMLInputAttributes, 'value'> & {
		/** `search` is the outlined box. `row` is a Settings row, with the value on the right. */
		variant: 'search' | 'row';
		/** Shown in a row. A search box only reads it to screen readers. */
		label: string;
		value?: string;
	};

	const uid = $props.id();

	let { variant, label, value = $bindable(''), id = uid, ...rest }: Props = $props();
</script>

<div class={['field', variant]}>
	<label for={id} class={{ 'visually-hidden': variant === 'search' }}>{label}</label>
	<input type="text" {...rest} {id} bind:value />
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
		gap: var(--space-3);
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

	@media (min-width: 768px) {
		.search input {
			height: 3.25rem;
			padding: 0 18px;
			border-radius: var(--radius-medium);
			font-size: var(--text-medium);
		}
	}
</style>
