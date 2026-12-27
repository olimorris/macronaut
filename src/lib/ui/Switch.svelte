<!-- A segmented control: one of a few. -->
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
		--gap: 3px;

		display: flex;
		padding: var(--gap);
		border-radius: var(--radius-tile);
		background: var(--color-track);
	}

	label {
		position: relative;
		flex: 1;
		display: grid;
		place-items: center;
		min-width: 0;
		min-height: var(--tap);
		padding: 0 var(--space-1);
		border: 2px solid transparent;
		border-radius: calc(var(--radius-tile) - var(--gap));
		font-size: var(--text-label);
		font-weight: 500;
		text-align: center;
		cursor: pointer;
	}

	/* The radio covers its segment, unseen, so the whole segment can be pressed. */
	input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	label:has(input:checked) {
		border-color: var(--color-main);
		background: var(--color-card);
		color: var(--color-main);
		font-weight: 700;
	}

	label:has(input:focus-visible) {
		outline: 3px solid var(--color-main);
		outline-offset: 2px;
	}
</style>
