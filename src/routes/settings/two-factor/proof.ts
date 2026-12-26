import type { Proof } from '#lib/server/two-factor/manage.ts';

/** Reads what `ProofForm.svelte` sends. */
export async function readProof(request: Request): Promise<Proof> {
	const form = await request.formData();
	const read = (name: string) => String(form.get(name) ?? '');
	return { password: read('password'), code: read('code') };
}
