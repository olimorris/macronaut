// Turns 2FA off for an account. See "Turn off 2FA for someone" in the README.
//
//     node scripts/turn-off-2fa.ts <email or username>
import { removeTwoFactor } from '../src/lib/server/two-factor/store.ts';
import { runOnAccount } from './account.ts';

await runOnAccount('turn-off-2fa.ts', (db, user) => {
	const wasOn = removeTwoFactor(db, user.id);
	console.log(
		wasOn
			? `2FA is off for ${user.username}. Signing in needs only the password.`
			: `2FA was already off for ${user.username}.`
	);
});
