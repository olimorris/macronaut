import { error } from '@sveltejs/kit';
import { isDay } from '#lib/server/goals/days.ts';
import type { WeightChanges } from '#lib/server/weight/weights.ts';
import { parseNumber } from '#lib/ui/format.ts';
import { toKg, WEIGHT_UNITS, weightFields } from '#lib/ui/weight.ts';

export type Problems = Partial<Record<'weight' | 'day' | 'time', string>>;

/**
 * Reads what `WeightFields.svelte` sends. There's no `kg` when the weight still says what it showed,
 * because that was rounded and would change the saved one.
 */
export function readWeight(form: FormData): { problems: Problems; weight: WeightChanges } {
	const field = (name: string) => String(form.get(name) ?? '').trim();

	// The unit the fields were in. The setting may have changed on another device since.
	const unit = WEIGHT_UNITS.find((unit) => unit === field('unit'));
	if (!unit) error(400, 'That form has no unit.');

	const problems: Problems = {};
	const names = weightFields(unit).map(({ name }) => name);
	let kg: number | undefined;
	if (names.some((name) => field(name) !== field(`shown-${name}`))) {
		kg = toKg(
			unit,
			names.map((name) => parseNumber(field(name)))
		);
		if (!(kg > 0 && Number.isFinite(kg))) problems.weight = 'Enter a weight above 0.';
	}

	const [day, time] = [field('day'), field('time')];
	if (!isDay(day)) problems.day = 'Enter a date.';
	if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) problems.time = 'Enter a time.';

	return { problems, weight: { kg, day, time } };
}
