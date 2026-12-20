import {fireEvent,render,screen} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import {confirmedEffect,exactEffectHits,TableEffectCues} from './TableEffectCues';
import {TableOutcomes} from './TableChain';
import type {InspectableCard} from '../../state/playtest-fixture-loader';
import {visibleTerminals, type Terminal} from './table-visual-stream';

const card=(id:string,name:string,visibility:InspectableCard['visibility']='公开'):InspectableCard=>({
  instanceId:id, name, definitionId:id+'.printed', visibility, ownerLabel:'牌手', cardType:'技能', rulesSummaryZh:'',
});
const cards=new Map([['public',card('public','落点')],['private',card('private','暗置卡','暗置')],
  ['trigger',card('trigger','起手')],['reply',card('reply','应对')]]);
const term=(overrides:Partial<Terminal>={}):Terminal=>({eventId:'evt1',seq:1,chainId:'chain',nodeId:'node',
  kind:'chain_node_updated',resolutionStatus:'resolved', ...overrides});
it('does not reinterpret cancelled, declined or legacy negated as a full block',()=>{
  expect(confirmedEffect(term({resolutionStatus:'negated'}))).toBeUndefined();
  expect(confirmedEffect(term({effectOutcome:'blocked'}))).toBeUndefined();
  expect(confirmedEffect(term({effectOutcome:'blocked',resolutionStatus:'negated'}))).toBe('blocked');
  expect(confirmedEffect(term({effectOutcome:'applied',resolutionStatus:'declined'}))).toBeUndefined();
  expect(confirmedEffect(term({effectOutcome:'partial'}))).toBe('partial');
});
it('uses only named projected targets and locations, dedups, and skips missing or hidden faces',()=>{
  const exact=term({effectOutcome:'applied',abilityCategory:'command_spell'});
  const input={...exact,cardInstanceId:'trigger',targetCardInstanceIds:['public','private','unseen','public'],
    affectedLocationIds:['miyama_town','miyama_town'] as const};
  const hit=exactEffectHits([{...input,affectedLocationIds:[...input.affectedLocationIds]},term({effectOutcome:'no_change',targetCardInstanceIds:['trigger']})],cards);
  expect(hit.map(row=>[row.kind,row.id,row.tone])).toEqual([
    ['card','public','command_spell'],['location','miyama_town','command_spell'],
  ]);
  expect(exactEffectHits([term({effectOutcome:'partial',abilityCategory:'noble_phantasm',cardInstanceId:'private',targetCardInstanceIds:['public']})],cards)[0]?.tone).toBe('skill');
});
it('keeps partial feedback distinct from full block when sibling declines',()=>{
  const partial=term({effectOutcome:'partial',cardInstanceId:'trigger'});
  const declined=term({eventId:'evt2',seq:2,nodeId:'sibling',parentNodeId:'node',resolutionStatus:'declined'});
  const {rerender}=render(<TableOutcomes outcomes={[partial,declined]} cards={cards}/>);
  expect(screen.getByText('部分抵抗')).toBeTruthy();
  expect(screen.queryByText('抵抗',{exact:true})).toBeNull();
  rerender(<TableOutcomes outcomes={[term({resolutionStatus:'negated',effectOutcome:'blocked'})]} cards={cards}/>);
  expect(screen.getByText('抵抗',{exact:true})).toBeTruthy();
});

it('labels only projected sources and exact visible targets, with a static neutral fallback', () => {
  const applied=term({ effectOutcome:'applied', actorPlayerId:'actor', cardInstanceId:'trigger',
    targetCardInstanceIds:['private','public','unseen'], affectedLocationIds:['miyama_town'] });
  const players=new Map([['actor','御主甲']]);
  const locations=new Map([['miyama_town','深山町']]);
  const {container,rerender}=render(<TableOutcomes outcomes={[applied]} cards={cards} players={players} locations={locations}/>);
  const readout=screen.getByRole('status',{name:'行动结果'});
  expect(readout).toHaveTextContent('效果生效');
  expect(readout).toHaveTextContent('御主甲 · 起手');
  expect(readout).toHaveTextContent('落点：落点、深山町');
  expect(container.innerHTML).not.toMatch(/private|unseen|暗置卡/);
  rerender(<TableOutcomes outcomes={[term({resolutionStatus:'negated',effectOutcome:'applied'})]} cards={cards}/>);
  expect(screen.getByText('本次处理完毕')).toBeTruthy();
  expect(screen.queryByText('效果生效')).toBeNull();
  expect(screen.queryByText(/落点：/)).toBeNull();
});

it('does not let an applied response overrule an authoritative partial root receipt', () => {
  const partial=term({effectOutcome:'partial',cardInstanceId:'trigger'});
  const child=term({eventId:'other',nodeId:'response',parentNodeId:'node',effectOutcome:'applied',
    responseCardInstanceId:'reply',targetCardInstanceIds:['public']});
  render(<TableOutcomes outcomes={[child,partial]} cards={cards}/>);
  expect(screen.getByText('部分抵抗')).toBeTruthy();
  expect(screen.queryByText('效果生效')).toBeNull();
  expect(screen.queryByText(/落点：/)).toBeNull();
});

it('never paints a previous viewer receipt or a rolled-back receipt', () => {
  const owner = {scope:'match-1:viewer-p1', events:[term({seq:7, effectOutcome:'applied', cardInstanceId:'trigger'})]};
  const {rerender}=render(<TableOutcomes outcomes={visibleTerminals(owner,owner.scope,7)} cards={cards}/>);
  expect(screen.getByText('起手')).toBeTruthy();
  rerender(<TableOutcomes outcomes={visibleTerminals(owner,'match-1:viewer-p2',7)} cards={cards}/>);
  expect(screen.queryByRole('status',{name:'行动结果'})).toBeNull();
  rerender(<TableOutcomes outcomes={visibleTerminals(owner,owner.scope,6)} cards={cards}/>);
  expect(screen.queryByRole('status',{name:'行动结果'})).toBeNull();
});


it('keeps authorized location feedback anchored when the stage scrolls', () => {
  const receipt = term({effectOutcome:'applied', affectedLocationIds:['shinto']});
  const {container, rerender} = render(
    <div className="v3-table-root">
      <div className="v3-stage-messages" />
      <div data-location-id="shinto" />
      <TableEffectCues outcomes={[]} cards={cards} speed={1} />
    </div>,
  );
  const messages = container.querySelector('.v3-stage-messages')!;
  const location = container.querySelector('[data-location-id="shinto"]')!;
  const cue = () => container.querySelector<HTMLElement>('.chain-exact-hit[data-hit-kind="location"]');
  let top = 100;
  vi.spyOn(location, 'getBoundingClientRect').mockImplementation(() => new DOMRect(90,top,200,100));
  const view = (outcomes: Terminal[]) => (
    <div className="v3-table-root">
      <div className="v3-stage-messages" />
      <div data-location-id="shinto" />
      <TableEffectCues outcomes={outcomes} cards={cards} speed={1} />
    </div>
  );
  rerender(view([receipt]));
  const first = cue();
  expect(first?.style.top).toBe('100px');
  fireEvent.scroll(messages);
  expect(cue()).toBe(first);
  top = 140;
  fireEvent.resize(window);
  expect(cue()).toBe(first);
  expect(cue()?.style.top).toBe('140px');
  top = -200;
  fireEvent.scroll(messages);
  expect(cue()).toBeNull();
  rerender(view([]));
  top = 100;
  fireEvent.scroll(messages);
  expect(cue()).toBeNull();
});
