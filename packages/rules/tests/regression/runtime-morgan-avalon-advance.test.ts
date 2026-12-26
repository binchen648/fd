import {describe,expect,it} from 'vitest';
import * as rules from '../../src/index';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {morganAvalonActive} from '../../src/ability/morgan-avalon-advance';
import candidate from '../../../../data/authoring/servants/servant.morgan.playtest.json';

const abilityId=candidate.cards[1]!.abilities[0]!.id;
const persistence={persistenceSecret:'morgan-avalon-grounded-authority-fixture',persistenceScope:'morgan-avalon-ordinary',restorePackKind:'trusted_authoring_fixture' as const};
function fixture(seals=2) {
  const room=rules.createMatchSession({...persistence,humanPlayerIds:['p1','p2']});
  const base=room.state.abilityRuntime!.pack;
  const s=rules.createSeededGameState({activeSeats:[1,2]});
  s.players[0]!.servantCardId=candidate.id;
  (s.players[0] as {commandSpells?:number}).commandSpells=seals;
  s.players.forEach(p=>{p.locationId='miyama_town';p.mana=20;});
  s.round={roundNumber:1,activePhase:'advance',prioritySeat:1};
  const pack=rules.loadAuthoringJson(candidate);
  expect(pack.report).toEqual([]);
  s.cards=[
    {instanceId:`p1-${candidate.cards[1]!.id}`,definitionId:candidate.cards[1]!.id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
    ...[['magic','card.carda1','p1'],['distant','basic.preparation','p1'],['strength','card.cardb1','p1'],['enemy-magic','card.carda1','p2']].map(([instanceId,definitionId,actor])=>({
      instanceId:instanceId!,definitionId:definitionId!,ownerPlayerId:actor!,controllerPlayerId:actor!,zone:'hand',visibility:{scope:'owner_only' as const,ownerPlayerId:actor!},
    })),
  ];
  rules.initializeAbilityRuntime(s,{...base,cards:{...base.cards,...pack.cards,[candidate.cards[1]!.id]:{...base.cards[candidate.cards[1]!.id],...pack.cards[candidate.cards[1]!.id],initialZone:'skill' as const,ownerId:'servant.morgan'}},characters:{...base.characters,
    'servant.morgan':{id:'servant.morgan',name:'Morgan',class:'Ruler',kind:'servant',cardIds:[candidate.cards[1]!.id],publicInformation:{}}}}, {seed:19});
  room.state=s;room.logs=[];room.replay=[];room.replaySnapshots=[];room.battleHistory=[];
  return room;
}
const activate={type:'activate_ability',cardInstanceId:`p1-${candidate.cards[1]!.id}`,abilityId} as const;
const mayActivate=(s:rules.MatchSession['state'],actor='p1')=>rules.getLegalActions(s,actor).some(a=>a.type==='activate_ability'&&a.abilityId===abilityId);
describe('Morgan ordinary-seal Advance transformation',()=>{
 it('authorizes only the correct phase/owner with one seal, shows only source and safely restores the changed class state',()=>{
   let room=fixture();
   expect(mayActivate(room.state)).toBe(true);
   expect(mayActivate(room.state,'p2')).toBe(false);
   expect(room.dispatchPlayerAction('p2',activate).ok).toBe(false);
   expect(room.dispatchPlayerAction('p1',activate).ok).toBe(true);
   expect(room.getPlayerView('p1').players[0]?.commandSpells).toBe(1);
   expect(mayActivate(room.state)).toBe(false);
   expect(room.dispatchPlayerAction('p1',activate).ok).toBe(false);
   expect(morganAvalonActive(room.state,'p1')).toBe(true);
   expect(room.state.abilityRuntime!.cardExposureLedger?.find(e=>e.instanceId===`p1-${candidate.cards[1]!.id}`)?.scope).toBe('public');
   expect(room.getPlayerView('p2').players[0]?.servantPackage).toBeUndefined();
   expect(room.state.abilityRuntime!.revealedServants).not.toContain('p1');
   room=rules.restoreMatchSession(room.serializeSession(),persistence);
   expect(morganAvalonActive(room.state,'p1')).toBe(true);
   room.state.abilityRuntime!.revealedServants.push('p1'); // Existing revealed projection boundary, not an effect of S2.
   expect(room.getPlayerView('p2').players[0]?.servantPackage?.class).toBe('Berserker');
   const receipt=room.state.abilityRuntime!.events.find(e=>e.type==='morgan_avalon_seal_paid')!;
   receipt.delta=-2;
   expect(()=>rules.restoreMatchSession(room.serializeSession(),persistence)).toThrow();
 });
 it.each([0,2])('rejects no seal or the wrong phase without changes (%s)',before=>{
   const room=fixture(before);
   if(before) room.state.round.activePhase='action';
   const r=room.dispatchPlayerAction('p1',activate);
   expect(r.ok).toBe(false);
   expect(room.getPlayerView('p1').players[0]?.commandSpells).toBe(before);
   expect(morganAvalonActive(room.state,'p1')).toBe(false);
 });
 it('applies effective NP and exactly +3 during real attacks; clearing the round expires both',()=>{
   const room=fixture();
   expect(room.dispatchPlayerAction('p1',activate).ok).toBe(true);
   const s=room.state;
   s.round.activePhase='action';
   rules.playAbilityCardBatch(s,'p1',[{cardInstanceId:'magic'},{cardInstanceId:'distant'}]);
   expect(getEffectiveCardAttributes(s,'magic')).toContain('宝具');
   expect(getEffectiveCardAttributes(s,'distant')).toContain('宝具');
   expect(rules.calculateCardPower(s,'magic').value).toBe(5);
   expect(rules.calculateCardPower(s,'distant').value).toBe(5);
   expect(s.abilityRuntime!.noblePhantasmCostsThisRound.p1?.map(e=>e.cardId)).toEqual(['magic','distant']);
   expect(getEffectiveCardAttributes(s,'strength')).not.toContain('宝具');
   s.round.prioritySeat=2;
   rules.playAbilityCardBatch(s,'p2',[{cardInstanceId:'enemy-magic'}]);
   expect(getEffectiveCardAttributes(s,'enemy-magic')).not.toContain('宝具');
   expect(rules.calculateCardPower(s,'enemy-magic').value).toBe(2);
   rules.advanceAbilityPhase(s,'round_start',2);
   expect(morganAvalonActive(s,'p1')).toBe(false);
   expect(getEffectiveCardAttributes(s,'magic')).not.toContain('宝具');
   expect(rules.calculateCardPower(s,'magic').value).toBe(2);
 });
});
