"""Refresh the CV evidence using only public GitHub repositories and open PRs."""
import argparse
import concurrent.futures
import json
import pathlib
import subprocess
import tempfile

import runpy


def api(endpoint):
    return json.loads(subprocess.check_output(['gh', 'api', endpoint]))


def pending_stats(cutoff, method, profile, extensions, exclude, directory):
    query = 'search/issues?q=is:pr+is:open+is:public+author:' + profile
    pages = json.loads(subprocess.check_output(['gh', 'api', '--paginate', '--slurp', query + '&per_page=100']))
    issues = [item for page in pages for item in page['items']]
    if any(page['incomplete_results'] for page in pages) or len(issues) != pages[0]['total_count']:
        raise RuntimeError('Incomplete open-PR search')

    def measure(issue):
        repo = issue['repository_url'].split('/repos/')[1]
        number = issue['number']
        if (repo.lower(), number) == ('gabe-maxxing/gabe-maxxing', 15):
            return None  # Permanent message relay
        endpoint = f'repos/{repo}/pulls/{number}'
        pr = api(endpoint)
        if pr['state'] != 'open' or pr['base']['repo']['private']:
            return None
        # GitHub caps the files endpoint at 3,000. Diff the pinned commits for large PRs.
        if pr['changed_files'] > 3000:
            with tempfile.TemporaryDirectory() as temp:
                subprocess.run(['git', 'init', '--bare', '-q', temp], check=True)
                cached = directory / repo.replace('/', '--') / 'objects'
                if cached.exists():
                    (pathlib.Path(temp) / 'objects/info/alternates').write_text(str(cached.resolve()) + '\n')
                base, head = pr['base']['sha'], pr['head']['sha']
                subprocess.run(['git', '-C', temp, 'fetch', '-q', '--no-tags', pr['base']['repo']['clone_url'], base, head], check=True)
                diff = subprocess.check_output(['git', '-C', temp, 'diff', '--no-renames', '--numstat', '-z', base + '...' + head])
                files = []
                for record in filter(None, diff.split(b'\0')):
                    added, deleted, name = record.split(b'\t', 2)
                    if added.isdigit():
                        files.append(dict(filename=name.decode(errors='replace'), additions=int(added), deletions=int(deleted)))
        else:
            raw = subprocess.check_output(['gh', 'api', '--paginate', endpoint + '/files?per_page=100',
                                           '--jq', '.[] | {filename, additions, deletions} | @json'], text=True)
            files = [json.loads(row) for row in raw.splitlines()]
            if len(files) != pr['changed_files']:
                raise RuntimeError('Incomplete file list: ' + endpoint)
        source = [f for f in files if pathlib.Path(f['filename']).suffix in extensions and not exclude.search(f['filename'])]
        return dict(repo=repo, pr=number, added=pr['additions'], deleted=pr['deletions'],
                    sourceAdded=sum(f['additions'] for f in source), sourceDeleted=sum(f['deletions'] for f in source))

    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        items = sorted(filter(None, pool.map(measure, issues)), key=lambda i: (i['repo'], i['pr']))
    return dict(asOf=cutoff, method=method, pullRequests=len(items), repositories=len({i['repo'] for i in items}),
                sourceAdded=sum(i['sourceAdded'] for i in items), sourceDeleted=sum(i['sourceDeleted'] for i in items), items=items)


def refresh(directory, reference=None):
    output = pathlib.Path('cv/github-activity.json')
    previous = json.loads(output.read_text())
    for item in previous['repositories']:
        repo = api('repos/' + item['repo'])
        if repo['private'] or repo['visibility'] != 'public':
            raise RuntimeError('Public repository required')
        item['repo'] = repo['full_name']
        clone = directory / item['repo'].replace('/', '--')
        # Fetch default-branch history only. No checkout or execution of cloned code.
        if not clone.exists():
            subprocess.run(['git', 'init', '--bare', '-q', str(clone)], check=True)
            if reference and item['repo'] == 'Corvus-gent/loading-website':
                obj = subprocess.check_output(['git', '-C', reference, 'rev-parse', '--path-format=absolute', '--git-path', 'objects'], text=True).strip()
                (clone / 'objects/info/alternates').write_text(obj + '\n')
        subprocess.run(['git', '-C', str(clone), 'fetch', '-q', '--no-tags', repo['clone_url'],
                        '+refs/heads/' + repo['default_branch'] + ':refs/heads/cv-default'], check=True)
    history = runpy.run_path(str(pathlib.Path(__file__).with_name('github-activity.py')))
    result = history['collect'](previous, directory)
    result['pending'] = pending_stats(result['asOf'], 'Open public pull requests authored by the profile owner, excluding the permanent relay PR. Source lines are measured against each PR merge-base.', result['profile'].split('/')[-1],
                                      history['extensions'], history['exclude'], directory)
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repos-dir', type=pathlib.Path)
    parser.add_argument('--reference', help='Optional local loading-website object cache')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        refresh(args.repos_dir or pathlib.Path(temp), args.reference)
