<script lang="ts">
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
</fieldset>

<style>
	fieldset {
		display: flex;
		flex-direction: column;
		max-width: 32rem;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		padding: 0;
		font-size: var(--text-base);
		font-weight: 600;
	}

	.option {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
		padding: var(--space-3) 0;
	}

	.option + .option {
		border-top: 1px solid var(--color-line);
	}

	input {
		flex: none;
		width: 1.25rem;
		height: 1.25rem;
		margin: 0.1rem 0 0;
		accent-color: var(--color-accent);
	}

	label {
		font-size: var(--text-large);
		font-weight: 600;
		cursor: pointer;
	}

	p {
		margin: var(--space-1) 0 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		line-height: 1.45;
	}
</style>
