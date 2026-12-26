<script lang="ts">
	interface Props {
		/** kcal eaten. */
		eaten: number;
		/** kcal aimed for. Without one, the ring only shows calories eaten. */
		target: number | null;
		/** True when some calories are unknown, so `eaten` may be too low. */
		incomplete?: boolean;
		size?: 'phone' | 'desktop';
		/** Shows calories eaten instead of calories left. Pressing the ring swaps it. */
		showEaten?: boolean;
	}

	let {
		eaten,
		target,
		incomplete = false,
		size = 'phone',
		showEaten = $bindable(false)
	}: Props = $props();

	const RADIUS = 78;
	const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

	const format = (kcal: number) => Math.round(kcal).toLocaleString('en-GB');

	let left = $derived(Math.round(target ?? 0) - Math.round(eaten));
	let over = $derived(left < 0);
	let remaining = $derived(format(Math.abs(left)));
	let eatenShown = $derived(showEaten || target === null);

	let number = $derived(eatenShown ? format(eaten) : remaining);
	let unit = $derived(eatenShown ? 'kcal eaten' : over ? 'kcal over' : 'kcal left');
	let spoken = $derived(`${number} ${unit}${incomplete ? ', incomplete' : ''}`);

	let fraction = $derived(target ? Math.min(Math.max(eaten / target, 0), 1) : 0);
	let angle = $derived(fraction * 2 * Math.PI);

	let pixels = $derived(size === 'desktop' ? 236 : 164);
</script>

{#snippet face()}
	<svg width={pixels} height={pixels} viewBox="0 0 180 180" aria-hidden="true">
		<circle class="track" cx="90" cy="90" r={RADIUS} />
		{#if fraction > 0}
			<circle
				class="arc"
				cx="90"
				cy="90"
				r={RADIUS}
				stroke-dasharray="{(fraction * CIRCUMFERENCE).toFixed(1)} {CIRCUMFERENCE.toFixed(1)}"
				transform="rotate(-90 90 90)"
			/>
		{/if}
		{#if target !== null}
			<circle
				class="dot"
				cx={(90 + RADIUS * Math.sin(angle)).toFixed(1)}
				cy={(90 - RADIUS * Math.cos(angle)).toFixed(1)}
				r={size === 'desktop' ? 9 : 10}
			/>
		{/if}
	</svg>
	<span class="words">
		<span class="number">{number}</span>
		<span class="unit">{unit}</span>
		{#if incomplete}
			<span class="unit">incomplete</span>
		{/if}
	</span>
{/snippet}

<div class={['calories', size]}>
	{#if target === null}
		<div class="ring" role="img" aria-label={spoken} style:--ring="{pixels}px">
			{@render face()}
		</div>
	{:else}
		<button
			type="button"
			class="ring"
			aria-label="{spoken}. Show calories {showEaten ? 'left' : 'eaten'}"
			style:--ring="{pixels}px"
			onclick={() => (showEaten = !showEaten)}
		>
			{@render face()}
		</button>
	{/if}

	{#if size === 'desktop' && target !== null}
		<div class="summary">
			{#if showEaten}
				<strong>{remaining}</strong> {over ? 'over' : 'left of'} {format(target)}
			{:else}
				<strong>{format(eaten)}</strong> eaten of {format(target)}
			{/if}
		</div>
	{/if}
</div>

<style>
	.calories {
		display: flex;
		flex: none;
		flex-direction: column;
		align-items: center;
		gap: var(--space-7);
	}

	.ring {
		position: relative;
		/* A folding layout can ask for another size. */
		width: var(--ring-size, var(--ring));
		height: var(--ring-size, var(--ring));
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: var(--color-text);
	}

	svg {
		display: block;
		width: 100%;
		height: 100%;
		fill: none;
	}

	.track {
		stroke: var(--color-line);
		stroke-width: 3;
	}

	.arc {
		stroke: var(--color-accent);
		stroke-width: 8;
		stroke-linecap: round;
	}

	.desktop .arc {
		stroke-width: 7;
	}

	.dot {
		fill: var(--color-carbs);
		/* The gap around the dot, in the colour behind the ring. */
		stroke: var(--color-behind-ring, var(--color-bg));
		stroke-width: 4;
	}

	.words {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
	}

	.number {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: var(--ring-number, var(--text-ring));
		line-height: 1;
		letter-spacing: -0.03em;
	}

	.desktop .number {
		font-size: var(--text-ring-wide);
	}

	.unit {
		color: var(--color-quiet);
		font-size: var(--text-small);
	}

	.desktop .unit,
	.summary {
		font-size: var(--text-base);
	}

	.summary {
		color: var(--color-quiet);
	}

	strong {
		color: var(--color-text);
		font-weight: 600;
	}
</style>
