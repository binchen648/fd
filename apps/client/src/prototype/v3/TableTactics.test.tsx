import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ClientAvailableAction, InspectableCard } from '../../state/playtest-fixture-loader';
import { routeTableActions } from './table-action-owners';
import { V3PhaseAbilityPanel } from './V3PhaseAbilityPanel';
import { buildTactics, type TacticEntry } from './TableTactics';

const activate = (cardInstanceId: string, abilityId: string, ownerPlayerId = 'p1'): ClientAvailableAction => ({
  actionId: abilityId, kind: 'play_card', label: '发动 ' + abilityId,
  ownerPlayerId, sourceCardInstanceId: cardInstanceId,
  backendCommand: { type: 'activate_ability', cardInstanceId, abilityId },
});
const card = (id: string, extra: Partial<InspectableCard> = {}) => ({
  instanceId: id, definitionId: id, name: id, cardType: '从者技能', rulesSummaryZh: '', visibility: '公开', ...extra,
}) as InspectableCard;
const cards = new Map([
  ['skill',card('skill')],
  ['seal',card('seal', { cardType: '令咒' })],
  ['secret-card-id',card('secret-card-id', { visibility: '暗置', name:'私密牌面', imageUrl:'/private.png' })],
]);
const input = { viewer:'p1', windows:[], skillCards:new Set(['skill','secret-card-id']), hiddenSources:new Set(['secret-card-id']), specialCards:new Set(['library']), residualCards:new Set(['digest']) };
const derive = (actions: ClientAvailableAction[], viewer = input.viewer) => buildTactics(
  routeTableActions({...input, viewer, actions}), cards, new Set(['seal']), new Set(['master']));

describe('战术页 · Runtime 已归属的入口索引', () => {
  it('keeps distinct skills; excludes standard actions, payment mirrors, peer and spectator actions', () => {
    const a = activate('skill','a');
    const b = activate('skill','b');
    const seal = activate('seal','recover');
    const native = activate('master','cue');
    const other = activate('skill','peer','p2');
    const move: ClientAvailableAction = { ...a, backendCommand:{type:'skip_normal_move'} };
    const rows = derive([a,{...a,actionId:'mirror'},b,seal,native,other,move]);
    expect(rows.map(row => [row.group,row.source])).toEqual([['seal','phase'],['master','phase'],['card','skills'],['card','skills']]);
    expect(derive([a,seal], '')).toEqual([]);
    expect(derive([a,seal], 'p2')).toEqual([]);
  });

  it('links source controls without a duplicate submit; preserves one phase fallback and hides secret faces', () => {
    const tactics = derive([activate('skill','a'),activate('seal','recover'),activate('secret-card-id','secret-ability-id')]);
    const send = vi.fn();
    const locate = vi.fn<(entry: TacticEntry) => void>();
    render(<V3PhaseAbilityPanel phaseLabel="行动阶段" tactics={tactics}
      availableActions={tactics.filter(t=>t.source==='phase').map(t=>t.action)} interactionWindows={[]}
      cardsById={cards} cardZoneLabelById={new Map()} onDispatchAction={send} onInspectCard={vi.fn()} onLocateTactic={locate} />);
    fireEvent.click(screen.getByRole('button',{name:'前往技能区：发动 a'}));
    expect(locate).toHaveBeenCalledWith(expect.objectContaining({cardId:'skill'}));
    expect(send).not.toHaveBeenCalled();
    expect(screen.queryByText('私密牌面')).not.toBeInTheDocument();
    expect(screen.queryByText(/secret-ability-id/)).not.toBeInTheDocument();
    expect(document.querySelector('img[src*="private"]')).toBeNull();
    expect(document.body.innerHTML).not.toMatch(/secret-card-id|secret-ability-id|data-table-tactic-key|data-table-command-key/);
    expect(screen.getByRole('button',{ name:'暗置牌的可用行动' })).toBeInTheDocument();
    expect(document.querySelectorAll('[data-table-submit-card]')).toHaveLength(1);
    const execute = screen.getByRole('button',{name:'发动 recover'});
    expect(execute).toHaveTextContent(/^发动$/);
    expect(screen.getAllByText('发动 recover',{exact:true})).toHaveLength(1);
    fireEvent.click(execute);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('does not collapse different event-source choices or expose internal IDs', () => {
    const command = activate('skill','先启');
    const src = (locationId: string, attackInstanceId: string): ClientAvailableAction => ({
      ...command, backendCommand:{ type:'activate_ability', cardInstanceId:'skill', abilityId:'先启',
        eventSource:{ locationId, name:'入夜', attackInstanceId } },
    });
    const entries = buildTactics(routeTableActions({...input,actions:[src('one','opaque-1'),src('one','opaque-2'),src('two','opaque-3')]}),
      cards, new Set(), new Set(), new Map([['one','深山町'],['two','新都']]));
    expect(new Set(entries.map(entry=>entry.label)).size).toBe(3);
    expect(entries.map(entry=>entry.label)).toEqual(['发动 先启 · 入夜 · 深山町 · 选项 1','发动 先启 · 入夜 · 深山町 · 选项 2','发动 先启 · 入夜 · 新都']);
  });
  it('keeps the other legitimate tactic routes anchored to their actual controls', () => {
    const rows = derive([activate('library','draw'),activate('digest','harvest')]);
    expect(rows.map(row => [row.cardId,row.source])).toEqual([['library','special'],['digest','residual']]);
  });
});
