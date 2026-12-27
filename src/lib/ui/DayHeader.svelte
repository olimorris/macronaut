<!-- The day's title, with the ways to the days either side. -->
<script lang="ts" module>
	/** A day that's marked complete. */
	export { completeIcon };
</script>

<script lang="ts">
	import { resolve } from '$app/paths';
	import ChevronIcon from './ChevronIcon.svelte';
	import { dayLabel, dayTitle } from './format.ts';
	import { settingsLink } from './navigation.ts';
	import SettingsIcon from './SettingsIcon.svelte';

	interface Props {
		day: string;
		/** The person's today, which is named. */
		today: string;
		previous: string;
		next: string;
		/** The person marked it complete. */
		complete?: boolean;
		/** Where the days either side are, when it isn't Today. The page keeps what's typed in it. */
		href?: (day: string) => string;
	}

	let { day, today, previous, next, complete = false, href }: Props = $props();

	const dayHref = (day: string) => href?.(day) ?? `${resolve('/')}?day=${day}`;
</script>

{#snippet completeIcon(size: number)}
	<svg
		width={size}
		height={size}
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<circle cx="12" cy="12" r="9" />
		<path d="m8 12.3 2.7 2.7L16 9.5" />
	</svg>
{/snippet}

<!-- The links below are all built with `resolve`, then given their query. -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->
<header>
	<a
		class="step"
		href={dayHref(previous)}
		data-sveltekit-keepfocus={href ? true : undefined}
		data-sveltekit-noscroll={href ? true : undefined}
		aria-label="Previous day"
	>
		<ChevronIcon direction="left" size={22} />
	</a>
	<div class="title">
		<h1>
			<span class="phone-only">{dayLabel(day, today)}</span>
			<span class="wide-only">{dayTitle(day, 'long')}</span>
		</h1>
		{#if complete}
			<p>{@render completeIcon(16)} Complete</p>
		{/if}
	</div>
	<a
		class="step"
		href={dayHref(next)}
		data-sveltekit-keepfocus={href ? true : undefined}
		data-sveltekit-noscroll={href ? true : undefined}
		aria-label="Next day"
	>
		<ChevronIcon direction="right" size={22} />
	</a>
	<a class="step settings" href={resolve(settingsLink.href as '/')} aria-label={settingsLink.label}>
		<SettingsIcon />
	</a>
</header>

<style>
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 3.25rem;
	}

	h1 {
		font-size: var(--text-heading);
		font-weight: 700;
		line-height: 1.2;
		text-align: center;
	}

	p {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-1);
		margin: 0;
		font-size: var(--text-second);
		font-weight: 600;
	}

	.step {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border-radius: var(--radius-round);
		color: var(--color-text);
	}

	/* The other navigations have Settings. The side strip has no room for it. */
	.settings {
		display: none;
	}

	:global(:root:is([data-layout='column'], [data-layout='split'])) .settings {
		display: grid;
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) header {
			justify-content: flex-start;
			gap: var(--space-2);
		}

		:global(:where(:root:not([data-layout='split']))) .title {
			order: -1;
		}

		:global(:where(:root:not([data-layout='split']))) h1 {
			font-size: var(--text-title);
			letter-spacing: -0.01em;
			text-align: left;
		}

		:global(:where(:root:not([data-layout='split']))) p {
			justify-content: flex-start;
		}

		:global(:where(:root:not([data-layout='split']))) .step {
			color: var(--color-main);
		}
	}
</style>
