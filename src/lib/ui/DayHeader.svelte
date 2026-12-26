<!-- The day's title, with the ways to the days either side. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import ChevronIcon from './ChevronIcon.svelte';
	import { dayTitle } from './format.ts';
	import { settingsLink } from './navigation.ts';
	import SettingsIcon from './SettingsIcon.svelte';

	interface Props {
		day: string;
		previous: string;
		next: string;
		/** Where the days either side are, when it isn't Today. The page keeps what's typed in it. */
		href?: (day: string) => string;
	}

	let { day, previous, next, href }: Props = $props();

	const dayHref = (day: string) => href?.(day) ?? `${resolve('/')}?day=${day}`;
</script>

<!-- The links below are all built with `resolve`, then given their query. -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->
<header>
	<a
		class="step previous"
		href={dayHref(previous)}
		data-sveltekit-keepfocus={href ? true : undefined}
		data-sveltekit-noscroll={href ? true : undefined}
		aria-label="Previous day"
	>
		<ChevronIcon direction="left" />
	</a>
	<h1>
		<span class="phone-only">{dayTitle(day, 'short')}</span>
		<span class="wide-only">{dayTitle(day, 'long')}</span>
	</h1>
	<a
		class="step next"
		href={dayHref(next)}
		data-sveltekit-keepfocus={href ? true : undefined}
		data-sveltekit-noscroll={href ? true : undefined}
		aria-label="Next day"
	>
		<ChevronIcon direction="right" />
	</a>
	<a
		class="step phone-only"
		href={resolve(settingsLink.href as '/')}
		aria-label={settingsLink.label}
	>
		<SettingsIcon />
	</a>
</header>

<style>
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	h1 {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: 1.375rem;
		letter-spacing: -0.01em;
		text-align: center;
	}

	.step {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border-radius: var(--radius-pill);
		background: var(--color-step, var(--color-soft));
		color: var(--color-text);
	}

	:global(:root[data-layout='column']) h1 {
		font-size: var(--text-logo);
	}

	:global(:root[data-layout='upright']) h1 {
		font-size: 1.5rem;
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) header {
			justify-content: flex-start;
		}

		:global(:where(:root:not([data-layout='split']))) h1 {
			order: -1;
			margin-right: auto;
			font-size: var(--text-title-wide);
			letter-spacing: -0.02em;
			text-align: left;
		}

		:global(:where(:root:not([data-layout='split']))) .step {
			border: 1px solid var(--color-line);
			border-radius: var(--radius-small);
			background: var(--color-bg);
		}
	}
</style>
