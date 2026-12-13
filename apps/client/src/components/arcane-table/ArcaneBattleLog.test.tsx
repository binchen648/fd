import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ArcaneBattleLog } from './ArcaneBattleLog';

it('renders an authoritative shared victory without the all-players-lost label', () => {
  render(<ArcaneBattleLog logs={[]} replay={[]} finalRanking={[]} playersById={new Map()}
    outcome={{ kind:'co_winners', reason:'iliya_heavens_cup', round:11, winnerPlayerIds:['p2','p4'] }}
    onRestoreReplay={() => {}} />);
  expect(screen.getByText('\u5171\u540c\u83b7\u80dc')).toBeInTheDocument();
  expect(screen.getByText('p2\u3001p4')).toBeInTheDocument();
  expect(screen.queryByText('\u5723\u676f\u6ea2\u51fa\uff1a\u5168\u5458\u5931\u8d25')).not.toBeInTheDocument();
});
