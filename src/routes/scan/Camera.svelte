<!--
	What the camera sees, and the barcodes in it. It fills whatever it's in. Taking it off the page turns
	the camera off, and its torch.
-->
<script module lang="ts">
	/** Why the camera can't be used, and what to do. */
	export interface NoCamera {
		title: string;
		detail: string;
		/** The person, or their browser, said no. They can still change that. */
		blocked?: boolean;
	}
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { readBarcode } from '#lib/ui/barcode.ts';
	import type { Gate } from './gate.ts';

	interface Props {
		/** False holds the picture still and stops reading, such as while a food is shown. */
		reading: boolean;
		/** Which barcodes to pass on. It outlasts the camera. */
		gate: Gate;
		onread: (barcode: string) => void;
		/** Called with what to tell the person when the camera can't be used. */
		onproblem: (why: NoCamera) => void;
		/** A barcode was read, which the frame shows. */
		found?: boolean;
		/** Whether the torch is on. Null while the running camera hasn't said that it has one. */
		torch?: boolean | null;
	}

	let {
		reading,
		gate,
		onread,
		onproblem,
		found = false,
		torch = $bindable(null)
	}: Props = $props();

	/** How long to rest between pictures, so that a phone stays cool. */
	const REST = 120;

	let video: HTMLVideoElement;
	let ready = $state(false);

	const TYPE_IT = 'You can still type the number under the barcode.';

	function whyNot(error: unknown): NoCamera {
		const name = error instanceof DOMException ? error.name : '';
		if (name === 'NotAllowedError') {
			return {
				title: 'The camera is blocked',
				detail: `Allow it for this site in your phone's or browser's settings, then come back. ${TYPE_IT}`,
				blocked: true
			};
		}
		if (name === 'NotFoundError' || name === 'OverconstrainedError') {
			return { title: 'There is no camera here', detail: TYPE_IT };
		}
		return { title: "The camera didn't start", detail: TYPE_IT };
	}

	let track: MediaStreamTrack | undefined;

	// TypeScript doesn't know about the torch yet.
	type WithTorch = { torch?: boolean };

	function findTorch() {
		// Not every browser can say what its camera has.
		const has = track?.getCapabilities?.() as WithTorch | undefined;
		torch = has?.torch ? ((track!.getSettings() as WithTorch).torch ?? false) : null;
	}

	/** Turns the torch on or off. If the phone won't, it stays as it was. */
	export async function setTorch(on: boolean) {
		const asked = track;
		try {
			await asked?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
		} catch {
			return;
		}
		if (asked && asked === track) torch = on;
	}

	onMount(() => {
		let stream: MediaStream | undefined;
		let left = false;

		async function start() {
			// Browsers hide the camera from pages that don't come over HTTPS.
			if (!navigator.mediaDevices?.getUserMedia) {
				return onproblem({
					title: "The camera can't be used here",
					detail: `Browsers only allow it over HTTPS. ${TYPE_IT}`
				});
			}
			try {
				stream = await navigator.mediaDevices.getUserMedia({
					video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }
				});
				// They can leave while the browser is still asking them.
				if (left) return stop();
				video.srcObject = stream;
				await video.play();
				if (left) return;
				// Only a camera that's running can say.
				track = stream.getVideoTracks()[0];
				findTorch();
			} catch (error) {
				stop();
				if (!left) onproblem(whyNot(error));
				return;
			}

			let reader: typeof import('./reader.ts');
			try {
				reader = await import('./reader.ts');
				await reader.loadReader();
			} catch {
				stop();
				if (!left) onproblem({ title: "The barcode reader didn't load", detail: TYPE_IT });
				return;
			}
			if (left) return;
			ready = true;
			await watch(reader.readPicture);
		}

		async function watch(readPicture: (picture: ImageData) => Promise<string | undefined>) {
			const context = document
				.createElement('canvas')
				.getContext('2d', { willReadFrequently: true })!;

			while (!left) {
				if (reading && video.videoWidth > 0 && !video.paused) {
					const { videoWidth: width, videoHeight: height } = video;
					Object.assign(context.canvas, { width, height });
					context.drawImage(video, 0, 0);
					const text = await readPicture(context.getImageData(0, 0, width, height)).catch(() => '');
					const barcode = text ? readBarcode(text) : null;
					if (reading && !left && gate.sees(barcode)) onread(barcode!);
				} else gate.stopped();
				await new Promise((rested) => setTimeout(rested, REST));
			}
		}

		function stop() {
			for (const track of stream?.getTracks() ?? []) track.stop();
			track = undefined;
			torch = null;
		}

		start();
		return () => {
			left = true;
			stop();
		};
	});

	$effect(() => {
		if (!ready) return;
		if (reading) video.play().catch(() => {});
		else video.pause();
	});
</script>

<!-- `playsinline`, or an iPhone plays it full screen. -->
<video bind:this={video} playsinline muted aria-label="Camera view"></video>
<svg class={['frame', { found }]} viewBox="0 0 285 157" aria-hidden="true">
	<path
		d="M2.5 32.5v-16a14 14 0 0 1 14-14h22M246.5 2.5h22a14 14 0 0 1 14 14v16M282.5 124.5v16a14 14 0 0 1-14 14h-22M38.5 154.5h-22a14 14 0 0 1-14-14v-16"
	/>
</svg>

<style>
	video {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	/* A panel covers the foot of the picture, so it's rarely in the middle. */
	.frame {
		position: absolute;
		top: var(--frame-at, 50%);
		left: 50%;
		width: min(285px, 80%);
		translate: -50% -50%;
		fill: none;
		stroke: var(--color-oncamera);
		stroke-width: 5;
		stroke-linecap: round;
	}

	.frame.found {
		stroke: var(--color-camerafound);
	}
</style>
