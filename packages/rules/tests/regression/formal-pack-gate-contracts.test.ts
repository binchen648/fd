import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { classifyCardPlay, initializeAbilityRuntime, skillCurrentlyFaceUp } from '../../src/ability/interpreter';
import { assertExecutableCardPack } from '../../src/ability/executable-card-pack';
import { hasRequiredAdditionalPlayMarker } from '../../src/ability/required-additional-play';
import { isRedSkillCard } from '../../src/ability/skill-copy-stance';
import { isOwnedNativeSkillSlot, publishTrueNameSkillSlots } from '../../src/ability/owner-self-mechanics';
import { isActiveAbilitySource, isActiveCardSource } from '../../src/core/card-source-state';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { ExecutableCardDefinition } from '../../src/ability/types';
import type { CardInstance } from '../../src/schema/card';

const library = JSON.parse(readFileSync(new URL('../../../../data/generated/fd-playtest-v1.content-library.json', import.meta.url), 'utf8'));
const pack: unknown = library.rules;
assertExecutableCardPack(pack, library);
const owners = new Set<string>([...library.masters, ...library.servants].map((role: {id:string}) => role.id));
const definitions = Object.values(pack.cards).filter((def): def is ExecutableCardDefinition => owners.has(def.ownerId ?? ''));
const masterSkills = definitions.filter(def => def.cardType === 'master_skill');
const servantSkills = definitions.filter(def => def.cardType === 'servant_skill');

// This is a ceiling on known broad skill-zone eligibility, not an assertion
// that these attacks ought to be usable in that zone, nor a list of proven bugs.
// Ability-specific submission/effect gates (e.g. Life Grant) remain distinct.
// A narrower predicate is allowed immediately; stale ceiling entries should be
// removed in the reviewed change that retires them, rather than re-enabled.
const knownOrdinaryAttackDebt = new Set([
  'master.akiha.skill.ascension','master.alice.skill.ascension','master.bazett.skill.s2',
  'master.caren.skill.ascension','master.caules.skill.s3','master.celenike.skill.ascension',
  ...Array.from({length:15},(_,i)=>'master.chaos.skill.s'+(i+2)),
  'master.darnic.skill.ascension','master.gatou.skill.ascension',
  'master.irisviel.skill.ascension','master.rin.skill.ascension','master.rin.skill.gandr',
  'master.ryuunosuke.skill.ascension','master.shirou-emiya.skill.ascension','master.sieg.skill.s2',
  ...['battle-continuation','berserker','concealment','independent-action','magic-resistance-saber','riding'].map(k=>'master.sion.skill.new-chaldea.'+k),
  ...[5,6,7,8,9,10,11,12,16,17].map(i=>'master.sion.skill.s'+i),
  'master.taiga.skill.ascension','master.u-olga-marie.skill.apostle-douman',
  'master.u-olga-marie.skill.apostle-rasputin','master.u-olga-marie.skill.np-douman','master.u-olga-marie.skill.np-rasputin',
]);

function matrixState(){
  const s=createSeededGameState({activeSeats:[1,2]});
  initializeAbilityRuntime(s,pack,{seed:73});
  const p=s.players[0]!, r=s.abilityRuntime!;
  const setup=(def:ExecutableCardDefinition)=>{
    if(def.cardType==='master_skill')p.masterCardId=def.ownerId!;
    if(def.cardType==='servant_skill')p.servantCardId=def.ownerId!;
    const c:CardInstance={instanceId:p.id+'-'+def.id,definitionId:def.id,ownerPlayerId:p.id,controllerPlayerId:p.id,
      zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:p.id}};
    s.cards=[c];
    r.cardState={[c.instanceId]:{active:false,faceDown:false,playedRound:1}};
    r.revealedServants=[];
    r.structuredPlayerFlagsByPlayer={};
    r.cardExposureLedger=[];
    return {c, face:r.cardState[c.instanceId]!};
  };
  return {s,p,r,setup};
}

describe('Formal pack shared gate contracts (static definition/state matrix, not full playthroughs)',()=>{
  it('#857 classifies all compiled definitions against their public mode and physical destination contract',()=>{
    expect(new Set(definitions.map(c=>c.ownerId))).toEqual(owners);
    for(const def of Object.values(pack.cards)){
      // The generated artifact is an independently produced contract, not an arbitrary fixture.
      expect(classifyCardPlay(def),def.id).toEqual({playKind:def.playKind,destinationZone:def.destinationZone});
      if(def.playTiming.mode==='ability_only')expect(def.playKind,def.id).toBe('ability_only');
      if(def.playTiming.mode==='attack'||hasRequiredAdditionalPlayMarker(def))expect(def.playKind,def.id).toBe('attack');
      if(def.cardType==='command_spell')expect(def.playKind,def.id).toBe('support');
      if(def.cardType==='master_skill'&&def.playTiming.role==='regular_attack')expect(def.playKind,def.id).toBe('attack');
      expect(def.destinationZone,def.id).toBe(def.playKind==='attack'?'attack_area':'field');
      // Red skill identity is independent of attack power and the runtime destination.
      // Native servant skills remain red even if ability-only; innate master abilities do not.
      const expectedRed = def.cardType==='servant_skill' ||
        (def.cardType==='master_skill' && def.playTiming.mode!=='ability_only');
      expect(isRedSkillCard(def),def.id+' physical red skill').toBe(expectedRed);
    }
    expect(isRedSkillCard(undefined)).toBe(false);
    // Independent family contract (also includes unowned formal basic attacks).
    const attackFamilies=new Set(['servant_skill','servant_deck_card','servant_attack','master_deck_card','basic_attack']);
    for(const def of Object.values(pack.cards)){
      if(attackFamilies.has(def.cardType)&&def.playTiming.mode!=='ability_only'){
        expect(classifyCardPlay(def),def.id+' ordinary attack family').toEqual({playKind:'attack',destinationZone:'attack_area'});
      }
    }
  });

  it('#860 distinguishes physical activity, lawful innate master ability, and mandatory additional attacks across the pack',()=>{
    const {s,p,setup}=matrixState();
    const eligibleOrdinaryAttacks:string[]=[];
    for(const def of [...masterSkills,...servantSkills]){
      const {c,face}=setup(def);
      const id=c.instanceId;
      expect(isActiveCardSource(s,id),def.id).toBe(false);
      if(def.cardType==='master_skill'&&def.playKind==='ability_only'){
        expect(isActiveAbilitySource(s,id),def.id).toBe(true);
      }else if(def.cardType==='master_skill'&&hasRequiredAdditionalPlayMarker(def)){
        expect(isActiveAbilitySource(s,id),def.id).toBe(false);
        face.active=true;
        expect(isActiveAbilitySource(s,id),def.id+' active flag in skill').toBe(false);
        face.active=false;
      }else if(def.cardType==='master_skill'&&def.playKind==='attack'){
        if(isActiveAbilitySource(s,id))eligibleOrdinaryAttacks.push(def.id);
      }else if(def.cardType==='servant_skill'){
        expect(isActiveAbilitySource(s,id),def.id).toBe(false);
      }
      // For source identity, use an actual owning seat and also the foreign-controller state.
      c.controllerPlayerId='p2';expect(isActiveAbilitySource(s,id),def.id+' borrowed skill').toBe(false);
      c.controllerPlayerId=p.id;
      if(def.cardType==='master_skill'){
        const actualMaster=p.masterCardId;
        p.masterCardId=masterSkills.find(other=>other.ownerId!==def.ownerId)!.ownerId!;
        expect(isActiveAbilitySource(s,id),def.id+' mismatched master identity').toBe(false);
        p.masterCardId=actualMaster;
      }
      const oldStatus=p.status;p.status='eliminated';
      expect(isActiveAbilitySource(s,id),def.id+' eliminated owner').toBe(false);p.status=oldStatus;
      face.faceDown=true;expect(isActiveAbilitySource(s,id),def.id+' physical dark skill').toBe(false);
      face.faceDown=false;
      for(const zone of ['field','attack_area'] as const){
        c.zone=zone;face.active=true;
        expect(isActiveCardSource(s,id),def.id+' active '+zone).toBe(true);
        expect(isActiveAbilitySource(s,id),def.id+' active '+zone).toBe(true);
        face.faceDown=true;
        expect(isActiveCardSource(s,id),def.id+' dark '+zone).toBe(false);
        expect(isActiveAbilitySource(s,id),def.id+' dark '+zone).toBe(false);
        face.faceDown=false;face.active=false;
        expect(isActiveCardSource(s,id),def.id+' inactive '+zone).toBe(false);
        expect(isActiveAbilitySource(s,id),def.id+' inactive '+zone).toBe(false);
      }
      for(const zone of ['hand','deck','discard','removed_from_game'] as const){
        c.zone=zone;face.active=true;
        expect(isActiveCardSource(s,id),def.id+' off-zone '+zone).toBe(false);
        expect(isActiveAbilitySource(s,id),def.id+' off-zone '+zone).toBe(false);
      }
    }
    expect(eligibleOrdinaryAttacks.filter(id=>!knownOrdinaryAttackDebt.has(id))).toEqual([]);
    expect([...knownOrdinaryAttackDebt].filter(id=>!eligibleOrdinaryAttacks.includes(id))).toEqual([]);
  });

  it('#856 distinguishes native skill face-up knowledge from physical dark state and public visibility',()=>{
    const {s,p,r,setup}=matrixState();
    for(const def of [...masterSkills,...servantSkills]){
      const {c,face}=setup(def);
      const originalVisibility={scope:'owner_only',ownerPlayerId:p.id};
      if(def.cardType==='master_skill'){
        expect(skillCurrentlyFaceUp(s,c),def.id).toBe(def.initialPlacement!=='outside_game');
      } else if(def.initialZone==='skill' && pack.characters?.[def.ownerId!]?.cardIds.includes(def.id)){
        expect(isOwnedNativeSkillSlot(s,c),def.id).toBe(true);
        expect(skillCurrentlyFaceUp(s,c),def.id+' unpublished').toBe(false);
        publishTrueNameSkillSlots(s,p.id);
        expect(Object.keys(r.structuredPlayerFlagsByPlayer ?? {}),def.id+' no witness before true-name').toEqual([]);
        expect(skillCurrentlyFaceUp(s,c),def.id+' still unpublished').toBe(false);
        // A state-level matrix of the true-name fact, not a simulated player command.
        r.revealedServants.push(p.id);
        expect(skillCurrentlyFaceUp(s,c),def.id+' revealed servant').toBe(true);
        publishTrueNameSkillSlots(s,p.id);
        r.revealedServants=[];
        expect(skillCurrentlyFaceUp(s,c),def.id+' recorded publication').toBe(true);
        // Even a recorded witness must not authorize a borrowed/mismatched slot.
        c.controllerPlayerId='p2';
        expect(isOwnedNativeSkillSlot(s,c),def.id+' foreign controller').toBe(false);
        expect(skillCurrentlyFaceUp(s,c),def.id+' foreign controller witness').toBe(false);
        c.controllerPlayerId=p.id;
        c.ownerPlayerId='p2';
        expect(isOwnedNativeSkillSlot(s,c),def.id+' foreign owner').toBe(false);
        expect(skillCurrentlyFaceUp(s,c),def.id+' foreign owner witness').toBe(false);
        c.ownerPlayerId=p.id;
        const actualServant=p.servantCardId;
        p.servantCardId=servantSkills.find(other=>other.ownerId!==def.ownerId)!.ownerId!;
        expect(isOwnedNativeSkillSlot(s,c),def.id+' mismatched servant definition owner').toBe(false);
        expect(skillCurrentlyFaceUp(s,c),def.id+' mismatched servant witness').toBe(false);
        p.servantCardId=actualServant;
      }
      // A face-up qualification never changes owner-only visibility on its own.
      expect(c.visibility,def.id).toEqual(originalVisibility);
      c.visibility={scope:'public'};
      expect(skillCurrentlyFaceUp(s,c),def.id+' public').toBe(true);
      face.faceDown=true;
      expect(skillCurrentlyFaceUp(s,c),def.id+' physically dark').toBe(false);
      expect(isActiveAbilitySource(s,c.instanceId),def.id+' physically dark').toBe(false);
      face.faceDown=false;
      c.zone='removed_from_game';
      expect(skillCurrentlyFaceUp(s,c),def.id+' removed').toBe(false);
    }
  });
});
