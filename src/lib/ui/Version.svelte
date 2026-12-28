<!-- Which version is live, and the commit it was built from. -->
<script lang="ts">
	import GitHubIcon from './GitHubIcon.svelte';

	interface Props {
		version?: string;
		/** The commit's hash. Null when the build couldn't read one. */
		commit?: typeof __COMMIT__;
	}

	let { version = __VERSION__, commit = __COMMIT__ }: Props = $props();

	const REPOSITORY = 'https://github.com/olimorris/macronaut';
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -->
<div class="version">
	<a
		class="repository"
		href={REPOSITORY}
		target="_blank"
		rel="noreferrer"
		aria-label="Macronaut on GitHub"
	>
		<GitHubIcon />
	</a>
	<a href="{REPOSITORY}/releases/tag/v{version}" target="_blank" rel="noreferrer">v{version}</a>
	{#if commit}
		<a href="{REPOSITORY}/commit/{commit}" target="_blank" rel="noreferrer">{commit.slice(0, 7)}</a>
	{/if}
</div>

<style>
	.version {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--color-quiet);
		font-size: var(--text-tiny);
	}

	a {
		color: inherit;
		text-decoration: none;
	}

	a:hover {
		color: var(--color-text);
		text-decoration: underline;
	}

	.repository {
		display: flex;
	}
</style>
