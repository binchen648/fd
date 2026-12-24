import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import type { MatchSession } from '../../src/match-session';

const skill='servant.donquixote.skill.sc-donquixote-2';
const ability='sc-donquixote-2.adventure';
const auth={persistenceSecret:'p08-don-adventure',persistenceScope:'p08:don-adventure'};
const viewers=['p1','p2','spectator:p08'];
type Fact={source?:{id?:string;abilityId?:string};playerId?:string;audience?:string;change?:{kind?:string;resource?:string;delta?:number}};

it.each([['keian_ceremony',1,2],['resistance',4,-2],['banquet',3,0]] as const)(
  'P08 Don Quixote publishes the actual Adventure VP delta and only its legally exposed source (%s)',
  (eventId,printed,delta)=>{
    const m=createMatchSession({...auth,seed:20261206,preserveRosterOrder:true,
      startingServantIds:['servant.donquixote','servant.artoriac','servant.drake','servant.achilles','servant.ereshkigal','servant.tomoe','servant.kintoki'],
      humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
    for(let i=0;i<28;i++){
      const {pendingDecision:d,responseWindows:[w]}=m.state.abilityRuntime!;
      if(!d&&!w)break;
      const command=d?{type:'choose_target' as const,decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}:
        {type:'decline_this_window' as const,windowId:w!.id};
      const out=m.dispatchPlayerAction(d?.controllerId??w!.controllerId,command);
      expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
    }
    const s=m.state;
    const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===skill)!;
    expect(source.zone).toBe('skill');
    const hidden=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')!;
    const eventCardId='event.waxing_moon_ritual.'+eventId;
    expect(s.abilityRuntime!.pack.eventCatalog?.[eventCardId]?.printedReward).toBe(printed);
    expect(s.abilityRuntime!.cardExposureLedger?.some(e=>e.instanceId===source.instanceId&&e.scope==='public')).not.toBe(true);
    s.round={roundNumber:1,activePhase:'battle',prioritySeat:1,startingSeat:1};
    s.eventPlacements=[{eventCardId,locationId:'shinto',victoryPoints:printed,visibility:{scope:'public'}}];
    s.currentSituationModifiers=[];
    s.players.forEach((p,i)=>{p.vp=10;p.locationId=i<2?'shinto':'magic_workshop';});
    for(const [pid,power] of [['p1',30],['p2',0]] as const){
      const attack=s.cards.find(c=>c.ownerPlayerId===pid&&c.zone==='deck'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
      attack.zone='attack_area';attack.visibility={scope:'public'};
      s.abilityRuntime!.cardState[attack.instanceId]={active:true,faceDown:false,playedRound:1,permanentPowerBonus:power};
    }
    for(let steps=0;steps<19&&m.state.round.activePhase==='battle';steps++){
      const pass=m.passPriority(m.projectToClientState().priorityPlayerId!);
      expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);
    }
    expect(m.state.round.activePhase).toBe('round_end');
    expect(m.state.abilityRuntime!.cardExposureLedger?.some(e=>e.instanceId===source.instanceId&&e.scope==='public')??false).toBe(delta!==0);
    const ownFacts=m.state.abilityRuntime!.events.filter(e=>e.abilityId===ability&&e.sourceCardId===source.instanceId&&e.resource==='victory_points');
    expect(ownFacts.map(e=>e.delta)).toEqual(delta?[delta]:[]);
    const check=(room:MatchSession,viewer:string)=>{
      const projection=room.projectToClientState(viewer);
      const facts=projection.logs.flatMap(log=>(log.payload?.automaticFacts??[]) as Fact[])
        .filter(f=>f.source?.id===source.instanceId&&f.source.abilityId===ability);
      expect(facts.map(f=>({player:f.playerId,audience:f.audience,change:f.change}))).toMatchObject(delta?
        [{player:'p1',audience:'public',change:{kind:'resource',resource:'vp',delta}}]:[]);
      if(viewer!=='p1'){
        const raw=JSON.stringify(projection);
        expect(raw).not.toContain(hidden.instanceId);
        expect(raw).not.toContain('battleEventPrintedVp');
        if(!delta)expect(raw).not.toContain(source.instanceId);
      }
    };
    const restored=restoreMatchSession(m.serializeSession(),auth);
    for(const viewer of viewers){check(m,viewer);check(restored,viewer);}
  });

it('does not expose Don Quixote when a formal Caren converts the entire Adventure reward',()=>{
 const m=createMatchSession({...auth,seed:20261206,preserveRosterOrder:true,
   startingMasterIds:['master.akiha','master.caren','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],
   startingServantIds:['servant.donquixote','servant.artoriac','servant.drake','servant.achilles','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 for(let step=0;step<28;step++){
   const {pendingDecision:d,responseWindows:[w]}=m.state.abilityRuntime!;
   if(!d&&!w)break;
   const result=d?m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):m.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
   expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
 const s=m.state,source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===skill)!;
 expect(s.players[1]!.masterCardId).toBe('master.caren');
 const flags=s.abilityRuntime!.structuredPlayerFlagsByPlayer??={};
 Object.assign(flags.p1??={}, {'akiha.bloodlust:transformed-at':1,'akiha.bloodlust':15});
 const eventCardId='event.waxing_moon_ritual.akasaka';
 expect(s.abilityRuntime!.pack.eventCatalog?.[eventCardId]?.printedReward).toBe(2);
 s.round={roundNumber:1,activePhase:'battle',prioritySeat:1,startingSeat:1};
 s.eventPlacements=[{eventCardId,locationId:'shinto',victoryPoints:2,visibility:{scope:'public'}}];s.currentSituationModifiers=[];
 s.players.forEach((p,i)=>{p.vp=10;p.mana=12;p.locationId=i<2?'shinto':'magic_workshop';});
 for(const [pid,power] of [['p1',30],['p2',0]] as const){
   const attack=s.cards.find(c=>c.ownerPlayerId===pid&&c.zone==='deck'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
   attack.zone='attack_area';attack.visibility={scope:'public'};
   s.abilityRuntime!.cardState[attack.instanceId]={active:true,faceDown:false,playedRound:1,permanentPowerBonus:power};
 }
 for(let steps=0;steps<19&&s.round.activePhase==='battle';steps++){
   const pass=m.passPriority(m.projectToClientState().priorityPlayerId!);expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);
 }
 const receipt=s.abilityRuntime!.events.find(e=>e.abilityId===ability&&e.sourceCardId===source.instanceId&&e.resource==='victory_points');
 expect(receipt).toMatchObject({delta:1,details:{vpVisibleDelta:'0'}});
 expect(s.abilityRuntime!.cardExposureLedger?.some(e=>e.instanceId===source.instanceId&&e.scope==='public')??false).toBe(false);
 for(const viewer of ['p2','spectator:p08'])expect(JSON.stringify(m.projectToClientState(viewer))).not.toContain(source.instanceId);
});
