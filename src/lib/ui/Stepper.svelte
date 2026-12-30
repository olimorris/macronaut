<!-- An amount to nudge up and down, or type in. -->
<script lang="ts">
	import { editable, parseNumber } from './format.ts';
	import Icon from './Icon.svelte';
	import { less, more } from './portion.ts';

	interface Props {
		/** Names the number for screen readers, such as "Amount in g". */
		label: string;
		/** Null while what's typed isn't a number above zero. */
		value: number | null;
		/** Shown after the number. */
		unit?: string;
		/** How far a press goes: 10 for g and ml, 1 for oz and fl oz, 0.1 for a weight. */
		step?: number;
		/** The field's name, when it's part of a form that's sent. */
		name?: string;
	}

	let { label, value = $bindable(), unit, step = 10, name }: Props = $props();

	const uid = $props.id();

	const read = (text: string) => parseNumber(text) || null;

	let typed = $state<string>();
	/** Kept as it was typed, such as "80.", until something else changes the number. */
	let text = $derived(typed !== undefined && read(typed) === value ? typed : editable(value));
	/** What a press came to, because screen readers only say the button's name. */
	let said = $state('');

	function press(next: number) {
		typed = undefined;
		value = next;
		said = `${editable(next)} ${unit ?? ''}`;
	}
</script>

<div class="stepper">
	<button
		type="button"
		aria-label="Less"
		disabled={value === null || less(value, step) === value}
		onclick={() => press(less(value!, step))}
	>
		<Icon name="minus" />
	</button>
	<label for={uid}>
		<span class="visually-hidden">{label}</span>
		<input
			id={uid}
			{name}
			type="text"
			inputmode="decimal"
			autocomplete="off"
			size={Math.max(text.length, 1)}
			aria-invalid={value === null ? 'true' : undefined}
			value={text}
			oninput={(event) => {
				typed = event.currentTarget.value;
				value = read(typed);
				said = '';
			}}
		/>
		{#if unit}<span aria-hidden="true">{unit}</span>{/if}
	</label>
	<button type="button" aria-label="More" onclick={() => press(more(value ?? 0, step))}>
		<Icon name="plus" />
	</button>
	<span class="visually-hidden" role="status">{said}</span>
</div>

<style>
	.stepper {
		position: relative;
		display: flex;
		align-items: center;
		padding: var(--space-1);
		border-radius: var(--radius-stepper);
		background: var(--color-track);
	}

	button {
		display: grid;
		flex: none;
		place-items: center;
		width: 3.75rem;
		height: var(--height-button);
		border: 0;
		border-radius: var(--radius-tile);
		background: var(--color-card);
		color: var(--color-main);
	}

	button:disabled {
		background: transparent;
		color: var(--color-quiet);
		cursor: default;
	}

	/* All of the middle can be tapped to type. */
	label {
		flex: 1;
		align-self: stretch;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
		min-width: 0;
		font-size: var(--text-section);
		font-weight: 600;
		cursor: text;
	}

	input {
		min-width: 2ch;
		max-width: 7ch;
		height: var(--tap);
		field-sizing: content;
		padding: 0;
		border: 0;
		border-radius: var(--radius-input-small);
		background: transparent;
		color: var(--color-text);
		font-size: var(--text-title);
		font-weight: 700;
		text-align: right;
	}

	input[aria-invalid] {
		text-decoration: underline wavy var(--color-danger);
	}

	/* An empty one has nothing to underline. */
	input[aria-invalid]:not(:focus-visible) {
		box-shadow: inset 0 -2px var(--color-danger);
	}
</style>
