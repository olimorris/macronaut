<!-- Every icon in docs/mockups/v2. It says nothing to screen readers, so what it's on needs a name. -->
<script lang="ts" module>
	/** Drawn on a 24 x 24 grid. */
	const PATHS = {
		today:
			'M7 5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM8 3v4M16 3v4M4 10h16',
		foods: 'M4 11h16a8 8 0 0 1-5.2 7.5V20H9.2v-1.5A8 8 0 0 1 4 11ZM7 8a5 5 0 0 1 10 0',
		recipes: 'M12 7c-2-1.7-4.7-2-8-2v13c3.3 0 6 .3 8 2 2-1.7 4.7-2 8-2V5c-3.3 0-6 .3-8 2ZM12 7v13',
		weight:
			'M8 4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4ZM8.5 10a5 5 0 0 1 7 0M12 11.5l1.5-2.5',
		scan: 'M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M8 8.5v7M12 8.5v7M16 8.5v7',
		settings:
			'M4 7h9M18 7h2M4 17h2M11 17h9M18 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM11 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
		plus: 'M12 5v14M5 12h14',
		minus: 'M5 12h14',
		check: 'm5 12.5 4.5 4.5L19 7.5',
		close: 'm6 6 12 12M18 6 6 18',
		left: 'm15 5-7 7 7 7',
		right: 'm9 5 7 7-7 7',
		down: 'm6 9 6 6 6-6',
		search: 'M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM16 16l4 4',
		bin: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
		warning: 'M12 4 2.8 19.5h18.4L12 4ZM12 10v4.5M12 17v.01',
		offline:
			'M4 4l16 16M8.5 15.5a5 5 0 0 1 5-1.2M5 12a10 10 0 0 1 4-2.3M19 12a10 10 0 0 0-5.5-2.7M12 19v.01',
		copy: 'M11.5 9h6a2.5 2.5 0 0 1 2.5 2.5v6a2.5 2.5 0 0 1-2.5 2.5h-6A2.5 2.5 0 0 1 9 17.5v-6A2.5 2.5 0 0 1 11.5 9ZM15 5.5A1.5 1.5 0 0 0 13.5 4h-8A1.5 1.5 0 0 0 4 5.5v8A1.5 1.5 0 0 0 5.5 15',
		clock: 'M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM12 7.5V12l3 2',
		grip: 'M9 6v.01M15 6v.01M9 12v.01M15 12v.01M9 18v.01M15 18v.01',
		sparkle: 'M12 4l1.8 5.2L19 11l-5.2 1.8L12 18l-1.8-5.2L5 11l5.2-1.8L12 4Z'
	};

	/** The ones the mockups draw heavier. */
	const WEIGHTS: Partial<Record<IconName, number>> = {
		plus: 2.4,
		minus: 2.4,
		check: 2.6,
		grip: 3
	};

	export type IconName = keyof typeof PATHS;
</script>

<script lang="ts">
	let { name, size = 24 }: { name: IconName; size?: number } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width={WEIGHTS[name] ?? 2}
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	<path d={PATHS[name]} />
</svg>

<style>
	svg {
		flex: none;
	}
</style>
