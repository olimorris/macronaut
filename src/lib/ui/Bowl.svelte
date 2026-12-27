<!--
	The day's calories: a bowl that fills from the left by the share of the target eaten. Over the
	target it's full, with the share over striped at its right-hand end. Its width comes from
	`--bowl`, and its text sizes from `--bowl-number` and `--bowl-words`.
-->
<script lang="ts">
	import { whole } from './format.ts';

	interface Props {
		/** kcal eaten. */
		eaten: number;
		/** kcal aimed for. Without one, the bowl stays empty and only shows calories eaten. */
		target: number | null;
		/** True when some calories are unknown, so `eaten` may be too low. */
		incomplete?: boolean;
		/** Shows calories eaten instead of calories left. Pressing the bowl swaps it. */
		showEaten?: boolean;
	}

	let { eaten, target, incomplete = false, showEaten = $bindable(false) }: Props = $props();

	const uid = $props.id();

	const RADIUS = 118;
	/** The length of the half circle. */
	const LENGTH = Math.PI * RADIUS;
	/** The shortest stripes that can still be seen. */
	const SHORTEST = 8;

	let left = $derived(Math.round(target ?? 0) - Math.round(eaten));
	let over = $derived(target !== null && left < 0);
	let filled = $derived(target ? Math.min(eaten / target, 1) * LENGTH : 0);
	let striped = $derived(
		target && over ? Math.min(Math.max((-left / target) * LENGTH, SHORTEST), LENGTH) : 0
	);

	let eatenShown = $derived(showEaten || target === null);
	let number = $derived(whole(eatenShown ? eaten : Math.abs(left)));

	/** What the number is, and then what it's out of, which the smallest bowl has no room for. */
	let words = $derived.by((): [what: string, outOf: string] => {
		if (eatenShown) {
			const what = incomplete ? 'kcal eaten at least' : 'kcal eaten';
			if (over) return [`${what}, ${whole(-left)} over`, ''];
			return [what, incomplete || target === null ? '' : ` of ${whole(target)}`];
		}
		if (over) return [incomplete ? 'kcal over at least' : `kcal over ${whole(target!)}`, ''];
		return incomplete ? ['kcal left at most', ''] : ['kcal left', ` of ${whole(target!)}`];
	});
	let spoken = $derived(`${number} ${words.join('')}`);
	let other = $derived(showEaten ? (over ? 'over' : 'left') : 'eaten');
</script>

{#snippet face()}
	<svg viewBox="0 0 270 142" fill="none" stroke-width="18" aria-hidden="true">
		<defs>
			<linearGradient id="{uid}-fill" x1="0" y1="0" x2="1" y2="1">
				<stop class="start" offset="0" />
				<stop class="end" offset="1" />
			</linearGradient>
			<pattern
				id="{uid}-stripes"
				width="7"
				height="7"
				patternUnits="userSpaceOnUse"
				patternTransform="rotate(45)"
			>
				<path class="stripe" d="M0 0h3.5v7H0z" />
			</pattern>
		</defs>
		<path class="empty" d="M17 14A118 118 0 0 0 253 14" stroke-linecap="round" />
		{#if filled > 0}
			<path
				data-filled
				d="M17 14A118 118 0 0 0 253 14"
				stroke="url(#{uid}-fill)"
				stroke-linecap="round"
				stroke-dasharray="{filled.toFixed(1)} {(LENGTH + 60).toFixed(1)}"
			/>
		{/if}
		{#if striped > 0}
			<!-- Drawn from the right. -->
			<path
				data-over
				d="M253 14A118 118 0 0 1 17 14"
				stroke="url(#{uid}-stripes)"
				stroke-dasharray="{striped.toFixed(1)} {(LENGTH + 60).toFixed(1)}"
			/>
		{/if}
	</svg>
	<span class="in">
		<span class="number">{number}</span>
		<span class="words">{words[0]}<span class="out-of">{words[1]}</span></span>
	</span>
{/snippet}

{#if target === null}
	<div class="bowl" role="img" aria-label={spoken}>{@render face()}</div>
{:else}
	<button
		type="button"
		class="bowl"
		aria-label="{spoken}. Show calories {other}"
		onclick={() => (showEaten = !showEaten)}
	>
		{@render face()}
	</button>
{/if}

<style>
	.bowl {
		position: relative;
		display: block;
		flex: none;
		width: var(--bowl, 16.875rem);
		max-width: 100%;
		aspect-ratio: 270 / 142;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--color-text);
	}

	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}

	.empty {
		stroke: var(--color-tile);
	}

	.start {
		stop-color: var(--color-kcal1);
	}

	.end {
		stop-color: var(--color-kcal2);
	}

	.stripe {
		fill: var(--color-text);
	}

	.in {
		position: absolute;
		inset: 0 0 24%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
	}

	.number {
		font-size: var(--bowl-number, var(--text-figure));
		font-weight: 700;
		line-height: 1;
		letter-spacing: -0.015em;
	}

	.words {
		max-width: 76%;
		font-size: var(--bowl-words, var(--text-body));
		font-weight: 500;
		text-wrap: balance;
	}

	:global(:root[data-layout='column']) .out-of {
		display: none;
	}
</style>
