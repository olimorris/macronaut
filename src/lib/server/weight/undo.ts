/** What the page holds so that a deleted weight can be put back. See ADR 0036. */
import { undoTokens } from '../undo.ts';
import type { Weight } from './weights.ts';

export const { make: undoToken, read: readUndoToken } = undoTokens<Weight>();
