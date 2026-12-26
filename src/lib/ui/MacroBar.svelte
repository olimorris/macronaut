<script lang="ts">
	interface Props {
		name: string;
		/** Grams eaten. */
		amount: number;
		/** Grams aimed for. */
		target: number;
		colour: 'protein' | 'carbs' | 'fat';
	}

	let { name, amount, target, colour }: Props = $props();

	let percent = $derived(target > 0 ? Math.round(Math.min(amount / target, 1) * 100) : 0);
</script>

<div class="macro">
	<!-- Screen readers get the same words from the bar itself. -->
	<div class="words" aria-hidden="true">
		<span class="name">{name}</span>
		<span class="amount">{amount} / {target} g</span>
	</div>
	<div
		class="track"
		role="progressbar"
		aria-label={name}
		aria-valuemin="0"
		aria-valuemax={target}
		aria-valuenow={Math.min(amount, target)}
		aria-valuetext="{amount} of {target} g"
	>
		<div class="fill" style:width="{percent}%" style:background="var(--color-{colour})"></div>
	</div>
</div>

<style>
	.macro {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: var(--text-small);
	}

	.words {
		display: flex;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.name {
		font-weight: 600;
	}

	.amount {
		color: var(--color-quiet);
	}

	.track {
		height: 6px;
		border-radius: var(--radius-pill);
		background: var(--color-line);
	}

	.fill {
		height: 100%;
		border-radius: var(--radius-pill);
	}

	@media (min-width: 768px) {
		.macro {
			gap: var(--space-2);
			font-size: var(--text-base);
		}

		.track {
			height: 8px;
		}
	}
</style>
