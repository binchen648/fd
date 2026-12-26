import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const login = value => typeof value === 'string' && /^[a-z0-9](?:[a-z0-9-]{0,38})$/i.test(value)
  ? value.toLowerCase() : '';
const sha = value => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);

// Review authority comes only from the current repository owner or an explicit
// repository-settings allowlist. No labels, PR text, or candidate files can confer it.
function reviewDecision({ owner, author, head, configured = '', reviews }) {
  if (!login(owner) || !login(author) || !sha(head) || !Array.isArray(reviews)) {
    throw new Error('Invalid trusted review context');
  }
  const configuredLogins = configured.split(',').map(value => value.trim()).filter(Boolean);
  if (configuredLogins.some(value => !login(value))) throw new Error('Invalid GATE_ALLOW_REVIEWERS login');
  const trusted = new Set([login(owner), ...configuredLogins.map(login)]);
  trusted.delete(login(author)); // never approve one's own PR
  const latest = new Map();
  for (const review of reviews) {
    const user = login(review?.user?.login);
    if (!trusted.has(user) || review?.user?.type !== 'User') continue;
    // A mere comment neither grants nor withdraws an actionable review.
    if (review.state === 'COMMENTED') continue;
    if (!Number.isSafeInteger(review.id) || review.id < 1
      || !['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED', 'PENDING'].includes(review.state)) {
      throw new Error('Unexpected trusted review record');
    }
    if (review.state === 'PENDING') continue;
    const submitted = typeof review.submitted_at === 'string' ? Date.parse(review.submitted_at) : NaN;
    if (!Number.isFinite(submitted)) throw new Error('Missing trusted review submission timestamp');
    const previous = latest.get(user);
    const previousTime = previous ? Date.parse(previous.submitted_at) : -Infinity;
    if (submitted > previousTime || (submitted === previousTime && review.id > previous.id)) latest.set(user, review);
  }
  const veto = [...latest.values()].some(review => review.commit_id === head && ['CHANGES_REQUESTED', 'DISMISSED'].includes(review.state));
  if (veto) return { reviewer: null, veto: true };
  for (const [user, review] of latest) {
    if (review.state === 'APPROVED' && review.commit_id === head
      && (user === login(owner) ? review.author_association === 'OWNER'
        : ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(review.author_association))) return { reviewer: user, veto: false };
  }
  return { reviewer: null, veto: false };
}

export function approvedReviewer(context) { return reviewDecision(context).reviewer; }

// An explicit unedited GitHub owner comment is an operator authorization, not a
// self-review. Agents must never create this marker, even on owner credentials.
export function approvedOwnerComment({ owner, ownerId, head, comments }) {
  if (!login(owner) || !Number.isSafeInteger(ownerId) || ownerId < 1 || !sha(head) || !Array.isArray(comments)) throw new Error('Invalid trusted owner comment context');
  return comments.some(comment => comment?.user?.type === 'User'
    && login(comment.user.login) === login(owner) && comment.user.id === ownerId
    && comment.author_association === 'OWNER'
    && comment.body?.trim() === '/gate-approve ' + head
    && comment.created_at === comment.updated_at
    && Number.isFinite(Date.parse(comment.created_at)));
}

export async function resolveReviewApproval({ event, repository, token, configured = '', fetchImpl = fetch }) {
  const pr = event?.pull_request;
  const parts = typeof repository === 'string' ? repository.split('/') : [];
  if (parts.length !== 2 || !login(parts[0]) || !/^[a-zA-Z0-9_.-]+$/.test(parts[1])
    || !Number.isSafeInteger(pr?.number) || pr.number < 1 || !sha(pr?.head?.sha)
    || pr?.base?.ref !== 'main' || pr?.base?.repo?.full_name?.toLowerCase() !== repository.toLowerCase()
    || !token) throw new Error('Missing trusted pull request context');
  const repoPath = '/repos/' + parts.map(encodeURIComponent).join('/');
  const path = '/pulls/' + pr.number;
  async function get(suffix) {
    const response = await fetchImpl('https://api.github.com' + repoPath + suffix, {
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'fd-gate-approval' },
    });
    if (!response.ok) throw new Error('GitHub review evidence unavailable: HTTP ' + response.status);
    return response.json();
  }
  const validate = current => {
    if (current?.head?.sha !== pr.head.sha || current?.state !== 'open'
      || current?.base?.ref !== 'main' || current?.base?.repo?.full_name?.toLowerCase() !== repository.toLowerCase()
      || !login(current?.user?.login)) throw new Error('PR changed or is unavailable; require a fresh run');
    const owner = current.base.repo.owner;
    if (login(owner?.login) !== login(parts[0]) || !Number.isSafeInteger(owner?.id) || owner.id < 1) throw new Error('Missing verified repository owner identity');
    return { author: login(current.user.login), ownerId: owner.id };
  };
  const { author, ownerId } = validate(await get(path));
  async function verifyIdentity() {
    const current = validate(await get(path));
    if (current.author !== author || current.ownerId !== ownerId) throw new Error('PR author or repository owner identity changed; require a fresh run');
  }
  const reviews = [];
  for (let page = 1; page <= 100; ++page) {
    const rows = await get(path + '/reviews?per_page=100&page=' + page);
    if (!Array.isArray(rows)) throw new Error('Invalid review list');
    reviews.push(...rows);
    if (rows.length < 100) {
      const decision = reviewDecision({ owner: parts[0], author, head: pr.head.sha, configured, reviews });
      await verifyIdentity();
      if (decision.veto) return null;
      if (decision.reviewer) return decision.reviewer;
      const comments = [];
      for (let commentPage = 1; commentPage <= 100; ++commentPage) {
        const commentRows = await get('/issues/' + pr.number + '/comments?per_page=100&page=' + commentPage);
        if (!Array.isArray(commentRows)) throw new Error('Invalid PR comment list');
        comments.push(...commentRows);
        if (commentRows.length < 100) {
          await verifyIdentity();
          return approvedOwnerComment({ owner: parts[0], ownerId, head: pr.head.sha, comments }) ? parts[0].toLowerCase() : null;
        }
      }
      throw new Error('Comment history exceeded safe pagination limit');
    }
  }
  throw new Error('Review history exceeded safe pagination limit');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { GITHUB_EVENT_PATH, GITHUB_REPOSITORY, GH_TOKEN, GATE_ALLOW_REVIEWERS } = process.env;
    const reviewer = await resolveReviewApproval({
      event: JSON.parse(readFileSync(GITHUB_EVENT_PATH, 'utf8')),
      repository: GITHUB_REPOSITORY, token: GH_TOKEN, configured: GATE_ALLOW_REVIEWERS,
    });
    if (!reviewer) throw new Error('Protected policy change or new/expanded verified_allow requires a trusted APPROVED review or explicit unedited repository-owner /gate-approve <exact-head-SHA> comment; then rerun. Agents must never create approval.');
    console.log('Exact-head allowance review verified: ' + reviewer);
  } catch (error) {
    console.error('::error::' + error.message);
    process.exitCode = 1;
  }
}