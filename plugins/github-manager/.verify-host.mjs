/**
 * Standalone verification for the Host half: imports the plugin with a mock
 * Cordis context and a stubbed global fetch, then drives the real WebRoute
 * handler (Node request/response objects) for every panel route, plus every
 * agent tool, against canned GitHub responses.
 */
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Keep the credential vault pointed at a throwaway path: this script must never
// read or write the user's real <DSH_HOME>/github-manager/credentials.json.
const verifyDir = join(tmpdir(), 'ghm-verify-' + process.pid);
process.env.GITHUB_MANAGER_TOKEN_FILE = join(verifyDir, 'credentials.json');
process.env.GITHUB_MANAGER_GH_HOSTS_FILE = join(verifyDir, 'missing-hosts.yml');

const captured = { tools: new Map(), route: null, effects: 0, rejection: undefined, connection: true, noRequestRejection: false };
const fakeConnection = {
  requestRejection() {
    return captured.rejection;
  },
};
const ctx = {
  get(name) {
    if (name !== 'connection' || !captured.connection) return undefined;
    return captured.noRequestRejection ? {} : fakeConnection;
  },
  tools: {
    register(definition) {
      assert.equal(captured.tools.has(definition.name), false, 'duplicate tool ' + definition.name);
      captured.tools.set(definition.name, definition);
      return () => captured.tools.delete(definition.name);
    },
  },
  webServer: {
    register(route) {
      captured.route = route;
      return () => {};
    },
  },
  effect(callback) {
    captured.effects += 1;
    const disposer = callback();
    return typeof disposer === 'function' ? disposer : () => {};
  },
};

process.env.GH_TOKEN = 'test-token';
delete process.env.GITHUB_TOKEN;

const repo = {
  full_name: 'octocat/Hello-World',
  name: 'Hello-World',
  owner: { login: 'octocat' },
  description: 'My first repository on GitHub!',
  private: false,
  fork: false,
  archived: false,
  disabled: false,
  language: 'JavaScript',
  stargazers_count: 42,
  forks_count: 7,
  open_issues_count: 3,
  default_branch: 'main',
  topics: ['demo'],
  updated_at: '2026-11-04T10:00:00Z',
  pushed_at: '2026-11-04T09:00:00Z',
  created_at: '2020-01-01T00:00:00Z',
  html_url: 'https://github.com/octocat/Hello-World',
  clone_url: 'https://github.com/octocat/Hello-World.git',
  ssh_url: 'git@github.com:octocat/Hello-World.git',
};

const issue = {
  number: 12,
  title: 'Something is broken',
  state: 'open',
  state_reason: null,
  user: { login: 'alice' },
  labels: [{ name: 'bug', color: 'd73a4a' }],
  assignees: [{ login: 'octocat' }],
  comments: 2,
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-02T00:00:00Z',
  closed_at: null,
  html_url: 'https://github.com/octocat/Hello-World/issues/12',
  body: 'Steps to reproduce…',
};

const pull = {
  number: 34,
  title: 'Add a feature',
  state: 'open',
  draft: false,
  merged_at: null,
  user: { login: 'bob' },
  labels: [{ name: 'enhancement', color: 'a2eeef' }],
  head: { ref: 'feature', sha: 'head-sha' },
  base: { ref: 'main', sha: 'base-sha' },
  comments: 1,
  review_comments: 2,
  commits: 3,
  additions: 24,
  deletions: 6,
  changed_files: 1,
  mergeable: true,
  mergeable_state: 'clean',
  created_at: '2026-10-03T00:00:00Z',
  updated_at: '2026-10-04T00:00:00Z',
  html_url: 'https://github.com/octocat/Hello-World/pull/34',
  body: 'This adds a feature.',
};

const pullFiles = [{
  filename: 'src/a.js',
  status: 'modified',
  additions: 24,
  deletions: 6,
  changes: 30,
  patch: '@@ -1 +1 @@\n-old\n+feature',
}];
const pullReviews = [{
  id: 900,
  user: { login: 'alice' },
  state: 'APPROVED',
  submitted_at: '2026-10-05T00:00:00Z',
  body: 'LGTM',
}];
const pullComments = [{
  id: 901,
  user: { login: 'bob' },
  body: 'Ready for review.',
  created_at: '2026-10-04T01:00:00Z',
}];

const calls = [];
const issuePages = [];
function json(status, data, extraHeaders) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', ...(extraHeaders || {}) },
  });
}

globalThis.fetch = async (input, init) => {
  const url = new URL(String(input));
  const method = (init && init.method) || 'GET';
  calls.push({ path: url.pathname, search: url.search, method, body: init && init.body ? JSON.parse(init.body) : undefined });
  if (url.pathname === '/user') {
    return json(200, {
      login: 'octocat',
      name: 'The Octocat',
      avatar_url: 'https://avatars.example/octocat.png',
      html_url: 'https://github.com/octocat',
      public_repos: 8,
      total_private_repos: 2,
    }, { 'x-oauth-scopes': 'repo' });
  }
  if (url.pathname === '/rate_limit') {
    return json(200, { resources: { core: { remaining: 4999, limit: 5000, reset: 1800000000 } } });
  }
  if (url.pathname === '/user/repos') return json(200, [repo]);
  if (url.pathname === '/repos/octocat/Hello-World') return json(200, repo);
  const mainSha = 'a'.repeat(40);
  const featSha = 'b'.repeat(40);
  const fileSha = 'c'.repeat(40);
  const dirSha = 'd'.repeat(40);
  if (url.pathname === '/repos/octocat/Hello-World/branches') {
    if (url.searchParams.get('per_page') === '1') {
      // GitHub reports the last page through the Link header; the panel uses it
      // to show a branch count without listing every branch.
      return json(200, [{ name: 'main', commit: { sha: mainSha }, protected: true }], {
        link: '<https://api.github.com/repos/octocat/Hello-World/branches?per_page=1&page=1>; rel="last"',
      });
    }
    return json(200, [
      { name: 'main', commit: { sha: mainSha }, protected: true },
      { name: 'feat/x', commit: { sha: featSha }, protected: false },
    ]);
  }
  if (url.pathname === '/repos/octocat/Hello-World/commits/' + featSha) {
    return json(200, {
      sha: featSha,
      commit: { message: 'feat: add branches\n\nbody', author: { name: 'Octo', date: '2026-11-02T00:00:00Z' } },
      html_url: 'https://github.com/octocat/Hello-World/commit/' + featSha,
    });
  }
  if (url.pathname === '/repos/octocat/Hello-World/commits/' + mainSha) {
    return json(200, {
      sha: mainSha,
      commit: { message: 'chore: init\n\nbody', author: { name: 'Octo', date: '2026-11-01T00:00:00Z' } },
      html_url: 'https://github.com/octocat/Hello-World/commit/' + mainSha,
    });
  }
  if (url.pathname === '/repos/octocat/Hello-World/compare/main...feat%2Fx') {
    return json(200, { status: 'ahead', ahead_by: 2, behind_by: 1 });
  }
  if (url.pathname === '/repos/octocat/Hello-World/commits') {
    return json(200, [{
      sha: mainSha,
      commit: { message: 'feat: add branches\n\nbody', author: { name: 'Octo', date: '2026-11-01T00:00:00Z' } },
      html_url: 'https://github.com/octocat/Hello-World/commit/' + mainSha,
    }]);
  }
  if (url.pathname === '/repos/octocat/Hello-World/contents/') {
    return json(200, [
      { name: 'README.md', path: 'README.md', type: 'file', size: 12, sha: fileSha },
      { name: 'src', path: 'src', type: 'dir', size: 0, sha: dirSha },
    ]);
  }
  if (url.pathname === '/repos/octocat/Hello-World/contents/README.md') {
    return json(200, {
      name: 'README.md',
      path: 'README.md',
      type: 'file',
      size: 12,
      sha: fileSha,
      encoding: 'base64',
      content: Buffer.from('hello world\n').toString('base64'),
      html_url: 'https://github.com/octocat/Hello-World/blob/main/README.md',
      download_url: 'https://raw.githubusercontent.com/octocat/Hello-World/main/README.md',
    });
  }
  if (url.pathname === '/repos/octocat/Hello-World/issues' && method === 'GET') {
    const page = Number(url.searchParams.get('page') || '1');
    issuePages.push(page);
    // Page 1 is dominated by pull requests to exercise the paging loop.
    if (page === 1) {
      return json(200, Array.from({ length: 100 }, (_, index) => ({
        ...issue,
        number: 1000 + index,
        title: 'PR ' + index,
        pull_request: { url: 'x' },
      })));
    }
    return json(200, [issue, { ...issue, number: 13, title: 'Another issue' }]);
  }
  if (url.pathname === '/repos/octocat/Hello-World/issues' && method === 'POST') {
    return json(201, { number: 56, title: 'New issue', state: 'open', html_url: 'https://github.com/octocat/Hello-World/issues/56', pull_request: undefined });
  }
  if (url.pathname === '/repos/octocat/Hello-World/issues/12' && method === 'PATCH') {
    return json(200, { ...issue, state: 'closed', html_url: 'https://github.com/octocat/Hello-World/issues/12' });
  }
  if (url.pathname === '/repos/octocat/Hello-World/issues/12/comments' && method === 'POST') {
    return json(201, { id: 777, html_url: 'https://github.com/octocat/Hello-World/issues/12#issuecomment-777', created_at: '2026-11-05T00:00:00Z' });
  }
  if (url.pathname === '/repos/octocat/Hello-World/pulls') return json(200, [pull]);
  if (url.pathname === '/repos/octocat/Hello-World/pulls/34') return json(200, pull);
  if (url.pathname === '/repos/octocat/Hello-World/pulls/34/files') return json(200, pullFiles);
  if (url.pathname === '/repos/octocat/Hello-World/pulls/34/reviews') return json(200, pullReviews);
  if (url.pathname === '/repos/octocat/Hello-World/issues/34/comments' && method === 'GET') {
    return json(200, pullComments);
  }
  if (url.pathname === '/repos/private/repo/issues' && method === 'POST') {
    return json(401, { message: 'Bad credentials', documentation_url: 'https://docs.github.com/rest' });
  }
  if (url.pathname === '/repos/private/repo') {
    return json(401, { message: 'Bad credentials', documentation_url: 'https://docs.github.com/rest' });
  }
  return json(404, { message: 'Not Found' });
};

const plugin = await import(new URL('./index.js', import.meta.url).href + '?verify=' + Date.now());
plugin.apply(ctx);

// Registration
assert.equal(captured.tools.size, 13, 'all github_* tools registered');
assert.deepEqual([...captured.tools.keys()].sort(), [
  'github_comment_issue', 'github_create_issue', 'github_get_file', 'github_get_pull', 'github_get_repo',
  'github_list_branches', 'github_list_commits', 'github_list_issues', 'github_list_pulls',
  'github_list_repos', 'github_list_tree', 'github_status', 'github_update_issue',
]);
assert.ok(captured.route, 'web route registered');
assert.equal(captured.route.kind, 'prefix');
assert.equal(captured.route.path, '/api/github-manager');
assert.equal(typeof captured.route.handler, 'function', 'registered as a raw WebRoute handler (POST-capable)');
assert.equal(captured.route.resource, undefined);

// ---------------------------------------------------------------------- tools

const status = await captured.tools.get('github_status').execute({});
assert.equal(status.configured, true);
assert.equal(status.login, 'octocat');
assert.equal(status.scopes, 'repo');
assert.equal(status.rateLimit.remaining, 4999);
assert.equal(status.tokenStorage, 'environment');
assert.equal(JSON.stringify(status).includes('test-token'), false, 'status must not serialize the token');

const repos = await captured.tools.get('github_list_repos').execute({ limit: 5, visibility: 'public' });
assert.equal(repos.count, 1);
assert.equal(repos.items[0].fullName, 'octocat/Hello-World');
assert.equal(repos.items[0].openItems, 3);
const repoCall = calls.find((call) => call.path === '/user/repos');
assert.match(repoCall.search, /affiliation=owner%2Ccollaborator%2Corganization_member/);
assert.match(repoCall.search, /per_page=5/);

const one = await captured.tools.get('github_get_repo').execute({ repo: 'octocat/Hello-World' });
assert.equal(one.defaultBranch, 'main');
assert.equal(one.stars, 42);
assert.equal(one.branchCount, 1, 'branch count comes from the per_page=1 Link header');

const issues = await captured.tools.get('github_list_issues').execute({ repo: 'octocat/Hello-World', state: 'open', limit: 10 });
assert.equal(issues.count, 2, 'pull requests are filtered out and a second page is fetched');
assert.deepEqual(issuePages, [1, 2], 'paging stops once enough real issues are collected');
assert.equal(issues.items[0].number, 12);
assert.equal(issues.items[0].labels[0].name, 'bug');

const created = await captured.tools.get('github_create_issue').execute({ repo: 'octocat/Hello-World', title: 'New issue', labels: ['bug'] });
assert.equal(created.number, 56);
const createCall = calls.find((call) => call.path === '/repos/octocat/Hello-World/issues' && call.method === 'POST');
assert.deepEqual(createCall.body, { title: 'New issue', labels: ['bug'] });

const updated = await captured.tools.get('github_update_issue').execute({ repo: 'octocat/Hello-World', number: 12, state: 'closed' });
assert.equal(updated.state, 'closed');
const updateCall = calls.find((call) => call.method === 'PATCH');
assert.deepEqual(updateCall.body, { state: 'closed' });

const comment = await captured.tools.get('github_comment_issue').execute({ repo: 'octocat/Hello-World', number: 12, body: 'Thanks!' });
assert.equal(comment.id, 777);

const pulls = await captured.tools.get('github_list_pulls').execute({ repo: 'octocat/Hello-World' });
assert.equal(pulls.items[0].number, 34);
assert.equal(pulls.items[0].base, 'main');

const pullDetail = await captured.tools.get('github_get_pull').execute({
  repo: 'octocat/Hello-World',
  number: 34,
});
assert.equal(pullDetail.pull.title, 'Add a feature');
assert.equal(pullDetail.pull.additions, 24);
assert.equal(pullDetail.pull.deletions, 6);
assert.equal(pullDetail.pull.changedFiles, 1);
assert.equal(pullDetail.pull.mergeableState, 'clean');
assert.equal(pullDetail.files.count, 1);
assert.equal(pullDetail.files.items[0].path, 'src/a.js');
assert.equal(pullDetail.files.items[0].patchAvailable, true);
assert.equal('patch' in pullDetail.files.items[0], false, 'detail must not inline the patch');
assert.equal(pullDetail.reviews.items[0].state, 'APPROVED');
assert.equal(pullDetail.reviews.summary.approved, 1);
assert.equal(pullDetail.conversation.count, 1);
assert.equal(pullDetail.conversation.items[0].author, 'bob');
assert.equal(pullDetail.truncated, false);
assert.deepEqual(pullDetail.missing, []);
assert.equal(JSON.stringify(pullDetail).includes('test-token'), false, 'tool result must not serialize the token');

const branches = await captured.tools.get('github_list_branches').execute({ repo: 'octocat/Hello-World', limit: 5 });
assert.equal(branches.defaultBranch, 'main');
assert.equal(branches.count, 2);
assert.equal(branches.total, 2);
assert.equal(branches.items.length, 2);
assert.equal(branches.items[0].name, 'main');
assert.equal(branches.items[0].isDefault, true);
assert.equal(branches.items[0].protected, true);
assert.equal(branches.items[1].name, 'feat/x');
assert.equal(branches.items[1].aheadBy, 2);
assert.equal(branches.items[1].behindBy, 1);
assert.equal(branches.items[1].shortSha.length, 7);
assert.equal(branches.items[1].message, 'feat: add branches');
assert.ok(branches.enrichedCount >= 1, 'at least the default branch is enriched');
assert.ok(calls.some((call) => call.path === '/repos/octocat/Hello-World/compare/main...feat%2Fx'), 'compare uses an encoded branch name');
assert.equal(branches.items[1].htmlUrl, 'https://github.com/octocat/Hello-World/tree/feat%2Fx', 'branch htmlUrl points at the tree view');

const commitsList = await captured.tools.get('github_list_commits').execute({ repo: 'octocat/Hello-World', ref: 'main' });
assert.equal(commitsList.ref, 'main');
assert.equal(commitsList.count, 1);
assert.equal(commitsList.items[0].shortSha.length, 7);
assert.equal(commitsList.items[0].message, 'feat: add branches');
assert.equal(commitsList.items[0].author, 'Octo');
assert.equal(commitsList.items[0].date, '2026-11-01T00:00:00Z');
assert.ok(calls.some((call) => call.path === '/repos/octocat/Hello-World/commits' && call.search === '?sha=main&per_page=20'));

const tree = await captured.tools.get('github_list_tree').execute({ repo: 'octocat/Hello-World', ref: 'main' });
assert.equal(tree.isDirectory, true);
assert.equal(tree.items.length, 2);
assert.equal(tree.items[0].type, 'dir', 'directories sort first');
assert.equal(tree.items[0].name, 'src');
assert.equal(tree.items[1].name, 'README.md');
assert.equal(tree.truncated, false);

const file = await captured.tools.get('github_get_file').execute({ repo: 'octocat/Hello-World', path: 'README.md', ref: 'main' });
assert.equal(file.encoding, 'utf8');
assert.equal(file.text, 'hello world\n');
assert.equal(file.size, 12);
assert.equal(file.truncated, false);

// Argument validation must surface as readable errors.
await assert.rejects(
  () => captured.tools.get('github_list_issues').execute({ repo: 'not-a-repo' }),
  (error) => /owner\/name/.test(error.message),
);
await assert.rejects(
  () => captured.tools.get('github_get_repo').execute({ repo: 'private/repo' }),
  (error) => /401/.test(error.message) && /Bad credentials/.test(error.message),
);
await assert.rejects(
  () => captured.tools.get('github_update_issue').execute({ repo: 'octocat/Hello-World', number: 12, state: null }),
  (error) => /"state" must be exactly/.test(error.message),
);

// ------------------------------------------------------- real WebRoute requests

function fakeRequest(method, path, body, headers) {
  const request = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  request.method = method;
  request.url = path;
  request.headers = headers || { host: '127.0.0.1:60304' };
  return request;
}

function fakeResponse() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    finished: false,
    writeHead(status, headers) {
      this.statusCode = status;
      this.headers = headers || {};
    },
    end(chunk) {
      if (chunk !== undefined) this.body += String(chunk);
      this.finished = true;
    },
  };
}

async function request(method, path, body, headers) {
  const req = fakeRequest(method, path, body, headers);
  const res = fakeResponse();
  await captured.route.handler(req, res);
  let payload = null;
  try {
    payload = res.body ? JSON.parse(res.body) : null;
  } catch {
    payload = res.body;
  }
  return { status: res.statusCode, headers: res.headers, body: payload };
}

let response = await request('GET', '/api/github-manager/status');
assert.equal(response.status, 200);
assert.equal(response.body.ok, true);
assert.equal(response.body.data.login, 'octocat');

// Version self-check: shape only — the index fetch is network-dependent, so this
// must hold whether it succeeds or reports `failed`.
const versionResponse = await request('GET', '/api/github-manager/version');
assert.equal(versionResponse.status, 200);
assert.equal(versionResponse.body.ok, true);
assert.equal(versionResponse.body.data.plugin, 'dsh-github-manager');
assert.equal(typeof versionResponse.body.data.current, 'string');
assert.ok('latest' in versionResponse.body.data && 'updateAvailable' in versionResponse.body.data);

response = await request('GET', '/api/github-manager/repos?limit=5');
assert.equal(response.body.data.count, 1);

response = await request('GET', '/api/github-manager/issues?full_name=octocat/Hello-World&state=open');
assert.equal(response.body.data.items.length, 2);

response = await request('GET', '/api/github-manager/pulls?full_name=octocat/Hello-World');
assert.equal(response.body.data.items[0].draft, false);

response = await request('GET', '/api/github-manager/pull?full_name=octocat/Hello-World&number=34');
assert.equal(response.status, 200);
assert.equal(response.body.data.pull.title, 'Add a feature');
assert.equal(response.body.data.files.items[0].path, 'src/a.js');
assert.equal('patch' in response.body.data.files.items[0], false);
assert.equal(response.body.data.reviews.items[0].state, 'APPROVED');
assert.equal(response.body.data.conversation.count, 1);
assert.equal(response.body.data.missing.length, 0);

response = await request('GET', '/api/github-manager/pull-file?full_name=octocat/Hello-World&number=34&path=src%2Fa.js');
assert.equal(response.status, 200);
assert.equal(response.body.data.path, 'src/a.js');
assert.equal(response.body.data.patchAvailable, true);
assert.match(response.body.data.patch, /\+feature/);

response = await request('GET', '/api/github-manager/branches?full_name=octocat/Hello-World&limit=5');
assert.equal(response.status, 200);
assert.equal(response.body.data.items[0].name, 'main');

response = await request('GET', '/api/github-manager/commits?full_name=octocat/Hello-World&ref=main');
assert.equal(response.status, 200);
assert.equal(response.body.data.items[0].shortSha.length, 7);

response = await request('GET', '/api/github-manager/tree?full_name=octocat/Hello-World&ref=main');
assert.equal(response.status, 200);
assert.equal(response.body.data.items[0].type, 'dir');

response = await request('GET', '/api/github-manager/file?full_name=octocat/Hello-World&path=README.md&ref=main');
assert.equal(response.status, 200);
assert.equal(response.body.data.encoding, 'utf8');
assert.equal(response.body.data.text, 'hello world\n');

// Writes: these are the requests the old resource-based route could not carry.
response = await request('POST', '/api/github-manager/issue', { full_name: 'octocat/Hello-World', title: 'From the panel', body: 'Body', labels: ['bug'] });
assert.equal(response.status, 200);
assert.equal(response.body.ok, true);
assert.equal(response.body.data.number, 56);

response = await request('POST', '/api/github-manager/issue-state', { full_name: 'octocat/Hello-World', number: 12, state: 'closed' });
assert.equal(response.status, 200);
assert.equal(response.body.data.state, 'closed');

response = await request('POST', '/api/github-manager/comment', { full_name: 'octocat/Hello-World', number: 12, body: 'hi' });
assert.equal(response.status, 200);
assert.equal(response.body.data.id, 777);

// HTTP semantics
response = await request('HEAD', '/api/github-manager/status');
assert.equal(response.status, 200);
assert.equal(response.body, null, 'HEAD carries no body');

response = await request('PUT', '/api/github-manager/status', {});
assert.equal(response.status, 405);
assert.equal(response.headers.allow, 'GET, HEAD, POST');

response = await request('GET', '/api/github-manager/issues?full_name=nope');
assert.equal(response.status, 400);
assert.equal(response.body.ok, false);
assert.match(response.body.error.message, /owner\/name/);

response = await request('GET', '/api/github-manager/tree?full_name=nope');
assert.equal(response.status, 400);

response = await request('GET', '/api/github-manager/file?full_name=octocat/Hello-World');
assert.equal(response.status, 400);
assert.match(response.body.error.message, /"path" is required/);

response = await request('GET', '/api/github-manager/nope');
assert.equal(response.status, 404);

// GitHub API errors keep their HTTP status.
response = await request('POST', '/api/github-manager/issue', { full_name: 'private/repo', title: 'nope' });
assert.equal(response.status, 401);
assert.match(response.body.error.message, /Bad credentials/);

// The route applies Connection's admission: a rejected request never reaches GitHub.
captured.rejection = 401;
response = await request('GET', '/api/github-manager/status');
assert.equal(response.status, 401);
assert.equal(response.body.error.code, 'unauthorized');
captured.rejection = undefined;
response = await request('GET', '/api/github-manager/status');
assert.equal(response.status, 200);

// A missing connection still fails closed on older Harness versions. Harness
// 0.4 removed requestRejection; connection without that method defers to the
// Web carrier's default required auth.
captured.connection = false;
response = await request('GET', '/api/github-manager/status');
assert.equal(response.status, 503, JSON.stringify(response.body));
assert.equal(response.body.error.code, 'unavailable');
captured.connection = true;
captured.noRequestRejection = true;
response = await request('GET', '/api/github-manager/status');
assert.equal(response.status, 200, JSON.stringify(response.body));
captured.noRequestRejection = false;

// A cross-origin Origin is rejected before any GitHub call.
captured.rejection = 403;
response = await request('GET', '/api/github-manager/status', undefined, { host: '127.0.0.1:60304', origin: 'http://evil.example' });
assert.equal(response.status, 403);
captured.rejection = undefined;

// gh CLI fallback: a fake `gh auth token` must be picked up without a restart.
const { mkdtemp, writeFile, chmod, rm } = await import('node:fs/promises');
const ghDir = await mkdtemp(join(tmpdir(), 'ghm-gh-'));
try {
  const ghBin = join(ghDir, 'gh');
  await writeFile(ghBin, '#!/bin/sh\necho gho_fake_token\n');
  await chmod(ghBin, 0o755);
  delete process.env.GH_TOKEN;
  delete process.env.GITHUB_TOKEN;
  process.env.GITHUB_MANAGER_GH_BIN = ghBin;
  response = await request('GET', '/api/github-manager/status');
  assert.equal(response.status, 200);
  assert.equal(response.body.data.configured, true);
  assert.equal(response.body.data.tokenSource, 'gh-cli');
  assert.equal(response.body.data.login, 'octocat');
} finally {
  delete process.env.GITHUB_MANAGER_GH_BIN;
  await rm(ghDir, { recursive: true, force: true });
}
process.env.GITHUB_MANAGER_DISABLE_GH = '1';
response = await request('GET', '/api/github-manager/status');
assert.equal(response.body.data.configured, false);
delete process.env.GITHUB_MANAGER_DISABLE_GH;

// A missing token is reported as a configuration problem, not a crash.
delete process.env.GH_TOKEN;
delete process.env.GITHUB_TOKEN;
const missing = await captured.tools.get('github_status').execute({});
assert.equal(missing.configured, false);
await assert.rejects(
  () => captured.tools.get('github_list_repos').execute({}),
  (error) => /gh auth login/.test(error.message) && /GH_TOKEN/.test(error.message),
);
response = await request('POST', '/api/github-manager/issue', { full_name: 'octocat/Hello-World', title: 'x' });
assert.equal(response.status, 502, 'unconfigured token maps to a bad-gateway response');

// The token route stores through safeStorage; in plain Node that degrades to
// memory and must not write a plaintext file. The response must not echo it.
response = await request('POST', '/api/github-manager/token', { token: 'ghp_route_fixture_token' });
assert.equal(response.status, 200);
assert.equal(response.body.data.storage, 'memory-degraded');
assert.equal(response.body.data.persisted, false);
assert.equal(JSON.stringify(response.body).includes('ghp_route_fixture_token'), false);
const { access } = await import('node:fs/promises');
await assert.rejects(access(join(verifyDir, 'credentials.json')), /ENOENT/, 'no plaintext credential file');

// Pure credential helpers exposed through the __testing seam.
const { __testing } = plugin;
assert.equal(
  __testing.pickHostsToken('other.com:\n    oauth_token: gho_other\ngithub.com:\n    oauth_token: gho_github\n'),
  'gho_github',
  'the github.com host block wins over an earlier host',
);
assert.equal(__testing.pickHostsToken('github.com:\n    user: octocat\n'), '');
const previousHostsFile = process.env.GITHUB_MANAGER_GH_HOSTS_FILE;
delete process.env.GITHUB_MANAGER_GH_HOSTS_FILE;
const hostsCandidates = __testing.ghHostsCandidates();
assert.ok(!process.env.GITHUB_MANAGER_GH_HOSTS_FILE);
assert.match(hostsCandidates[hostsCandidates.length - 1].replace(/\\/g, '/'), /\.config\/gh\/hosts\.yml$/);
process.env.GITHUB_MANAGER_GH_HOSTS_FILE = '/tmp/ghm-custom-hosts.yml';
assert.deepEqual(__testing.ghHostsCandidates(), ['/tmp/ghm-custom-hosts.yml']);
if (previousHostsFile === undefined) delete process.env.GITHUB_MANAGER_GH_HOSTS_FILE;
else process.env.GITHUB_MANAGER_GH_HOSTS_FILE = previousHostsFile;
if (process.platform !== 'win32') assert.ok(__testing.ghBinaries().includes('gh'));

await rm(verifyDir, { recursive: true, force: true });
console.log('host verification passed:', captured.tools.size, 'tools,', calls.length, 'stubbed GitHub calls,', issuePages.length, 'issue pages');
