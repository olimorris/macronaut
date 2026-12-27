import { fail } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/auth/admin.ts';
import { listPeople } from '#lib/server/auth/people.ts';
import { getDb } from '#lib/server/db/index.ts';
import { mailSettings } from '#lib/server/email/index.ts';
import { emailInvite, readRecipient } from '#lib/server/invites/email.ts';
import { cancelInvite, createInvite, INVITE_DAYS, openInvites } from '#lib/server/invites/index.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	const admin = requireAdmin(locals);
	const db = getDb();
	return {
		adminId: admin.id,
		people: listPeople(db),
		invites: openInvites(db),
		inviteDays: INVITE_DAYS,
		canEmail: mailSettings() !== undefined,
		/** What "today at 18:20" goes by, as the device's clock may be wrong. */
		now: new Date()
	};
};

/** Makes an invite, with the full link. That's only ever in the reply and the email. */
function makeInvite(url: URL) {
	const { id, token, expiresAt } = createInvite(getDb());
	return { id, link: `${url.origin}/invite?token=${token}`, expiresAt };
}

export const actions: Actions = {
	invite({ locals, url }) {
		requireAdmin(locals);
		return { made: makeInvite(url) };
	},
	async email({ locals, request, url }) {
		requireAdmin(locals);
		const typed = String((await request.formData()).get('to') ?? '');
		const to = readRecipient(typed);
		if (!to) return fail(400, { to: typed, problem: 'Enter an email like ann@example.com.' });
		const made = makeInvite(url);
		// Not a failure when it isn't sent, because there's a new link to show.
		return { made, to, sent: await emailInvite(to, made) };
	},
	async cancel({ locals, request }) {
		requireAdmin(locals);
		const id = Number((await request.formData()).get('id'));
		if (!cancelInvite(getDb(), id)) return fail(409, { alreadyStopped: true });
	}
};
