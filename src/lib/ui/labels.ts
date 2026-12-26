/** Says how an entry got into the log, or null for one the person added with known values. */
export function entryLabel(entry: { addedBy: 'person' | 'ai'; isEstimate: boolean }) {
	if (entry.addedBy === 'ai') return entry.isEstimate ? 'Added by AI, estimate' : 'Added by AI';
	return entry.isEstimate ? 'Estimate' : null;
}
