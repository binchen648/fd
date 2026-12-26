import assert from 'node:assert/strict';
import { test } from 'node:test';
import { approvedReviewer, approvedOwnerComment, resolveReviewApproval } from './gate-approval.mjs';

const head = 'a'.repeat(40);
const base = { owner: 'owner', author: 'contributor', head, configured: 'trusted' };
const review = (id, user = 'owner', state = 'APPROVED', commit = head, association = 'OWNER', type = 'User') => ({
  id, user: { login: user, type }, state, commit_id: commit, author_association: association,
  submitted_at: new Date(Date.UTC(2026, 0, 1, 0, 0, id)).toISOString(),
});
const decide = (...reviews) => approvedReviewer({ ...base, reviews });

test('only independent explicit trusted reviewers for exact head grant allowance', () => {
  assert.equal(decide(review(1)), 'owner');
  assert.equal(decide(review(1, 'trusted', 'APPROVED', head, 'COLLABORATOR')), 'trusted');
  assert.equal(decide(review(1, 'unknown', 'APPROVED', head, 'COLLABORATOR')), null);
  assert.equal(decide(review(1, 'owner', 'APPROVED', head, 'OWNER', 'Bot')), null);
  assert.equal(decide(review(1, 'owner', 'APPROVED', 'b'.repeat(40))), null);
  assert.equal(decide(review(1, 'trusted', 'APPROVED', head, 'NONE')), null);
  assert.equal(approvedReviewer({ ...base, author: 'OWNER', reviews: [review(1)] }), null);
});

test('dismissal, changes requested or later SHA invalidates previous approval; comments do not', () => {
  assert.equal(decide(review(1), review(2, 'owner', 'COMMENTED')), 'owner');
  assert.equal(decide(review(1), review(2, 'owner', 'CHANGES_REQUESTED')), null);
  assert.equal(decide(review(2, 'owner', 'DISMISSED'), review(1)), null);
  assert.equal(decide(review(1), review(2, 'owner', 'APPROVED', 'b'.repeat(40))), null);
});

test('API failure and changed head fail closed, labels cannot approve', async () => {
  const pull_request = { number: 3, head: { sha: head }, base: { ref: 'main', repo: { full_name: 'owner/fd', owner: { login: 'owner', id: 23 } } } };
  const pr = { ...pull_request, state: 'open', user: { login: 'contributor' }, labels: [{ name: 'approved' }] };
  const context = { event: { pull_request }, repository: 'owner/fd', token: 'fake' };
  const response = body => ({ ok: true, json: async () => body });
  await assert.rejects(resolveReviewApproval({ ...context, fetchImpl: async () => ({ ok: false, status: 403 }) }), /evidence unavailable/);
  await assert.rejects(resolveReviewApproval({ ...context, fetchImpl: async () => response({ ...pr, head: { sha: 'b'.repeat(40) } }) }), /fresh run/);
  assert.equal(await resolveReviewApproval({ ...context, fetchImpl: async url => response(url.includes('/reviews?') || url.includes('/comments?') ? [] : pr) }), null);
  assert.equal(await resolveReviewApproval({ ...context, fetchImpl: async url => response(url.includes('/reviews?') ? [review(1)] : pr) }), 'owner');
});

test('submission order, not creation id, controls latest actionable review', () => {
  const delayed = { ...review(1, 'owner', 'CHANGES_REQUESTED'), submitted_at: '2026-02-01T00:00:00Z' };
  assert.equal(decide(delayed, review(2)), null);
  assert.throws(() => decide({ ...review(1), submitted_at: undefined }), /submission timestamp/);
});

const ownerComment = overrides => ({
  user: { login: 'owner', id: 23, type: 'User' }, author_association: 'OWNER',
  body: '/gate-approve ' + head, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
});
test('only exact unedited owner operator marker grants approval', () => {
  const check = comment => approvedOwnerComment({ owner: 'owner', ownerId: 23, head, comments: [comment] });
  assert.equal(check(ownerComment()), true);
  assert.equal(check(ownerComment({ user: { login: 'trusted', type: 'User' } })), false);
  assert.equal(check(ownerComment({ user: { login: 'owner', type: 'Bot' } })), false);
  assert.equal(check(ownerComment({ author_association: 'COLLABORATOR' })), false);
  assert.equal(check(ownerComment({ user: { login: 'owner', type: 'User', id: 24 } })), false);
  assert.equal(check(ownerComment({ updated_at: '2026-01-02T00:00:00Z' })), false);
  assert.equal(check(ownerComment({ body: '/gate-approve ' + 'b'.repeat(40) })), false);
  assert.equal(check(ownerComment({ body: 'quoted: /gate-approve ' + head })), false);
});

test('single-owner exact-head operator comment is allowed but trusted review veto is not bypassed', async () => {
  const pull_request = { number: 3, head: { sha: head }, base: { ref: 'main', repo: { full_name: 'owner/fd', owner: { login: 'owner', id: 23 } } } };
  const pr = { ...pull_request, state: 'open', user: { login: 'owner' } };
  const context = { event: { pull_request }, repository: 'owner/fd', token: 'fake', configured: 'trusted' };
  const decide = reviews => resolveReviewApproval({ ...context, fetchImpl: async url => ({
    ok: true, json: async () => url.includes('/reviews?') ? reviews : url.includes('/comments?') ? [ownerComment()] : pr,
  }) });
  assert.equal(await decide([]), 'owner');
  let reads = 0;
  await assert.rejects(resolveReviewApproval({ ...context, fetchImpl: async url => ({
    ok: true, json: async () => url.includes('/reviews?') ? [] : url.includes('/comments?') ? [ownerComment()] : ++reads > 1 ? { ...pr, base: { ...pr.base, repo: { ...pr.base.repo, owner: { login: 'owner', id: 24 } } } } : pr,
  }) }), /repository owner identity changed/);
  assert.equal(await decide([review(1, 'trusted', 'CHANGES_REQUESTED', head, 'COLLABORATOR')]), null);
  assert.equal(await decide([review(1, 'trusted', 'DISMISSED', head, 'COLLABORATOR')]), null);
});