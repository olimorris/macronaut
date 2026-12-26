import type { page } from '$app/state';

/** Without a connection there's no data, so the day is only in the address. */
export const dayOnScreen = ({ data, error, url }: typeof page): string | null | undefined =>
	data.day ?? (error && url.searchParams.get('day'));
