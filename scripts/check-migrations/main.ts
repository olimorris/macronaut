import { execFileSync } from 'node:child_process';
import { JOURNAL, MIGRATIONS, parseJournal, type Entry } from './migrations.ts';

/** What main has, for the branch to be compared with. */
export interface Main {
	/** The newest commit on main that the branch includes. */
	commit: string;
	/** The migration files at `commit`, by path. The journal is one of them. */
	files: Map<string, Buffer>;
	entries: Entry[];
	/** The journal on main now, which has more in it when the branch is behind. */
	latestEntries: Entry[];
}

/**
 * Reads main's migrations from git. A pull request is checked out merged into main, so main is that
 * merge's first parent. Anywhere else, it's `origin/main`.
 */
export function readMain(root: string, env: NodeJS.ProcessEnv = process.env): Main {
	const git = (...args: string[]) =>
		execFileSync('git', args, {
			cwd: root,
			maxBuffer: 1024 ** 3,
			stdio: ['ignore', 'pipe', 'pipe']
		});
	const gitLine = (...args: string[]) =>
		git(...args)
			.toString()
			.trim();

	const isPullRequest = env.GITHUB_EVENT_NAME === 'pull_request' && env.GITHUB_BASE_REF === 'main';
	const name = isPullRequest ? 'HEAD^1' : 'refs/remotes/origin/main';

	try {
		// Fails unless HEAD is a merge. Otherwise the first parent would be the branch's own commit.
		if (isPullRequest) gitLine('rev-parse', '--verify', 'HEAD^2^{commit}');
		const latest = gitLine('rev-parse', '--verify', `${name}^{commit}`);
		const commit = gitLine('merge-base', 'HEAD', latest);
		const paths = git('ls-tree', '-r', '-z', '--name-only', commit, '--', `${MIGRATIONS}/`)
			.toString()
			.split('\0')
			.filter(Boolean);
		const files = new Map(paths.map((path) => [path, git('show', `${commit}:./${path}`)]));
		const journalAt = (at: string) =>
			parseJournal(git('show', `${at}:./${JOURNAL}`).toString(), `${JOURNAL} on main`);

		return { commit, files, entries: journalAt(commit), latestEntries: journalAt(latest) };
	} catch (cause) {
		throw new Error(
			`Couldn't read main's migrations from ${name}, so nothing was checked.\n${reason(cause)}\n` +
				'Fetch main with its history, then run this again:\n' +
				`  ${fetchCommand(gitLine)}\n` +
				'In CI, the checkout step needs `fetch-depth: 0`.',
			{ cause }
		);
	}
}

function fetchCommand(gitLine: (...args: string[]) => string) {
	let isShallow = false;
	try {
		isShallow = gitLine('rev-parse', '--is-shallow-repository') === 'true';
	} catch {
		// It isn't a git repository, and the message already has git's own words for that.
	}
	return `git fetch ${isShallow ? '--unshallow ' : ''}origin +main:refs/remotes/origin/main`;
}

function reason(error: unknown) {
	const stderr = (error as { stderr?: Buffer }).stderr?.toString().trim();
	return stderr || (error instanceof Error ? error.message : String(error));
}
