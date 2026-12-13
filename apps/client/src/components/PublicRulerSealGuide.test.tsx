
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { PlaytestClientFixture } from '../state/playtest-fixture-loader';
import { PublicRulerSealGuide } from './PublicRulerSealGuide';

type Player = PlaytestClientFixture['players'][number];
const players = (visibility: 'public' | 'private') => [{
  id: 'p2',
  tokens: [{ id: 'ruler.seal', labelZh: '裁决者令咒', stacks: 1, visibility }],
}] as Player[];

it('states the ordinary issuer-to-recipient rule and the Kagetora exception when a public seal exists', () => {
  render(<PublicRulerSealGuide players={players('public')}/>);
  expect(screen.getByText('全局规则 · 裁决者令咒')).toBeDefined();
  expect(screen.getByText('普通令咒：发放者对收到令咒的玩家使用。')).toBeDefined();
  expect(screen.getByText('长尾景虎是例外：收到令咒的玩家可反过来对景虎使用。')).toBeDefined();
  expect(screen.queryByRole('button', { name: '使用裁决者令咒' })).toBeNull();
});

it('does not surface the guide from a non-public seal', () => {
  render(<PublicRulerSealGuide players={players('private')}/>);
  expect(screen.queryByText('全局规则 · 裁决者令咒')).toBeNull();
});
