import { getDb } from '#lib/server/db/index.ts';
import { weightsCsv } from '#lib/server/export/files.ts';
import { allWeights } from '#lib/server/weight/weights.ts';
import { download } from '../download.ts';
import type { RequestHandler } from './$types';

// They're read newest first, and the file has the oldest first.
export const GET: RequestHandler = ({ locals }) =>
	download('macronaut-weights.csv', weightsCsv(allWeights(getDb(), locals.user!.id).toReversed()));
