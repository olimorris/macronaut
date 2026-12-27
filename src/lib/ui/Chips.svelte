<!-- A few common answers, such as amounts. Picking one fills in what's beside it. -->
<script lang="ts" generics="Value extends string | number">
	interface Props {
		/** Names the group for screen readers. */
		label: string;
		options: { value: Value; label: string }[];
		/** Nothing is selected while it isn't one of the options. */
		value?: Value | null;
		onchange?: (value: Value) => void;
	}

	let { label, options, value = $bindable(), onchange }: Props = $props();

	function pick(picked: Value) {
		value = picked;
		onchange?.(picked);
	}
</script>

<div class="chips" role="group" aria-label={label}>
	{#each options as option (option.value)}
		<button type="button" aria-pressed={value === option.value} onclick={() => pick(option.value)}>
			{option.label}
		</button>
	{/each}
</div>

<style>
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	button {
		min-width: var(--tap);
		min-height: var(--tap);
		padding: 0 var(--space-3-5);
		border: 0;
		border-radius: var(--radius-button-short);
		/* Drawn inside, so a chip stays the same size when it's selected. */
		box-shadow: inset 0 0 0 1.5px var(--color-field);
		background: transparent;
		color: var(--color-text);
		font-size: var(--text-label);
		font-weight: 500;
	}

	button[aria-pressed='true'] {
		box-shadow: inset 0 0 0 2px var(--color-main);
		background: var(--color-tint);
		color: var(--color-main);
		font-weight: 700;
	}
</style>
