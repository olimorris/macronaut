<!--
	The mark from docs/assets/logo.svg, and docs/assets/logo-dark.svg in the dark theme. Its colours are
	its own, not tokens. The light and dark bowls are shaded differently, so each is drawn and is
	see-through in the other theme.
-->
<script lang="ts">
	/** `markOnly` leaves out the name. */
	let { markOnly = false }: { markOnly?: boolean } = $props();

	const id = $props.id();

	const bowl =
		'M230 554H794A24 24 0 0 1 818 579C812 740 679 854 512 854C345 854 212 740 206 579A24 24 0 0 1 230 554Z';
</script>

<div class="logo">
	<svg width="36" height="36" viewBox="0 0 1024 1024" aria-hidden="true">
		<defs>
			<linearGradient id="{id}-bg" x1="0" y1="0" x2="0" y2="1">
				<stop class="bg-top" offset="0" />
				<stop class="bg-bottom" offset="1" />
			</linearGradient>
			<radialGradient id="{id}-light-bowl" cx="0.26" cy="0.05" r="0.95">
				<stop class="light-bowl-start" offset="0" />
				<stop class="light-bowl-middle" offset=".45" />
				<stop class="light-bowl-end" offset="1" />
			</radialGradient>
			<linearGradient id="{id}-dark-bowl" x1="0" y1="0" x2="0" y2="1">
				<stop class="dark-bowl-top" offset="0" />
				<stop class="dark-bowl-bottom" offset="1" />
			</linearGradient>
		</defs>
		<rect width="1024" height="1024" rx="230" fill="url(#{id}-bg)" />
		<g transform="translate(0 -56)">
			<g fill="#FFFFFF">
				<path d="M250 560A262 254 0 0 1 774 560Z" />
				<rect x="220" y="496" width="104" height="62" rx="31" transform="rotate(-82 272 527)" />
				<rect x="247" y="417" width="104" height="62" rx="31" transform="rotate(-61 299 448)" />
				<rect x="301" y="352" width="104" height="62" rx="31" transform="rotate(-40 353 383)" />
				<rect x="375" y="310" width="104" height="62" rx="31" transform="rotate(-20 427 341)" />
				<rect x="460" y="295" width="104" height="62" rx="31" transform="rotate(0 512 326)" />
				<rect x="545" y="310" width="104" height="62" rx="31" transform="rotate(20 597 341)" />
				<rect x="619" y="352" width="104" height="62" rx="31" transform="rotate(40 671 383)" />
				<rect x="673" y="417" width="104" height="62" rx="31" transform="rotate(61 725 448)" />
				<rect x="700" y="496" width="104" height="62" rx="31" transform="rotate(82 752 527)" />
			</g>
			<g class="grains">
				<rect x="365" y="463" width="62" height="34" rx="17" transform="rotate(-30 396 480)" />
				<rect x="469" y="375" width="62" height="34" rx="17" transform="rotate(14 500 392)" />
				<rect x="589" y="433" width="62" height="34" rx="17" transform="rotate(36 620 450)" />
				<rect x="481" y="471" width="62" height="34" rx="17" transform="rotate(-8 512 488)" />
			</g>
			<rect class="foot" x="402" y="817" width="220" height="62" rx="22" />
			<path d={bowl} fill="url(#{id}-light-bowl)" />
			<path d={bowl} fill="url(#{id}-dark-bowl)" />
		</g>
	</svg>
	{#if !markOnly}
		<span>Macronaut</span>
	{/if}
</div>

<style>
	.logo {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	span {
		font-weight: 700;
		font-size: var(--text-heading);
	}

	.bg-top {
		stop-color: light-dark(#d3f6e0, #2a1e6b);
	}

	.bg-bottom {
		stop-color: light-dark(#93dfb6, #6a4bd8);
	}

	.grains {
		fill: light-dark(#bfe8d0, #cdc1f4);
	}

	.foot {
		fill: light-dark(#a8243f, #e0504f);
	}

	.light-bowl-start {
		stop-color: light-dark(#ffc48a, transparent);
	}

	.light-bowl-middle {
		stop-color: light-dark(#ff7f50, transparent);
	}

	.light-bowl-end {
		stop-color: light-dark(#c9304f, transparent);
	}

	.dark-bowl-top {
		stop-color: light-dark(transparent, #ffb27d);
	}

	.dark-bowl-bottom {
		stop-color: light-dark(transparent, #ff6b5e);
	}
</style>
