<!-- What the camera sees, and the barcodes in it. Taking this off the page turns the camera off. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { readBarcode } from '#lib/ui/barcode.ts';

	interface Props {
		/** False holds the picture still and stops reading, such as while a food is shown. */
		reading: boolean;
		onread: (barcode: string) => void;
		/** Called with what to tell the person when the camera can't be used. */
		onproblem: (message: string) => void;
	}

	let { reading, onread, onproblem }: Props = $props();

	/** How long to rest between pictures, so that a phone stays cool. */
	const REST = 120;

	let video: HTMLVideoElement;
	let ready = $state(false);

	function whyNot(error: unknown) {
		const name = error instanceof DOMException ? error.name : '';
		if (name === 'NotAllowedError') {
			return "Macronaut isn't allowed to use the camera. Type the barcode instead, or allow the camera in your browser's settings.";
		}
		if (name === 'NotFoundError' || name === 'OverconstrainedError') {
			return 'There is no camera here. Type the barcode instead.';
		}
		return "The camera didn't start. Type the barcode instead.";
	}

	onMount(() => {
		let stream: MediaStream | undefined;
		let left = false;

		async function start() {
			// Browsers hide the camera from pages that don't come over HTTPS.
			if (!navigator.mediaDevices?.getUserMedia) {
				return onproblem("The camera can't be used here. Type the barcode instead.");
			}
			try {
				stream = await navigator.mediaDevices.getUserMedia({
					video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }
				});
				// They can leave while the browser is still asking them.
				if (left) return stop();
				video.srcObject = stream;
				await video.play();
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
				if (!left) onproblem("The barcode reader didn't load. Type the barcode instead.");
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
			let last: string | null = null;

			while (!left) {
				if (reading && video.videoWidth > 0 && !video.paused) {
					const { videoWidth: width, videoHeight: height } = video;
					Object.assign(context.canvas, { width, height });
					context.drawImage(video, 0, 0);
					const text = await readPicture(context.getImageData(0, 0, width, height)).catch(() => '');
					const barcode = text ? readBarcode(text) : null;
					// Seen twice running, because a blurred picture can be misread.
					if (barcode && barcode === last && reading && !left) {
						last = null;
						onread(barcode);
					} else last = barcode;
				}
				await new Promise((rested) => setTimeout(rested, REST));
			}
		}

		function stop() {
			for (const track of stream?.getTracks() ?? []) track.stop();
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
<svg class="frame" viewBox="0 0 290 180" aria-hidden="true">
	<path
		d="M4 40V16A12 12 0 0 1 16 4h24M250 4h24a12 12 0 0 1 12 12v24M286 140v24a12 12 0 0 1-12 12h-24M40 176H16a12 12 0 0 1-12-12v-24"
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

	.frame {
		position: relative;
		width: min(290px, 80%);
		fill: none;
		stroke: var(--color-carbs);
		stroke-width: 5;
		stroke-linecap: round;
	}
</style>
