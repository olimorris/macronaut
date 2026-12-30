import { getDb } from '#lib/server/db/index.ts';
import { foodLogCsv } from '#lib/server/export/files.ts';
import { allEntries } from '#lib/server/log/entries.ts';
import { download } from '../download.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals }) =>
	download('macronaut-food-log.csv', foodLogCsv(allEntries(getDb(), locals.user!.id)));
