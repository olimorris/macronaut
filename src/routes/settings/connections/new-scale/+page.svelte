<script lang="ts">
	import { flushSync } from 'svelte';
	import CopyText from '#lib/ui/CopyText.svelte';
	import { installAddress } from '../address.svelte.ts';
	import Made from '../Made.svelte';
	import MakeForm from '../MakeForm.svelte';
	import { iftttPrompt, iftttSetup } from '../setup.ts';

	let { data, form } = $props();

	const GUIDE = 'https://github.com/olimorris/macronaut/blob/main/docs/guide/scale.md';

	/** The one shown when the page was left. Browsers can bring a page back as it was. */
	let left = $state<string>();
	let made = $derived(form?.made?.id === left ? undefined : form?.made);
	let failed = $derived(form?.problems && form);

	const address = installAddress(() => data);
	let ifttt = $derived(made && iftttSetup(address(), made.username, made.token));
</script>

<svelte:head>
	<title>{made ? 'Your new weight code' : 'Add a scale'} - Macronaut</title>
</svelte:head>

<svelte:window onpagehide={() => flushSync(() => (left = form?.made?.id))} />

{#if made && ifttt}
	<Made
		title="Your new weight code"
		name={made.name}
		label="Weight code"
		token={made.token}
		copy="Copy weight code"
	>
		{#snippet warning()}
			Anyone who has it and your username can add weights until you end it.
		{/snippet}
		<section>
			<h2>Set it up with a prompt</h2>
			<p class="quiet">
				Paste this into IFTTT or Claude. It asks for the whole setup, or for help with each step.
			</p>
			<p>
				It contains your weight code. Whoever you paste it to can add weights until you end the
				code.
			</p>
			<CopyText label="Prompt" text={iftttPrompt(ifttt)} copy="Copy prompt" />
		</section>
		<section>
			<h2>Set it up by hand</h2>
			<p class="quiet">
				In IFTTT, choose the Withings trigger "When I have a new weight" and the Webhooks action
				"Make a web request". Then paste each of these into the field with the same name.
			</p>
			<CopyText label="URL" showLabel text={ifttt.url} copy="Copy URL" />
			<CopyText label="Method" showLabel text={ifttt.method} copy="Copy method" />
			<CopyText label="Content Type" showLabel text={ifttt.contentType} copy="Copy content type" />
			<CopyText label="Additional Headers" showLabel text={ifttt.headers} copy="Copy headers" />
			<CopyText label="Body" showLabel text={ifttt.body} copy="Copy body" />
			<p class="quiet">
				IFTTT has to be able to reach this address over the internet. It fills in the parts of the
				body in double curly brackets.
			</p>
		</section>
	</Made>
{:else}
	<MakeForm title="Add a scale" action="?/makeWeightCode" button="Make weight code" {data} {failed}>
		<p class="quiet">
			A weight code lets a scale send your weight to Macronaut, through a service such as IFTTT. It
			can only add weights. It can't see or change anything. It lasts until you end it.
		</p>
		<p><a href={GUIDE} target="_blank" rel="noreferrer">How to connect a scale</a></p>
	</MakeForm>
{/if}
