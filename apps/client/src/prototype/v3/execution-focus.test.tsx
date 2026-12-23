import { routeProjectedVisualEvents } from './vfx/authoritative-vfx-router';
import { TableAscensionSlot, TableAscensionVfx } from './TableAscension';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { ClientAvailableAction, ClientInteractionWindow, InspectableCard } from '../../state/playtest-fixture-loader';
import { V3PhaseAbilityPanel } from './V3PhaseAbilityPanel';
import { TableChain, TableOutcomes } from './TableChain';
import { exactEffectHits } from './TableEffectCues';
import { buildPendingDecisionModel } from './f06a/f06a-types';
import { V3PendingDecisionBar } from './f06a/V3PendingDecisionBar';
import { V3FlippableAttackCard } from './f06b/V3FlippableAttackCard';
import { decisionHistory, effectHistory } from './ActionGuide';

const hidden: InspectableCard = {
  instanceId: 'restricted-id', definitionId: 'restricted-definition', name: '隐私牌名',
  cardType: '技能', visibility: '背面暗置', imageUrl: '/restricted.png',
  ownerLabel: '玩家 2', rulesSummaryZh: '隐私条款',
};
const choose: ClientAvailableAction = {
  actionId: 'confirm', kind: 'respond', ownerPlayerId: 'p1', label: '确认选择',
  backendCommand: {type: 'choose_target', decisionId: 'd', selectedIds: []},
};
const target: ClientInteractionWindow = {
  id:'d', kind:'target', title:'隐私牌名 · 决定', controllerId:'p1',
  sourceCardInstanceId:hidden.instanceId, min:1, max:1, actions:[choose],
  candidates:[{id:hidden.instanceId, label:'隐私牌名', kind:'card'}],
};
const props = {
  phaseLabel:'行动阶段', availableActions:[], interactionWindows:[target],
  cardsById:new Map([[hidden.instanceId, hidden]]), cardZoneLabelById:new Map(),
  onDispatchAction:vi.fn(), onInspectCard:vi.fn(), viewerPlayerId:'p1', executionFocus:true,
};
const privateValues = /restricted|隐私牌名|隐私条款|hidden-event/;

it.each([
  hidden, {...hidden, visibility:'暗置'}, {...hidden, visibility:'公开', definitionId:'hidden-event'},
  {...hidden, visibility:'公开', name:'暗置卡'},
])('keeps a legal concealed target addressable without leaking its face ($visibility)', card => {
  const cardsById = new Map([[card.instanceId,card]]);
  const send = vi.fn();
  const model = buildPendingDecisionModel({...props, cardsById, playerLabelById:new Map(),
    isSpectator:false, selectedTargetsByWindow:{}});
  const { container } = render(<>
    <V3PendingDecisionBar model={model} onInspectCard={vi.fn()} onFocusPanel={vi.fn()} />
    <V3PhaseAbilityPanel {...props} cardsById={cardsById} onDispatchAction={send} />
    <TableChain cards={cardsById} source={card} response={false} speed={0} inspect={vi.fn()}
      viewerPlayerId="p1" windowInfo={target} selected={[card.instanceId]}/>
    <V3FlippableAttackCard cardId={card.instanceId} card={card} motion={false} isResponseSource/>
  </>);
  const button = screen.getByRole('button',{name:'确认选择'});
  expect(button).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'暗置牌 1'}));
  expect(screen.getByText('已选 1 / 1')).toBeInTheDocument();
  expect(send).not.toHaveBeenCalled();
  expect(container.querySelector('img, [data-card-id], [data-table-submit-card]')).toBeNull();
  expect(container.innerHTML).not.toMatch(privateValues);
  fireEvent.click(button);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]![0].backendCommand.selectedIds).toEqual([card.instanceId]);
});

it('does not expose response candidate identity or metadata and keeps the exact response command', () => {
  const reply: ClientAvailableAction = {...choose,label:'隐私牌名', backendCommand:{
    type:'resolve_response', windowId:'w', cardInstanceId:hidden.instanceId, abilityId:'restricted-reply',
  }};
  const win: ClientInteractionWindow = {...target,id:'w',kind:'response',actions:[reply],
    candidates:[{id:hidden.instanceId + ':restricted-reply',kind:'option',label:'隐私条款'}]};
  const send=vi.fn();
  const {container, rerender}=render(<V3PhaseAbilityPanel {...props} interactionWindows={[win]} onDispatchAction={send}/>);
  expect(container.innerHTML).not.toMatch(privateValues);
  fireEvent.click(screen.getByRole('button',{name:'响应 · 选项 1'}));
  expect(send).toHaveBeenCalledWith(reply);
  rerender(<V3PhaseAbilityPanel {...props} interactionWindows={[win]} isSubmitting onDispatchAction={send}/>);
  expect(screen.getByText('已提交，等待确认…')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'响应 · 选项 1'}));
  expect(send).toHaveBeenCalledTimes(1);
  rerender(<V3PhaseAbilityPanel {...props} interactionWindows={[win]} backendRejection="额度不足"/>);
  expect(screen.getByRole('alert')).toHaveTextContent('额度不足');
  expect(screen.getByRole('button',{name:'响应 · 选项 1'})).toBeEnabled();
});

it('preserves only the authorized owner source and never shows controls to a peer or spectator', () => {
  const card = {...hidden,visibility:'仅本人',ownerLabel:'你'};
  const cardsById = new Map([[card.instanceId,card]]);
  const {container,rerender} = render(<V3PhaseAbilityPanel {...props} cardsById={cardsById}/>);
  expect(screen.getByTitle('来源牌：隐私牌名')).toBeInTheDocument();
  expect(container.querySelector('img')).not.toBeNull();
  expect(container.innerHTML).not.toContain('restricted-id');
  for(const view of [{viewerPlayerId:'p2',isSpectator:false},{viewerPlayerId:'p1',isSpectator:true}]) {
    const model = buildPendingDecisionModel({...props,...view,cardsById,playerLabelById:new Map(),selectedTargetsByWindow:{}});
    rerender(<>
      <V3PhaseAbilityPanel {...props} {...view} cardsById={cardsById}/>
      <V3PendingDecisionBar model={model} onFocusPanel={vi.fn()} onInspectCard={vi.fn()}/>
    </>);
    expect(container.innerHTML).not.toMatch(privateValues);
    expect(container.querySelector('button, img, input')).toBeNull();
  }
});

it.each(['mode','payment','variable'] as const)('shows progress for %s without dropping alternate legal commands', kind => {
  const win:ClientInteractionWindow = {...target,kind,sourceCardInstanceId:undefined,title:'选择一项',min:0,max:1,
    candidates:[{id:'a',kind:'option',label:'选择一种'}]};
  const action:ClientAvailableAction = {...choose, label:'另一个选项',backendCommand:{
    type:'activate_ability',cardInstanceId:'extra',abilityId:'optional',variableCosts:[{name:'X',min:0,max:3}],
  }};
  const send=vi.fn();
  const {container}=render(<V3PhaseAbilityPanel {...props} interactionWindows={[win]}
    availableActions={[action]} onDispatchAction={send}/>);
  expect(screen.getByRole('button',{name:'确认空选'})).toBeEnabled();
  expect(container.querySelectorAll('[data-table-submit="choose_target"]')).toHaveLength(1);
  expect(container.querySelector('details')).not.toHaveAttribute('open');
  fireEvent.click(screen.getByText('其他可用操作'));
  fireEvent.change(screen.getByRole('spinbutton'),{target:{value:'2'}});
  fireEvent.click(screen.getByRole('button',{name:'发动'}));
  expect(send.mock.calls[0]![0].backendCommand.variables).toEqual({X:2});
});

it('history and resolved feedback never reintroduce hidden faces; players come from real effect targets', () => {
  const cards = props.cardsById;
  const players = new Map([['p1','甲'],['p2','乙']]);
  const event = {eventId:'e',seq:1,actorPlayerId:'p1',cardInstanceId:hidden.instanceId,
    targetPlayerIds:['p2','p2'],targetCardInstanceIds:[hidden.instanceId]};
  const terminal = {...event,kind:'chain_node_updated' as const,nodeId:'n',chainId:'c',
    effectOutcome:'applied' as const, resolutionStatus:'resolved' as const};
  expect(exactEffectHits([terminal], cards).map(hit=>[hit.kind,hit.id])).toEqual([['player','p2']]);
  const {container}=render(<TableOutcomes cards={cards} outcomes={[terminal]} players={players}/>);
  expect(container.innerHTML).not.toMatch(privateValues);
  expect(screen.getByText('落点：乙')).toBeInTheDocument();
  expect(effectHistory([{...event,kind:'skill_effect_feedback',cardName:hidden.name,summaryZh:hidden.rulesSummaryZh}],
    players,cards,'p1')).toEqual([]);
  expect(decisionHistory({round:2,logs:[{id:'d',round:2,type:'dispatch_ok',message:'p1:play_card',
    phase:'action',payload:{command:{type:'play_card',cardInstanceId:hidden.instanceId}}}]},
    'p1',players,cards)).toEqual(['你 · 提交出牌']);
});

it('drops a formerly visible ascension source immediately when its face is hidden', () => {
  const card: InspectableCard = {...hidden, visibility:'仅本人', ownerLabel:'你', masterSkillKind:'ascension'};
  const view = (source: InspectableCard, seq: number) => <>
    <TableAscensionSlot cards={[source]} actions={[]} inspect={vi.fn()}/>
    <TableAscensionVfx cardsById={new Map([[source.instanceId,source]])} speed={1}
      latest={seq} events={[{eventId:'a',seq:1,kind:'master_ascension_used',cardInstanceId:card.instanceId}]}/>
  </>;
  const {container,rerender}=render(view(card,0));
  rerender(view(card,1));
  expect(container.querySelector('[data-vfx="ascension"]')).toHaveTextContent('隐私牌名');
  rerender(view({...card,visibility:'背面暗置'},1));
  expect(container.innerHTML).not.toMatch(privateValues);
  expect(screen.queryByRole('button')).toBeNull();
});

it('ignores an unprojected physical target label but preserves its opaque command payload', () => {
  const send = vi.fn();
  const cards = new Map([['hidden-field-1', {...hidden,instanceId:'hidden-field-1'}]]);
  const {container}=render(<>
    <V3PhaseAbilityPanel {...props} cardsById={cards} onDispatchAction={send}/>
    <TableChain windowInfo={target} cards={cards} selected={[hidden.instanceId]}
      speed={0} response={false} inspect={vi.fn()} viewerPlayerId="p1"/>
  </>);
  fireEvent.click(screen.getByRole('button',{name:'暗置牌 1'}));
  expect(container.innerHTML).not.toMatch(privateValues);
  expect(container.innerHTML).not.toContain('hidden-field-1');
  fireEvent.click(screen.getByRole('button',{name:'确认选择'}));
  expect(send.mock.calls[0]![0].backendCommand.selectedIds).toEqual([hidden.instanceId]);
});

it.each([undefined, hidden.instanceId, 'absent'])('keeps numeric feedback but omits unverified VFX and history names (%s)', cardInstanceId => {
  const event = {eventId:'e',seq:1,kind:'skill_effect_feedback' as const,actorPlayerId:'p1',
    cardName:hidden.name, summaryZh:hidden.rulesSummaryZh,cardInstanceId,powerDelta:2};
  const anchors = {measureCard:()=>null,measurePlayer:()=>null,measureLocation:()=>null,measureCommandSeals:()=>null};
  const routed = routeProjectedVisualEvents({matchScope:'test',recentVisualEvents:[event],lastSeq:0,players:[],
    cardsById:props.cardsById,viewerPlayerId:'p1',anchors});
  expect(routed.events[0]).toMatchObject({kind:'skill_effect_feedback',powerDelta:2});
  expect(JSON.stringify(routed.events)).not.toMatch(privateValues);
  expect(effectHistory([event],new Map([['p1','甲']]),props.cardsById,'p1')).toEqual(['甲 · 威力 +2']);
});

it('shows the projected public event response and routes the exact seat command without a card face',()=>{
 const cmd={type:'resolve_response' as const,windowId:'ev',cardInstanceId:'p2',abilityId:'event.midsummer.angel_heart.bind_defeated_player'};
 const reply:ClientAvailableAction={...choose,actionId:'r',backendCommand:cmd};
 const candidate={id:cmd.cardInstanceId+':'+cmd.abilityId,kind:'option' as const,label:'向 2 号玩家发放裁决者令咒',publicEventResponse:true as const};
 const win:ClientInteractionWindow={id:'ev',kind:'response',controllerId:'p1',title:'《天使之心》：选择败者',actions:[reply],candidates:[candidate]};
 const send=vi.fn();
 const {container}=render(<V3PhaseAbilityPanel {...props} interactionWindows={[win]} responseSourceCardId="event-source" onDispatchAction={send}/>);
 expect(container).toHaveTextContent('《天使之心》：选择败者');
 fireEvent.click(screen.getByRole('button',{name:candidate.label}));
 expect(send).toHaveBeenCalledWith(reply);
});

it('shows the opening deck candidate label only to the authorized Goredolf chooser',()=>{
  const source:InspectableCard={...hidden,instanceId:'goredolf-source',definitionId:'master.goredolf.skill.s1',
    name:'铁腕绅士',visibility:'public'};
  const label='迅捷基础攻击 4';
  const candidate={...target.candidates![0]!,zone:'deck',label};
  const win:ClientInteractionWindow={...target,sourceCardInstanceId:source.instanceId,abilityId:'goredolf.opening',
    candidates:[candidate]};
  const cards=new Map([[hidden.instanceId,hidden],[source.instanceId,source]]);
  const {rerender}=render(<V3PhaseAbilityPanel {...props} cardsById={cards} interactionWindows={[win]}/>);
  expect(screen.getByRole('button',{name:label})).toBeInTheDocument();
  rerender(<V3PhaseAbilityPanel {...props} cardsById={cards} interactionWindows={[win]} viewerPlayerId="p2"/>);
  expect(screen.queryByRole('button',{name:label})).not.toBeInTheDocument();
  rerender(<V3PhaseAbilityPanel {...props} cardsById={cards} interactionWindows={[win]} viewerPlayerId="spectator"/>);
  expect(screen.queryByRole('button',{name:label})).not.toBeInTheDocument();
  for(const ordinary of [
    {...win,abilityId:'ordinary-deck-choice'},
    {...win,candidates:[{...candidate,zone:'hand'}]},
    {...win,candidates:[{...candidate,label:candidate.id}]},
  ]) {
    rerender(<V3PhaseAbilityPanel {...props} cardsById={cards} interactionWindows={[ordinary]}/>);
    expect(screen.getByRole('button',{name:'暗置牌 1'})).toBeInTheDocument();
    expect(screen.queryByRole('button',{name:label})).not.toBeInTheDocument();
  }
});
