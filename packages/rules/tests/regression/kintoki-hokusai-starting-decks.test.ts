import {expect,it} from 'vitest';
import {createPostOpeningSession,humans,referenceSevenServants} from '../acceptance/seven-roster-test-helpers';
import {restoreMatchSession} from '../../src/match-session';

const auth={persistenceSecret:'deck-owner-ruling-regression',persistenceScope:'deck-owner-ruling-regression'};
const roster=['servant.hokusai',...referenceSevenServants.slice(1)];
const create=(seed:number)=>createPostOpeningSession({...auth,seed,preserveRosterOrder:true,humanPlayerIds:humans,startingServantIds:roster});
type Room=ReturnType<typeof create>;
const deck=(m:Room,owner:string)=>m.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','hand','discard'].includes(c.zone));
const faces=(m:Room,owner:string)=>deck(m,owner).map(c=>{
  const face=m.state.abilityRuntime!.pack.cards[c.definitionId]!.cardFace;
  return [face.attributes[0],face.basePower,face.cost].join(':');
}).sort();

it('Kintoki actual opening physical deck uses the approved 2/3/5/5/7/7 and 2/2/4/5 powers and costs',()=>{
 const m=create(3),p=m.state.players[6]!;
 expect(p.servantCardId).toBe('servant.kintoki');
 const cards=deck(m,p.id);
 expect(cards).toHaveLength(12);
 expect(new Set(cards.map(c=>c.instanceId)).size).toBe(12);
 expect(faces(m,p.id)).toEqual(['力量:2:0','力量:3:0','力量:5:1','力量:5:1','力量:7:3','力量:7:3',
   '迅捷:2:0','迅捷:2:0','迅捷:4:0','迅捷:5:1','特殊:4:0','特殊:4:0'].sort());
 expect(cards.filter(c=>c.definitionId==='basic.luck')).toHaveLength(2);
});

it.each([3,31])('Hokusai actual opening deck preserves the other eleven and replaces only green 3 (seed %i)',seed=>{
 const m=create(seed),p=m.state.players[0]!;
 expect([p.masterCardId,p.servantCardId]).toEqual(['master.kayneth','servant.hokusai']);
 const cards=deck(m,p.id);
 const expected=['card.cardb1','card.cardb2','card.cardq3','card.cardq3','card.cardq4','card.carda2','card.carda3','card.carda3','card.carda4',
 'basic.preparation','servant.hokusai.skill.sc-hokusai-4','servant.hokusai.skill.sc-hokusai-4'];
 expect(cards.map(c=>c.definitionId).sort()).toEqual(expected.sort());
 expect(new Set(cards.map(c=>c.instanceId)).size).toBe(12);
 const remote=cards.find(c=>c.definitionId==='basic.preparation')!;
 expect(m.state.abilityRuntime!.pack.cards[remote.definitionId]).toMatchObject({name:'远隔操作',cardFace:{cost:1,basePower:2,attributes:['特殊']}});
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),auth);
 expect(deck(restored,p.id).map(c=>c.instanceId).sort()).toEqual(cards.map(c=>c.instanceId).sort());
});

it('a real deterministic opening draw makes the new Hokusai Remote Operation available in hand (seed 2)',()=>{
 const m=create(2);
 const remote=deck(m,'p1').find(c=>c.definitionId==='basic.preparation');
 expect(remote).toBeDefined();
 expect(remote!.zone).toBe('hand');
 expect(m.getPlayerView('p1').cards.some(c=>c.instanceId===remote!.instanceId&&c.definitionId==='basic.preparation')).toBe(true);
 for(const viewer of [...humans.slice(1),'spectator']) expect(m.getPlayerView(viewer).cards.some(c=>c.instanceId===remote!.instanceId&&c.definitionId==='basic.preparation')).toBe(false);
});
