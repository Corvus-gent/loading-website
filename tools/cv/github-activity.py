"""Refresh dated public GitHub evidence from full local clones. No third-party dependencies.
Usage: python3 tools/cv/github-activity.py --repos-dir /path/to/clones --loading-repo /path/to/loading-website
Clone directory names: owner--repository. Only repositories already listed in the evidence snapshot are read.
Daily refresh (history and PRs): python3 tools/cv/refresh-github.py
Use --pinned to verify history from existing clones.
"""
import argparse, collections, datetime, json, pathlib, re, subprocess
emails={'vanlangenhovefga@gmail.com','gabriel@corvus.gent','91496499+gabriellvl@users.noreply.github.com','91496499+gabe-maxxing@users.noreply.github.com'}
extensions={'.js','.mjs','.cjs','.ts','.tsx','.jsx','.py','.java','.c','.cpp','.h','.hpp','.rs','.go','.vue','.svelte','.css','.scss','.sql','.sh','.bash','.r','.R','.swift'}
exclude=re.compile(r'(^|/)(node_modules|vendor|dist|build|output|public/i18n|test-results|\.next)(/|$)|\.min\.|\.generated\.|(^|/)generated\.[mc]?js$|(^|/)package-lock|(^|/)yarn.lock')

def collect(previous, repos_dir, loading_repo=None, pinned=False):
    cutoff=previous['asOf'] if pinned else datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    month = cutoff[:7]
    repositories = []
    totals = collections.defaultdict(collections.Counter)
    paths = sorted(':(glob)**/*' + ext for ext in extensions)
    for item in previous['repositories']:
        repo = item['repo']
        directory = repos_dir / repo.replace('/', '--')
        ref = 'cv-default' if loading_repo is None else 'HEAD'
        if loading_repo and repo == 'Corvus-gent/loading-website':
            directory, ref = loading_repo, 'origin/main'
        if pinned:
            ref = item['ref']
        def git(*parts):
            return subprocess.check_output(['git', '-C', str(directory), *parts], text=True)
        revision = git('rev-parse', ref).strip()
        raw = git('log', revision, '--no-merges', '--since=2021-01-01', '--until=' + cutoff,
                  '--format=COMMIT%x09%H%x09%cI%x09%ae', '--regexp-ignore-case', '--extended-regexp',
                  *['--author=' + re.escape(email) for email in sorted(emails)],
                  '--numstat', '--no-renames', '--', *paths)
        periods = {}
        active = None
        for line in raw.splitlines():
            if line.startswith('COMMIT\t'):
                _, _, date, email = line.split('\t')
                active = None
                if email.lower() in emails:
                    period = date[:7] if date.startswith(month) else date[:4]
                    active = periods.setdefault(period, dict(commits=0, added=0, deleted=0, sourceAdded=0, sourceDeleted=0))
                    counted = False
            elif active is not None and re.match(r'^\d+\t\d+\t', line):
                added, deleted, file = line.split('\t', 2)
                active['added'] += int(added)
                active['deleted'] += int(deleted)
                if not exclude.search(file):
                    active['sourceAdded'] += int(added)
                    active['sourceDeleted'] += int(deleted)
                    if not counted:
                        active['commits'] += 1
                        counted = True
        for period, counts in periods.items():
            totals[period].update(counts)
        repositories.append(dict(repo=repo, ref=revision, periods=periods))
    totals.setdefault(month, dict(commits=0, added=0, deleted=0, sourceAdded=0, sourceDeleted=0))
    return {**previous, 'asOf': cutoff, 'periods': dict(totals), 'repositories': repositories}

if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repos-dir',type=pathlib.Path,required=True)
    parser.add_argument('--loading-repo',type=pathlib.Path,default=pathlib.Path.cwd())
    parser.add_argument('--pinned',action='store_true',help='Reproduce the committed snapshot using its exact refs and cutoff')
    args=parser.parse_args()
    output=pathlib.Path('cv/github-activity.json');previous=json.loads(output.read_text())
    result=collect(previous,args.repos_dir,args.loading_repo,args.pinned)
    if args.pinned:
     if result!=previous:raise SystemExit('Snapshot does not reproduce. Investigate before publishing.')
     print('GitHub evidence reproduces from all pinned public refs.')
    else:
     result.pop('pending', None)  # A history-only refresh cannot report current open PRs.
     output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print('Refreshed GitHub history as of '+result['asOf'])
