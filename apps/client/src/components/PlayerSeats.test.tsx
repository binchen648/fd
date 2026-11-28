import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import PlayerSeats from './PlayerSeats';
it('shows VP and mana with no retired military statistic',()=>{
 render(<PlayerSeats players={[{id:'p1',seat:1,status:'active',masterCardId:'m',servantCardId:'s',vp:4,mana:5}]} />);
 expect(screen.getByText('VP')).toBeInTheDocument();expect(screen.getByText('MANA')).toBeInTheDocument();expect(screen.queryByText('MIL')).not.toBeInTheDocument();
});
