<!-- One macro: a tile on a phone and a desktop, and a bar beside the bowl on a folding phone. -->
<script lang="ts" module>
	/** After any total that some values are missing from. */
	export { orMore };
</script>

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
	let over = $derived(target !== null && amount > target);
</script>

{#snippet orMore()}
	<span aria-hidden="true">+</span><span class="visually-hidden">&nbsp;or more</span>
{/snippet}

<div class="macro">
	<span class="name">{name}</span>
	<span class="value">
		<b>
			{amount}{#if incomplete}{@render orMore()}{/if}
		</b>
		<span class="out-of">
			{#if target !== null}
				<span aria-hidden="true">/</span><span class="visually-hidden">of</span>
				{target}
			{/if}
			g
		</span>
	</span>
	{#if target !== null}
		<!-- The words around it say the same. -->
		<div class="track" aria-hidden="true">
			<div
				class={['fill', { over }]}
				style:width="{percent}%"
				style:background-color="var(--color-{colour})"
			></div>
		</div>
		{#if over}
			<span class="excess">{amount - target} g over</span>
		{/if}
	{/if}
</div>

<style>
	.macro {
		display: flex;
		flex-direction: column;
		min-width: 0;
		padding: 0.625rem var(--space-1-5) var(--space-3);
		border-radius: var(--radius-tile);
		background: var(--color-tile);
		font-size: var(--text-second);
	}

	.name {
		font-weight: 600;
	}

	/* An amount and its target stay on one line. The sizes leave room for three digits each and a +. */
	.value {
		white-space: nowrap;
	}

	b {
		font-size: var(--text-meal);
		font-weight: 700;
		letter-spacing: -0.01em;
	}

	.track {
		height: 6px;
		margin-top: var(--space-1-5);
		overflow: hidden;
		border-radius: var(--radius-bar);
		background: var(--color-groove);
	}

	.fill {
		height: 100%;
		border-radius: var(--radius-bar);
	}

	.over {
		background-image: repeating-linear-gradient(
			120deg,
			transparent 0 5px,
			var(--color-card) 5px 7px
		);
	}

	.excess {
		font-weight: 700;
		line-height: 1.25rem;
	}

	:global(:root[data-layout]) {
		.macro {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			gap: 0 var(--space-2);
			padding: 0;
			border-radius: 0;
			background: none;
		}

		.value {
			font-weight: 500;
			white-space: normal;
		}

		b {
			font-size: inherit;
			letter-spacing: normal;
		}

		/* Kept whole, so that a narrow bar only breaks before the target. */
		.out-of {
			white-space: nowrap;
		}

		.track {
			grid-column: 1 / -1;
		}

		.excess {
			grid-column: 1 / -1;
			text-align: right;
		}
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .macro {
			padding-inline: var(--space-1);
		}

		:global(:where(:root:not([data-layout='split']))) .value {
			letter-spacing: -0.01em;
		}

		:global(:where(:root:not([data-layout='split']))) b {
			font-size: var(--text-section);
		}
	}
</style>
