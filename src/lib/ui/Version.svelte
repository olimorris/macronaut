<!-- Which version is live, and the commit it was built from. -->
<script lang="ts">
	interface Props {
		version?: string;
		/** Null when the build couldn't read one. */
		commit?: typeof __COMMIT__;
		/** Cuts the subject to one line, with all of it in a tooltip. Otherwise it wraps. */
		oneLine?: boolean;
	}

	let { version = __VERSION__, commit = __COMMIT__, oneLine = false }: Props = $props();

	const REPOSITORY = 'https://github.com/olimorris/macronaut';

	/** The release's own commit says nothing that the version doesn't. */
	let isRelease = $derived(
		commit?.subject.replace(/ \(#\d+\)$/, '') === `chore(main): release ${version}`
	);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -->
<div class="version">
	<a href="{REPOSITORY}/releases/tag/v{version}">v{version}</a>
	{#if commit && !isRelease}
		<a
			class={{ 'one-line': oneLine }}
			href="{REPOSITORY}/commit/{commit.hash}"
			title={oneLine ? commit.subject : undefined}
		>
			{commit.subject}
		</a>
	{/if}
</div>

<style>
	.version {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-1);
		min-width: 0;
		color: var(--color-quiet);
		font-size: var(--text-tiny);
	}

	a {
		max-width: 100%;
		color: inherit;
		text-decoration: none;
		overflow-wrap: anywhere;
	}

	a:hover {
		color: var(--color-text);
		text-decoration: underline;
	}

	.one-line {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
</style>
