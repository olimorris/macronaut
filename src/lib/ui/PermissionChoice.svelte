<script lang="ts">
	import Card from './Card.svelte';

	interface Props {
		legend: string;
		permissions: readonly { scope: string; label: string; meaning: string }[];
		/** The scope that's selected to start with. The first permission's, unless it's given. */
		selected?: string;
		/** The ID of the form it's sent with, when it isn't inside it. */
		form?: string;
	}

	const uid = $props.id();

	let { legend, permissions, selected, form }: Props = $props();
</script>

<fieldset>
	<legend>{legend}</legend>
	<Card rows>
		{#each permissions as { scope, label, meaning }, index (scope)}
			<!-- `defaultChecked` is what the form goes back to when it's reset. -->
			<div class="option">
				<input
					type="radio"
					id="{uid}-{index}"
					name="scope"
					value={scope}
					{form}
					defaultChecked={scope === (selected ?? permissions[0].scope)}
					aria-describedby="{uid}-{index}-meaning"
				/>
				<div>
					<label for="{uid}-{index}">{label}</label>
					<p id="{uid}-{index}-meaning">{meaning}</p>
				</div>
			</div>
		{/each}
	</Card>
</fieldset>

<style>
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: var(--gap-cards);
		padding: 0;
		font-size: var(--text-section);
		font-weight: 700;
	}

	.option {
		position: relative;
		display: flex;
		gap: var(--space-3);
		padding: var(--space-3-5) 0;
	}

	.option + .option {
		border-top: 1px solid var(--color-line);
	}

	input {
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
		margin: 0;
		accent-color: var(--color-main);
	}

	label {
		font-weight: 700;
		cursor: pointer;
	}

	/* Covers the whole option, so that it can all be pressed. */
	label::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
	}
</style>
