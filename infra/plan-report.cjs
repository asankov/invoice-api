const fs = require('node:fs');

const labels = {
  create: '🟢 Create',
  update: '🟡 Update',
  delete: '🔴 Destroy',
  read: '🔵 Read',
};

function escapeCell(value) {
  return String(value).replaceAll('|', '&#124;').replaceAll('`', '&#96;').replace(/[\r\n]/g, ' ');
}

function diffText(text) {
  return text.replace(/^([ \t]*)(\+\/-|-\/\+|\+|-|~) (.*)$/gm, (_, indent, action, rest) => {
    const prefix = action === '+' || action === '-' ? action : '!';
    return `${prefix} ${indent}${rest}`;
  });
}

function renderPlanReport(plan, text, { sha, runUrl, mode }) {
  const counts = { create: 0, update: 0, delete: 0 };
  const changes = (plan.resource_changes || []).filter(({ change }) => !change.actions.every((action) => action === 'no-op'));
  const rows = changes.slice(0, 60).map(({ address, change }) => {
    for (const action of change.actions) {
      if (Object.hasOwn(counts, action)) counts[action] += 1;
    }
    const replace = change.actions.includes('create') && change.actions.includes('delete');
    const label = replace ? '🟠 Replace' : change.actions.map((action) => labels[action] || escapeCell(action)).join(', ');
    return `| ${label} | \`${escapeCell(address).slice(0, 300)}\` |`;
  });
  // Count every resource, even when the resource table is abbreviated.
  for (const { change } of changes.slice(60)) {
    for (const action of change.actions) {
      if (Object.hasOwn(counts, action)) counts[action] += 1;
    }
  }
  const outputsChanged = Object.values(plan.output_changes || {}).some(({ actions }) => actions.some((action) => action !== 'no-op'));
  const production = mode === 'production';
  const marker = `<!-- terraform-plan-report:${production ? 'production' : 'preview'} -->`;
  const heading = production ? 'Production plan' : 'PR preview';
  const table = rows.length
    ? ['| Action | Resource |', '| --- | --- |', ...rows, ...(changes.length > 60 ? [`| … | ${changes.length - 60} more resources; see the full run |`] : [])].join('\n')
    : outputsChanged ? 'Only Terraform output values change.' : '**No resource changes.**';
  const intro = [
    marker,
    `## Terraform · ${heading}`,
    `**🟢 ${counts.create} to add · 🟡 ${counts.update} to change · 🔴 ${counts.delete} to destroy**`,
    `Commit: \`${sha.slice(0, 12)}\` · [Open workflow run](${runUrl})`,
    production ? 'Review this production plan before approving apply in the workflow.' : 'Preview against production state. A fresh plan is generated after merge; this PR cannot apply changes.',
    table,
    '<details>\n<summary>Full plan — colored diff</summary>\n',
    '`+` additions · `!` updates/replacements · `-` removals\n',
  ].join('\n\n');
  let diff = diffText(text);
  const limit = Math.max(0, 58000 - intro.length);
  const truncated = diff.length > limit;
  diff = diff.slice(0, limit);
  // Terraform string values can contain backticks; keep them inside the code block.
  const fence = '`'.repeat(Math.max(3, ...[...diff.matchAll(/`+/g)].map((match) => match[0].length + 1)));
  return `${intro}${fence}diff\n${diff}\n${fence}\n${truncated ? '\nPlan abbreviated to fit a GitHub comment. See the workflow run for full output.\n' : ''}\n</details>\n`;
}

async function publishPlanComment({ github, context, core, body, mode }) {
  const marker = `<!-- terraform-plan-report:${mode === 'production' ? 'production' : 'preview'} -->`;
  let numbers;
  if (context.eventName === 'pull_request') {
    const pr = context.payload.pull_request;
    const { data: current } = await github.rest.pulls.get({ ...context.repo, pull_number: pr.number });
    if (current.head.sha !== pr.head.sha) {
      core.info('A newer PR commit exists; keeping its plan comment.');
      return;
    }
    numbers = [pr.number];
  } else {
    const pulls = await github.paginate(github.rest.repos.listPullRequestsAssociatedWithCommit, {
      ...context.repo, commit_sha: context.sha, per_page: 100,
    });
    numbers = pulls.filter((pr) => pr.merged_at && pr.merge_commit_sha === context.sha && pr.base.ref === 'main').map((pr) => pr.number);
  }
  for (const number of numbers) {
    const comments = await github.paginate(github.rest.issues.listComments, {
      ...context.repo, issue_number: number, per_page: 100,
    });
    const existing = comments.find((comment) => comment.user?.type === 'Bot' && comment.body?.startsWith(marker));
    if (existing) {
      await github.rest.issues.updateComment({ ...context.repo, comment_id: existing.id, body });
    } else {
      await github.rest.issues.createComment({ ...context.repo, issue_number: number, body });
    }
  }
}

async function reportPlan({ github, context, core }) {
  const plan = JSON.parse(fs.readFileSync(process.env.PLAN_JSON_PATH, 'utf8'));
  // The text form redacts Terraform-sensitive values. Never publish raw JSON values.
  const text = fs.readFileSync(process.env.PLAN_TEXT_PATH, 'utf8');
  const mode = context.eventName === 'pull_request' ? 'preview' : 'production';
  const runUrl = `${context.serverUrl}/${context.repo.owner}/${context.repo.repo}/actions/runs/${context.runId}`;
  const body = renderPlanReport(plan, text, { sha: context.sha, runUrl, mode });
  await core.summary.addRaw(body).write();
  try {
    await publishPlanComment({ github, context, core, body, mode });
  } catch (error) {
    // Reporting must not prevent a valid production plan from being approved.
    core.warning(`Could not publish the PR plan comment: ${error.message}. The report is available in the run summary.`);
  }
}

module.exports = { diffText, renderPlanReport, publishPlanComment, reportPlan };
