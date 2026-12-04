const assert = require('node:assert/strict');
const test = require('node:test');
const { diffText, renderPlanReport, publishPlanComment } = require('./plan-report.cjs');

const options = { sha: '1234567890abcdef', runUrl: 'https://github.com/example/repo/actions/runs/42', mode: 'preview' };
const resource = (address, actions) => ({ address, change: { actions } });

test('reports creates, updates, destroys, and replacements with accurate counts', () => {
  const report = renderPlanReport({ resource_changes: [
    resource('cloudflare_workers_custom_domain.invoices', ['create']),
    resource('cloudflare_d1_database.invoicer', ['update']),
    resource('example.old', ['delete']),
    resource('example.replaced', ['delete', 'create']),
    resource('example.unchanged', ['no-op']),
  ] }, '  + hostname = "invoices.asankov.dev"', options);
  assert.match(report, /2 to add.*1 to change.*2 to destroy/);
  assert.match(report, /🟠 Replace/);
  assert.match(report, /cloudflare_workers_custom_domain.invoices/);
  assert.doesNotMatch(report, /example.unchanged/);
  assert.match(report, /this PR cannot apply changes/);
});

test('puts Terraform action markers at column zero for diff highlighting', () => {
  const text = '\n  + resource "a" {\n      + hostname = "app.example.com"\n      ~ count = 1 -> 2\n      - old = "value"\n  -/+ resource "b" {\n';
  assert.equal(diffText(text), '\n+   resource "a" {\n+       hostname = "app.example.com"\n!       count = 1 -> 2\n-       old = "value"\n!   resource "b" {\n');
});

test('does not expose raw sensitive values from the JSON plan', () => {
  const plan = { resource_changes: [{
    ...resource('example.secret', ['update']),
    change: { actions: ['update'], before: { password: 'old-private-password' }, after: { password: 'new-private-password' } },
  }] };
  const report = renderPlanReport(plan, '  ~ password = (sensitive value)', options);
  assert.match(report, /sensitive value/);
  assert.doesNotMatch(report, /old-private-password|new-private-password/);
});

test('distinguishes no-op and output-only plans', () => {
  assert.match(renderPlanReport({}, 'No changes.', options), /No resource changes/);
  const outputOnly = { output_changes: { app_url: { actions: ['create'] } } };
  assert.match(renderPlanReport(outputOnly, 'Changes to Outputs:', options), /Only Terraform output values change/);
});

test('keeps large reports within comment limits while counting all resources', () => {
  const plan = { resource_changes: Array.from({ length: 100 }, (_, i) => resource(`example.resource_${i}`, ['create'])) };
  const report = renderPlanReport(plan, 'long plan line\n'.repeat(10000), options);
  assert.ok(report.length < 65536);
  assert.match(report, /100 to add/);
  assert.match(report, /40 more resources/);
  assert.match(report, /Plan abbreviated/);
  assert.match(report, /<\/details>\n$/);
});

test('keeps backticks in Terraform string values inside the diff fence', () => {
  const report = renderPlanReport({}, '  + text = "```"', options);
  assert.match(report, /````diff\n/);
  assert.match(report, /\n````\n/);
});

function client(comments = [], pulls = []) {
  const calls = [];
  const github = {
    rest: {
      pulls: { get: async () => ({ data: { head: { sha: 'head-sha' } } }) },
      repos: { listPullRequestsAssociatedWithCommit: () => {} },
      issues: {
        listComments: () => {},
        createComment: async (args) => calls.push(['create', args]),
        updateComment: async (args) => calls.push(['update', args]),
      },
    },
    paginate: async (method) => method === github.rest.issues.listComments ? comments : pulls,
  };
  return { github, calls };
}
const prContext = { eventName: 'pull_request', repo: { owner: 'example', repo: 'repo' }, payload: { pull_request: { number: 10, head: { sha: 'head-sha' } } } };
const core = { info: () => {} };

test('creates a plan comment and then updates the bot comment rather than adding duplicates', async () => {
  const marker = '<!-- terraform-plan-report:preview -->';
  const fresh = client();
  await publishPlanComment({ github: fresh.github, context: prContext, core, mode: 'preview', body: `${marker}\nNew plan` });
  assert.equal(fresh.calls[0][0], 'create');
  const existing = client([
    { id: 1, user: { type: 'User' }, body: marker },
    { id: 2, user: { type: 'Bot' }, body: `${marker}\nOld plan` },
  ]);
  await publishPlanComment({ github: existing.github, context: prContext, core, mode: 'preview', body: `${marker}\nNew plan` });
  assert.equal(existing.calls.length, 1);
  assert.equal(existing.calls[0][0], 'update');
  assert.equal(existing.calls[0][1].comment_id, 2);
});

test('does not overwrite a newer PR commit report with a stale run', async () => {
  const { github, calls } = client();
  github.rest.pulls.get = async () => ({ data: { head: { sha: 'newer-head' } } });
  await publishPlanComment({ github, context: prContext, core, mode: 'preview', body: 'Old plan' });
  assert.equal(calls.length, 0);
});

test('publishes the production report only to the PR merged for this commit', async () => {
  const pulls = [
    { number: 10, merged_at: 'today', merge_commit_sha: 'merge-sha', base: { ref: 'main' } },
    { number: 11, merged_at: null, merge_commit_sha: 'merge-sha', base: { ref: 'main' } },
    { number: 12, merged_at: 'today', merge_commit_sha: 'other-sha', base: { ref: 'main' } },
  ];
  const { github, calls } = client([], pulls);
  const context = { ...prContext, eventName: 'push', sha: 'merge-sha' };
  await publishPlanComment({ github, context, core, mode: 'production', body: 'Production plan' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1].issue_number, 10);
});
