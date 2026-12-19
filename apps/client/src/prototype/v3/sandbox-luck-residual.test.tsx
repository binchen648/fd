import {describe,expect,it,vi} from 'vitest';
import {render,screen} from '@testing-library/react';
import {calculateCardPower,processAbilityEvent} from '@fd/rules/ability-interpreter';
import {restoreMatchSession} from '@fd/rules/match-session';
import type {InspectableCard} from '../../state/playtest-fixture-loader';
import {V3InlineBattlefieldDetail} from './f06a/V3InlineBattlefieldDetail';
import {projectSevenAuthoringSessionFixture,deckEntryLabel} from '../../state/seven-authoring-smoke-fixture';
import {V3CardPower,V3CardInspector} from './V3LiveRuntimeTable';
import {createPostOpeningSession,fixture,dispatch,humans} from '../../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';

it('shows Runtime Chinese power rows from live and restored projections without regaining a hidden face', () => {
 const auth={persistenceSecret:'v3-power-inspector',persistenceScope:'v3-power-inspector'};
 const session=createPostOpeningSession({...auth,seed:20260907,humanPlayerIds:humans});
 const s=session.state,rt=s.abilityRuntime!;
 const attack=s.cards.find(c=>{
  const attributes=rt.pack.cards[c.definitionId]?.cardFace.attributes;
  return c.ownerPlayerId==='p1' && c.zone==='hand' && Array.isArray(attributes) && attributes.includes('魔术');
 })!;
 attack.zone='attack_area';attack.visibility={scope:'public'};
 rt.cardState[attack.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 s.players[0]!.locationId='miyama_town';s.currentSituationCardId='situation.perfect_flow';
 s.currentSituationModifiers=[{sourceId:'situation.perfect_flow',targetTag:'魔术',condition:'has_attribute',value:2}];
 s.eventPlacements=[];
 const authority=session.getPlayerView('p2').cards.find(c=>c.instanceId===attack.instanceId)!;
 expect(authority.powerBreakdown?.some(step=>step.labelZh.includes('完美的流动'))).toBe(true);
 const recovered=restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),auth);
 const cards=(current:typeof session,id:string)=>
  new Map(projectSevenAuthoringSessionFixture(current,id).cards.map(c=>[c.instanceId,c]));
 const renderCard=(current:typeof session,id:string)=>
  <V3CardInspector cardId={attack.instanceId} cardsById={cards(current,id)} onClose={vi.fn()} />;
 const ui=render(renderCard(session,'p2'));
 expect(screen.getByLabelText('当前威力 '+authority.currentPower)).toBeInTheDocument();
 expect(screen.getByRole('list',{name:'威力拆解'})).toHaveTextContent('完美的流动');
 ui.rerender(renderCard(recovered,'p2'));
 expect(screen.getByLabelText('当前威力 '+authority.currentPower)).toBeInTheDocument();
 expect(screen.getByRole('list',{name:'威力拆解'})).toHaveTextContent('完美的流动');
 const restored=recovered.state;
 restored.cards.find(c=>c.instanceId===attack.instanceId)!.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 restored.abilityRuntime!.cardState[attack.instanceId]!.faceDown=true;
 for (const viewer of ['p2','spectator:power-inspector']) {
  ui.rerender(renderCard(recovered,viewer));
  expect(screen.queryByRole('list',{name:'威力拆解'})).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/当前威力/)).not.toBeInTheDocument();
 }
});

it('shows authoritative zero on the battlefield card even with no printed stat', () => {
 const card:InspectableCard={instanceId:'current-attack',definitionId:'current-attack',name:'临时攻击',
  cardType:'攻击区',cardRole:'combat_card',ownerLabel:'你',visibility:'公开',rulesSummaryZh:'',currentPower:0};
 render(<V3InlineBattlefieldDetail spotlight={{locationId:'miyama_town',locationName:'深山町',round:1,phaseLabel:'战斗',
  events:[],participants:[{playerId:'p1',displayName:'我方',publicAttackCards:[card],hiddenCardCount:0,effectDefeated:false,residualCards:[]}]}}
  onClearSelection={vi.fn()} onInspectCard={vi.fn()}/>);
 expect(screen.getByRole('button',{name:'临时攻击 威 0'})).toBeInTheDocument();
});

function exchanged(){
 const f=fixture('servant.artoriac.skill.sc-artoriac-4'),s=f.session.state;
 s.cards.find(c=>c.instanceId===f.sourceId)!.zone='hand';s.round.activePhase='battle';
 processAbilityEvent(s,{id:'client-luck-win',type:'after_controller_wins_battle',playerId:f.playerId,battlePhaseResolutionId:'battle-phase:1',battleId:'battle:client',resultId:'client-result',battleParticipantIds:s.players.slice(0,2).map(p=>p.id),battlefieldId:'miyama_town',battleResult:{winners:[f.playerId],loserIds:[]}});
 const action=f.session.getPlayerView(f.playerId).legalActions.find(a=>a.type==='resolve_response'&&a.cardInstanceId===f.sourceId)!;
 expect(action).toBeDefined();if(action?.type!=='resolve_response')throw new Error('Missing real unique-win response');dispatch(f.session,f.playerId,action);
 return {...f,luck:s.cards.find(c=>c.ownerPlayerId===f.playerId&&c.definitionId==='card.luck')!};
}
describe('lucky deck identity and real residual projection',()=>{
 it('shows the actual replacement as Lucky and keeps total composition at twelve across card zones',()=>{
  const f=exchanged(),s=f.session.state;
  for(const zone of ['deck','hand','discard','looked_cards','attack_area']){
   s.cards.find(c=>c.instanceId===f.luck.instanceId)!.zone=zone;
   const projected=projectSevenAuthoringSessionFixture(f.session,f.playerId),deck=projected.self.deck!;
   expect(deck.size).toBe(12);expect(deck.currentEntries!.reduce((n,e)=>n+e.copies,0)).toBe(12);
   const entry=deck.currentEntries!.find(e=>e.cardId==='card.luck');expect(entry).toBeDefined();expect(deckEntryLabel(entry!)).toBe('幸运');
   expect(deck.currentEntries!.some(e=>e.cardId==='servant.artoriac.skill.sc-artoriac-4')).toBe(false);
   expect(deck.remaining).toBe(s.cards.filter(c=>c.ownerPlayerId===f.playerId&&c.zone==='deck').length);
  }
 });
 it('updates displayed residual power from Runtime when Luck is discarded and after victory shuffles it away',()=>{
  const f=exchanged(),s=f.session.state,np=s.cards.find(c=>c.definitionId==='servant.artoriac.skill.sc-artoriac-3')!;
  np.zone='attack_area';np.visibility={scope:'public'};s.abilityRuntime!.cardState[np.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  const view=()=>projectSevenAuthoringSessionFixture(f.session,f.playerId).cards.find(c=>c.instanceId===np.instanceId)!;
  const {rerender}=render(<V3CardPower card={view()} />);expect(screen.getByLabelText('当前威力 0')).toBeInTheDocument();
  for(const count of [1,2,3,4]){
   if(count===1)s.cards.find(c=>c.instanceId===f.luck.instanceId)!.zone='discard';
   else s.cards.push({instanceId:'client-extra-luck-'+count,definitionId:'card.luck',ownerPlayerId:f.playerId,controllerPlayerId:f.playerId,zone:'discard',visibility:{scope:'owner_only',ownerPlayerId:f.playerId}});
   const before=JSON.stringify(s),card=view();expect(JSON.stringify(s)).toBe(before);
   expect(card.currentPower).toBe(calculateCardPower(s,np.instanceId).value);
   rerender(<V3CardPower card={card} />);expect(screen.getByLabelText(`当前威力 ${Math.min(count*5,15)}`)).toBeInTheDocument();
  }
  // Active source is a bounded fixture here; the rules combination test performs real residual activation and shuffle.
  for(const c of s.cards)if(c.ownerPlayerId===f.playerId&&c.zone==='discard')c.zone='deck';
  rerender(<V3CardPower card={view()} />);expect(screen.getByLabelText('当前威力 0')).toBeInTheDocument();
 });
 it('refreshes an already-open inspector from the current projection and closes when visibility is lost',()=>{
  const f=exchanged(),s=f.session.state,np=s.cards.find(c=>c.definitionId==='servant.artoriac.skill.sc-artoriac-3')!;
  np.zone='attack_area';np.visibility={scope:'public'};s.abilityRuntime!.cardState[np.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  const cards=()=>new Map(projectSevenAuthoringSessionFixture(f.session,f.playerId).cards.map(c=>[c.instanceId,c]));
  const close=vi.fn();const {rerender}=render(<V3CardInspector cardId={np.instanceId} cardsById={cards()} onClose={close} />);
  expect(screen.getByLabelText('当前威力 0')).toBeInTheDocument();
  s.cards.find(c=>c.instanceId===f.luck.instanceId)!.zone='discard';
  rerender(<V3CardInspector cardId={np.instanceId} cardsById={cards()} onClose={close} />);
  expect(screen.getByLabelText('当前威力 5')).toBeInTheDocument();
  rerender(<V3CardInspector cardId={np.instanceId} cardsById={new Map()} onClose={close} />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();expect(close).toHaveBeenCalledTimes(1);
 });
});
