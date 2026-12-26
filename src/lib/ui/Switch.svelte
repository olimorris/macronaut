<script lang="ts" generics="Value extends string">
	interface Option {
		value: Value;
		label: string;
	}

	interface Props {
		/** Names the group for screen readers. */
		label: string;
		options: [Option, Option] | [Option, Option, Option] | [Option, Option, Option, Option];
		/** Nothing is selected while this is undefined. */
		value?: Value;
		onchange?: (value: Value) => void;
		/** The field's name, when the switch is part of a form that's sent. */
		name?: string;
	}

	const uid = $props.id();

	let { label, options, value = $bindable(), onchange, name = uid }: Props = $props();

	function select(selected: Value) {
		value = selected;
		onchange?.(selected);
	}
</script>

<!-- Native radio buttons, so arrow keys and the selected state work without extra code. -->
<div class="switch" role="radiogroup" aria-label={label}>
	{#each options as option (option.value)}
		<label>
			<input
				type="radio"
				{name}
				value={option.value}
				checked={value === option.value}
				onchange={() => select(option.value)}
			/>
			<span>{option.label}</span>
		</label>
	{/each}
</div>

<style>
	.switch {
		display: flex;
		gap: var(--space-1);
		padding: var(--space-1);
		border-radius: var(--radius-large);
		background: var(--color-soft);
	}

	label {
		position: relative;
		flex: 1;
		display: grid;
		place-items: center;
		min-height: 3rem;
		border-radius: var(--radius-small);
		color: var(--color-quiet);
		font-size: var(--text-base);
		font-weight: 600;
		text-align: center;
		cursor: pointer;
	}

	/* The radio covers its segment, unseen, so the whole segment can be pressed. */
	input {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	label:has(input:checked) {
		background: var(--color-accent);
		color: var(--color-on-accent);
	}

	label:has(input:focus-visible) {
		outline: 2px solid var(--color-accent);
		outline-offset: 2px;
	}
</style>
