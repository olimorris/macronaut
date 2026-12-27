<script lang="ts">
	interface Props {
		name: string;
		/** Grams eaten. */
		amount: number;
		/** Grams aimed for. Without one, only the amount eaten shows. */
		target: number | null;
		/** True when some amounts are unknown, so `amount` may be too low. */
		incomplete?: boolean;
		colour: 'protein' | 'carbs' | 'fat';
	}

	let { name, amount, target, incomplete = false, colour }: Props = $props();

	let percent = $derived(target ? Math.round(Math.min(amount / target, 1) * 100) : 0);
</script>

<div class="macro">
	<!-- With a bar, screen readers get the same words from the bar itself. -->
	<div class="words" aria-hidden={target === null ? undefined : 'true'}>
		<span class="name">{name}</span>
		<span class="amount">{amount}{target === null ? '' : ` / ${target}`} g</span>
	</div>
	{#if target !== null}
		<div
			class="track"
			role="progressbar"
			aria-label={name}
			aria-valuemin="0"
			aria-valuemax={target}
			aria-valuenow={Math.min(amount, target)}
			aria-valuetext="{amount} of {target} g{incomplete ? ', incomplete' : ''}"
		>
			<div class="fill" style:width="{percent}%" style:background="var(--color-{colour})"></div>
		</div>
	{/if}
	{#if incomplete}
		<span class="amount">Incomplete</span>
	{/if}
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
		background: var(--color-track);
	}

	.fill {
		height: 100%;
		border-radius: var(--radius-pill);
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .macro {
			gap: var(--space-2);
			font-size: var(--text-base);
		}

		:global(:where(:root:not([data-layout='split']))) .track {
			height: 8px;
		}
	}
</style>
