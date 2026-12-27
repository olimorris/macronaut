<!-- The form that makes a key or a weight code: its name, what it can do, and proof of who's asking. -->
<script lang="ts">
	import type { ComponentProps, Snippet } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import PermissionChoice from '#lib/ui/PermissionChoice.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import CodeField from '../../(auth)/CodeField.svelte';
	import Screen from './Screen.svelte';

	interface Props {
		title: string;
		action: '?/makeKey' | '?/makeWeightCode';
		button: string;
		data: { maxNameLength: number; twoFactor: boolean };
		/** What came back, when it couldn't be made. */
		failed?: {
			name: string;
			scope?: string;
			problems: { name?: string; password?: string; code?: string };
		};
		/** Left out when there's only one thing it can do. */
		permissions?: ComponentProps<typeof PermissionChoice>['permissions'];
		/** What it's for, above the form. */
		children: Snippet;
	}

	let { title, action, button, data, failed, permissions, children }: Props = $props();

	const uid = $props.id();

	let form: HTMLFormElement;
	// A second press would make a second one, and only the last is shown.
	let sending = $state(false);

	// The name and permission stay for another try. The password and code don't.
	$effect(() => {
		if (!failed) return;
		sending = false;
		for (const input of form.querySelectorAll<HTMLInputElement>('[name=password], [name=code]')) {
			input.value = '';
			// Tells the field, which keeps its own copy.
			input.dispatchEvent(new Event('input', { bubbles: true }));
		}
		// Focusing a field that already has the focus doesn't bring what's wrong into view.
		form.querySelector('.field:has([aria-invalid])')?.scrollIntoView({ block: 'nearest' });
	});
</script>

<Screen {title} back={{ href: '/settings/connections', label: 'Back to connections' }}>
	{@render children()}
	<form
		id={uid}
		method="POST"
		{action}
		bind:this={form}
		onsubmit={() => (sending = true)}
		{@attach sendForm({ onlost: () => (sending = false) })}
	>
		<TextField
			variant="form"
			label="Name"
			hint="So you can tell it apart later"
			name="name"
			value={failed?.name}
			maxlength={data.maxNameLength}
			autocomplete="off"
			error={failed?.problems.name}
			required
		/>
		{#if permissions}
			<PermissionChoice legend="What it can do" {permissions} selected={failed?.scope} />
		{/if}
		<TextField
			variant="form"
			label="Your password"
			name="password"
			type="password"
			autocomplete="current-password"
			error={failed?.problems.password}
			required
		/>
		{#if data.twoFactor}
			<CodeField error={failed?.problems.code} />
		{/if}
	</form>
	{#snippet foot()}
		<Button type="submit" size="large" form={uid} disabled={sending}>{button}</Button>
	{/snippet}
</Screen>

<Notice />

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--gap-sections);
	}
</style>
