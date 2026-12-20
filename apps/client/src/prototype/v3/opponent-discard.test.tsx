import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { restoreMatchSession } from '@fd/rules/match-session';
import { advanceAbilityPhase } from '../../../../../packages/rules/src/ability/interpreter';
import type { MatchRoomProjection } from '@fd/rules/match-room';
import { createPostOpeningSession, dispatch, humans, type Session } from '../../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
import { V3OpponentDiscard } from './opponent-discard';

const auth = { persistenceSecret: 'v3-pepe-discard', persistenceScope: 'v3-pepe-discard' };
function dealt() {
  const session = createPostOpeningSession({
    ...auth, seed: 17, preserveRosterOrder: true, humanPlayerIds: humans,
    startingMasterIds: ['master.irisviel', 'master.peperoncino', 'master.kayneth', 'master.shinji',
      'master.kiritsugu', 'master.maiya', 'master.gatou'],
  });
  const state = session.state;
  const conversion = state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === 'master.irisviel.skill.conversion-magic')!;
  advanceAbilityPhase(state, 'advance', state.round.roundNumber);
  state.round.prioritySeat = 1;
  dispatch(session, 'p1', { type: 'activate_ability', cardInstanceId: conversion.instanceId, abilityId: 'conversion-magic.preparation' });
  return session;
}

function projection(session: Session, playerId?: string): Pick<MatchRoomProjection, 'viewer' | 'match' | 'seats'> {
  return {
    viewer: { clientId: playerId ?? 'watcher', role: playerId ? 'player' : 'spectator', isHost: false, ...(playerId ? { playerId } : {}) },
    match: session.projectToClientState(playerId ?? 'spectator:pepe-test'), seats: [],
  };
}

it('opens only for the authorized participant and never promotes private discard faces to a public entry', () => {
  const session = dealt();
  const authorized = projection(session, 'p2');
  const grant = authorized.match!.zones.find(z => z.id === 'opponent_discard')!;
  const count = grant.cardIds.length;
  expect(count).toBeGreaterThan(0);
  expect(authorized.match!.view.cards.some(c => grant.cardIds.includes(c.instanceId) && c.publiclyVisible === false)).toBe(true);

  const { rerender } = render(<V3OpponentDiscard projection={authorized} scope="pepe" />);
  const trigger = screen.getByRole('button', { name: `查看对手弃牌（${count} 张）` });
  fireEvent.click(trigger);
  const dialog = screen.getByRole('dialog', { name: '对手弃牌' });
  expect(within(dialog).getAllByRole('listitem')).toHaveLength(count);
  const close = within(dialog).getByRole('button', { name: '关闭对手弃牌' });
  expect(close).toHaveFocus();
  fireEvent.keyDown(close, { key: 'Escape' });
  expect(trigger).toHaveFocus();
  fireEvent.click(trigger);

  for (const id of ['p1', 'p3', undefined]) {
    rerender(<V3OpponentDiscard projection={projection(session, id)} scope="test-view-change" />);
    expect(screen.queryByRole('button', { name: /查看对手弃牌/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: '对手弃牌' })).not.toBeInTheDocument();
  }
});

it('does not infer permission from a card face or a stale grant, and resets the sheet on signed restore', () => {
  const session = dealt();
  const authorized = projection(session, 'p2');
  const { rerender } = render(<V3OpponentDiscard projection={authorized} scope="before-restore" />);
  fireEvent.click(screen.getByRole('button', { name: /查看对手弃牌/ }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  const restored = restoreMatchSession(session.serializeSession(), auth);
  const resumed = projection(restored, 'p2');
  rerender(<V3OpponentDiscard projection={resumed} scope="after-restore" />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /查看对手弃牌/ }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  const revoked = projection(restored, 'p2');
  revoked.match!.zones = revoked.match!.zones.filter(z => z.id !== 'opponent_discard');
  rerender(<V3OpponentDiscard projection={revoked} scope="after-restore" />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /查看对手弃牌/ })).not.toBeInTheDocument();
  rerender(<V3OpponentDiscard projection={resumed} scope="after-restore" />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('renders no extra face if a zone entry is absent or opaque in the current authorization', () => {
  const authorized = projection(dealt(), 'p2');
  const grant = authorized.match!.zones.find(z => z.id === 'opponent_discard')!;
  const source = authorized.match!.view.cards.find(c => grant.cardIds.includes(c.instanceId) && !c.faceDown)!;
  const allowedCount = grant.cardIds.length;
  authorized.match!.view.cards.push(
    { ...source, instanceId: 'other-public-unlisted', definitionId: 'other-public-unlisted', publiclyVisible: true },
    { ...source, instanceId: 'dark-listed', definitionId: 'must-not-render', faceDown: true },
    { ...source, instanceId: 'wrong-zone-listed', definitionId: 'wrong-zone-must-not-render', zone: 'hand' },
  );
  grant.cardIds.push('dark-listed', 'wrong-zone-listed', 'missing-listed');
  render(<V3OpponentDiscard projection={authorized} scope="current" />);
  fireEvent.click(screen.getByRole('button', { name: `查看对手弃牌（${allowedCount} 张）` }));
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getAllByRole('listitem')).toHaveLength(allowedCount);
  expect(dialog).not.toHaveTextContent(/other-public-unlisted|must-not-render|missing-listed/);
});
