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

describe('操作栏 · Runtime 已归属的入口索引', () => {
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

describe('操作条目 · 仅使用当前视角的能力信息', () => {
  function panel(actions: ClientAvailableAction[], faces: Map<string, InspectableCard> = cards) {
    const tactics = buildTactics(routeTableActions({ ...input, actions }), faces, new Set(['seal']), new Set());
    const send = vi.fn();
    const locate = vi.fn();
    const rendered = render(<V3PhaseAbilityPanel phaseLabel="行动阶段" tactics={tactics}
      availableActions={tactics.filter(t=>t.source==='phase').map(t=>t.action)} interactionWindows={[]}
      cardsById={faces} cardZoneLabelById={new Map()} onDispatchAction={send} onInspectCard={vi.fn()} onLocateTactic={locate} />);
    return { ...rendered, send, locate, tactics };
  }

  it('shows two public Magic Bullet event actions without exposing any concealed attack or paying on render', () => {
    const source='virtual-magic-bullet';
    const ability='neutral-event.pay-one-to-triple-own-attack-addend';
    const faces=new Map(cards).set('attack-1',card('attack-1',{name:'魔术攻击甲'}))
      .set('attack-2',card('attack-2',{name:'魔术攻击乙'}));
    const forAttack=(attackInstanceId:string):ClientAvailableAction=>({
      ...activate(source,ability), label:'发动事件能力',
      backendCommand:{type:'activate_ability',cardInstanceId:source,abilityId:ability,
        eventSource:{locationId:'shinto',name:'魔弹',attackInstanceId}},
    });
    const first=forAttack('attack-1'),second=forAttack('attack-2');
    const {send,tactics}=panel([first,second],faces);
    expect(send).not.toHaveBeenCalled();
    const a=screen.getByRole('button',{name:/魔弹.*魔术攻击甲/});
    const b=screen.getByRole('button',{name:/魔弹.*魔术攻击乙/});
    fireEvent.click(a);
    fireEvent.click(b);
    expect(send.mock.calls.map(([action])=>action.backendCommand)).toEqual([first.backendCommand,second.backendCommand]);
    const obscured=buildTactics(routeTableActions({...input,actions:[forAttack('secret-card-id')]}),faces,new Set(),new Set());
    expect(obscured[0]?.label).toContain('魔弹');
    expect(obscured[0]?.label).not.toMatch(/私密牌面|secret-card-id/);
    expect(tactics.every(row=>row.source==='phase')).toBe(true);
  });
  it('labels all seven eligible public event actions and forwards the authoritative command unchanged', () => {
    const cases = [
      ['优势火力学说',true],['魔弹',true],['破绽',true],['侧踢',true],
      ['时来运转',false],['奋笔疾书',false],['我推的圣女',false],
    ] as const;
    const faces=new Map(cards).set('attack-1',card('attack-1',{name:'可见攻击'}));
    const actions=cases.map(([name,hasTarget],i):ClientAvailableAction=>({
      ...activate('virtual-event-'+i,'event-ability-'+i),
      backendCommand:{type:'activate_ability',cardInstanceId:'virtual-event-'+i,abilityId:'event-ability-'+i,
        eventSource:{locationId:'shinto',name,...(hasTarget?{attackInstanceId:'attack-1'}:{})}},
    }));
    const {send,container}=panel(actions,faces);
    expect(send).not.toHaveBeenCalled();
    cases.forEach(([name,hasTarget])=>{
      const button=screen.getByRole('button',{name:new RegExp(hasTarget?name+'.*可见攻击':name)});
      expect(button).not.toHaveAttribute('data-table-submit-card');
      fireEvent.click(button);
    });
    expect(send.mock.calls.map(([action])=>action.backendCommand)).toEqual(actions.map(a=>a.backendCommand));
    expect(container.innerHTML).not.toMatch(/virtual-event-|event-ability-|暗置牌的可用行动/);
  });

  it('keeps a post-battle claim in the authorized selection window, not in the optional event list', () => {
    const action:ClientAvailableAction={...activate('physical-reward','reward'),label:'领取战后奖励',
      backendCommand:{type:'choose_target',decisionId:'settlement-1',selectedIds:[]}};
    const win={id:'settlement-1',kind:'target' as const,title:'战后奖励',controllerId:'p1',actions:[action]};
    const own=routeTableActions({...input,actions:[action],decisionId:win.id,windows:[win]});
    const other=routeTableActions({...input,viewer:'p2',actions:[action],decisionId:win.id,windows:[win]});
    for(const route of [own,other]) expect(buildTactics(route,cards,new Set(['seal']),new Set())).toEqual([]);
    expect(own.windows[0]?.actions).toEqual([action]);
    expect(other.windows).toEqual([]);
    const seal=activate('seal','令咒');
    const row=derive([seal])[0];
    expect(row).toMatchObject({group:'seal',action:seal});
    expect(row?.label).not.toContain('发动事件');
  });

  it('keeps the authorized remote clause separate, does not infer an activation price from the play price', () => {
    const action = { ...activate('skill', 'reward'), label: '发动「追踪」：获得 1 战果。', minTargets: 0, maxTargets: 2 };
    const faces = new Map(cards).set('skill', card('skill', {
      name: '追踪', cost: 13, currentManaCost: 9, rulesSummaryZh: '本卡的另一条能力描述',
    }));
    const { container, send, locate, tactics } = panel([action,{...action,actionId:'duplicate'}], faces);
    expect(tactics).toHaveLength(1);
    const button = screen.getByRole('button', { name: '前往技能区：追踪' });
    expect(button).toHaveAccessibleDescription('获得 1 战果。；目标 0～2');
    expect(button).toHaveTextContent('获得 1 战果。');
    expect(container.textContent).not.toMatch(/13|9|另一条|免费|支付/);
    fireEvent.click(button);
    expect(locate).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
  });

  it('preserves a zero selection, updates the variable preview and submits once through the original editor', () => {
    const action: ClientAvailableAction = {
      ...activate('seal','choose'), label:'发动「令咒」：提升战力。', abilityLabel:'行动阶段：提升战力。',
      backendCommand:{type:'activate_ability',cardInstanceId:'seal',abilityId:'choose',variableCosts:[{name:'X',min:0,max:3}]},
    };
    const {send} = panel([action], new Map(cards).set('seal',card('seal',{ name:'令咒', cardType:'令咒', currentManaCost:0 })));
    expect(screen.getByText('行动阶段：提升战力。')).toBeInTheDocument();
    expect(screen.getByText('本次选择 0')).toBeInTheDocument();
    const input = screen.getByRole('spinbutton');
    expect(input).toHaveAttribute('min','0');
    expect(input).toHaveAttribute('max','3');
    fireEvent.change(input,{ target:{value:'2'} });
    expect(screen.getByText('本次选择 2')).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'令咒'}));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0].backendCommand.variables).toEqual({X:2});
  });

  it.each([{visibility:'背面暗置'},{visibility:'公开',definitionId:'hidden-event'},{visibility:'公开',name:'暗置卡'}])(
    'never exposes concealed labels, source ids, image URLs, effect text or descriptions (%o)', overrides => {
      const hidden = card('secret-card-id', {
        name:'保密源', imageUrl:'/secret-art.png', rulesSummaryZh:'保密效果', ...overrides,
      });
      const action = { ...activate('secret-card-id','secret-ability'), label:'发动「保密源」：保密效果',
        abilityLabel:'保密条款', sourceCardName:'保密源', minTargets:7, maxTargets:8 };
      const { container, send } = panel([action], new Map(cards).set('secret-card-id',hidden));
      expect(container.innerHTML).not.toMatch(/secret-|保密|目标 7|发动「/);
      const button = screen.getByRole('button',{name:'暗置牌的可用行动'});
      expect(button).not.toHaveAttribute('aria-description');
      fireEvent.click(button);
      expect(send).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledWith(action);
    });
});

it('uses authorized distinct effects instead of numbering the same visible card',()=>{
  const a={...activate('skill','hidden-key-a'),label:'发动「skill」：获得战果',abilityLabel:'获得战果'};
  const b={...activate('skill','hidden-key-b'),label:'发动「skill」：恢复魔力',abilityLabel:'恢复魔力'};
  expect(derive([b,a]).map(item=>item.label)).toEqual(['skill · 恢复魔力','skill · 获得战果']);
});
