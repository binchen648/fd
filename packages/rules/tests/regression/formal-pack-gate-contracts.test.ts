import { isSupportedAbilityOnlyBattleAttackDefinition } from '../../src/ability/battle-attack-eligibility';
import { isNonRecursivePrintedAttackPower } from '../../src/ability/printed-attack-rank';
import { hasNativeSkillSourceEligibility, nativeSkillAbilityFingerprint, validNativeSkillSourceEligibility } from '../../src/ability/native-skill-source-policy';
import { LEGACY_NATIVE_SKILL_SOURCE_POLICIES } from '../../src/ability/native-skill-source-policy-legacy';
import { loadAuthoringJson } from '../../src/ability/loader';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { classifyCardPlay, initializeAbilityRuntime, skillCurrentlyFaceUp, ordinaryRedSkillSourceEligible, classifyAbilityInteraction } from '../../src/ability/interpreter';
import { assertExecutableCardPack, compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { hasRequiredAdditionalPlayMarker } from '../../src/ability/required-additional-play';
import { LUCK_IDS } from '../../src/ability/andersen-story';
import { hasTemporaryCopyTarget, temporaryCopySource } from '../../src/ability/temporary-attacks';
import { isRedSkillCard } from '../../src/ability/skill-copy-stance';
import { validateProductionSkillManaGates } from '../../src/ability/production-skill-mana-contract';
import { compileProductionExecutableCardPack } from '../../../../scripts/compile-playtest-content-pack';
import { isOwnedNativeMasterPolicySlot, isOwnedNativeSkillSlot, publishTrueNameSkillSlots } from '../../src/ability/owner-self-mechanics';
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

// All 50 former ordinary playable master_skill attacks have been retired:
// playable master_skill cards now require physical activation via isActiveCardSource.
const knownOrdinaryAttackDebt = new Set<string>([]);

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
  it('admits every production printed attack power to the nonrecursive event rank without current-power dependencies',()=>{
    const missing=Object.values(pack.cards).filter(def=>classifyCardPlay(def).playKind==='attack' &&
      def.cardFace.basePower!==undefined && !isNonRecursivePrintedAttackPower(def.cardFace.basePower)).map(def=>def.id);
    expect(missing,'Register safe original printed-power input shapes before adding a variable attack').toEqual([]);
    for(const type of ['base_power_at_most','above_controller_highest_active_attack'])
      expect(isNonRecursivePrintedAttackPower({op:'count_cards',zone:'discard',owner:'controller',constraints:[{type,value:5}]})).toBe(false);
    expect(isNonRecursivePrintedAttackPower({formulaRef:'cardFace.basePower'})).toBe(false);
    expect(isNonRecursivePrintedAttackPower(0)).toBe(true);
  });
  it('requires explicit battle-entry eligibility for every production ability-only card with printed attack power',()=>{
    const printed=Object.values(pack.cards).filter(def=>classifyCardPlay(def).playKind==='ability_only' &&
      def.cardFace.basePower!==undefined && def.cardFace.basePower!==0);
    expect(printed.filter(def=>!isSupportedAbilityOnlyBattleAttackDefinition(def)).map(def=>def.id),
      'Register and test an exact native battlefield entry before adding nonzero ability-only printed power').toEqual([]);
    expect(printed.some(def=>def.id==='servant.altera.skill.sc-altera-2')).toBe(true);
    const tear=pack.cards['servant.altera.skill.sc-altera-2']!;
    expect(isSupportedAbilityOnlyBattleAttackDefinition({...tear,cardFace:{...tear.cardFace,basePower:16}})).toBe(false);
    expect(classifyCardPlay(tear).playKind).toBe('ability_only');
  });
  it('counts equivalent Luck names within the same owned zone at most once per physical card',()=>{
    const violations:string[]=[];
    const isNode=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
    const luckSelector=(x:unknown):boolean=>isNode(x)&&(
      (x.type==='has_card_id'&&typeof x.cardId==='string'&&LUCK_IDS.includes(x.cardId))||
      (x.type==='or'&&Array.isArray(x.conditions)&&x.conditions.length>0&&x.conditions.every(luckSelector)));
    const scan=(x:unknown,definitionId:string,path:string)=>{
      if(Array.isArray(x)){x.forEach((v,i)=>scan(v,definitionId,path+'.'+i));return;}
      if(!isNode(x))return;
      if(x.op==='add'&&Array.isArray(x.args)){
        const groups=new Set<string>();
        for(const term of x.args){
          if(!isNode(term)||term.op!=='count_cards'||term.owner!=='controller'||typeof term.zone!=='string'||
             !Array.isArray(term.constraints)||term.constraints.length!==1||!luckSelector(term.constraints[0]))continue;
          const key=JSON.stringify([term.owner,term.zone]);
          if(groups.has(key))violations.push(definitionId+':'+path+' must count same-named Luck with one count_cards and an OR selector');
          groups.add(key);
        }
      }
      for(const [key,value] of Object.entries(x))scan(value,definitionId,path+'.'+key);
    };
    for(const def of Object.values(pack.cards))scan(def,def.id,'');
    expect(violations).toEqual([]);
  });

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

// Each approved native source policy is explicit in the actual executable pack.
// The old authenticated definition stays readable only with its exact ability
// fingerprint and owner, not because its display text happens to say passive.
it('preserves all 44 approved native skill policies and exact historical compatibility',()=>{
  expect(LEGACY_NATIVE_SKILL_SOURCE_POLICIES).toHaveLength(44);
  expect(new Set(LEGACY_NATIVE_SKILL_SOURCE_POLICIES.map(([id,owner,aid])=>JSON.stringify([id,owner,aid]))).size).toBe(44);
  // Future authored policies need the same structural contract, not a historical fingerprint.
  for(const def of Object.values(pack.cards))for(const ability of def.abilities){
    if(ability.sourceEligibility===undefined)continue;
    expect(validNativeSkillSourceEligibility(def.cardType,ability),ability.id).toBe(true);
    expect(hasNativeSkillSourceEligibility(def,ability,false),ability.id).toBe(true);
  }
  for(const [id,owner,aid,fingerprint] of LEGACY_NATIVE_SKILL_SOURCE_POLICIES){
    const def=pack.cards[id]!, ability=def.abilities.find(a=>a.id===aid)!;
    expect(validNativeSkillSourceEligibility(def.cardType,ability),aid).toBe(true);
    expect(hasNativeSkillSourceEligibility(def,ability,true),aid).toBe(true);
    const old=structuredClone(def), historical=old.abilities.find(a=>a.id===aid)!;
    delete historical.sourceEligibility;
    expect(old.ownerId).toBe(owner);
    expect(nativeSkillAbilityFingerprint(historical),aid).toBe(fingerprint);
    expect(hasNativeSkillSourceEligibility(old,historical,true),aid).toBe(true);
    expect(hasNativeSkillSourceEligibility(old,historical,false),aid).toBe(false);
    historical.printedClause+=' ';
    expect(hasNativeSkillSourceEligibility(old,historical,true),aid+' mutated old').toBe(false);
    const ordinary=structuredClone(ability);ordinary.activation.requiresSourceState='active';
    expect(validNativeSkillSourceEligibility(def.cardType,ordinary),aid+' cannot bypass active').toBe(false);
  }
  const jeanne=pack.cards['servant.jeanne.skill.sc-jeanne-2']!.abilities.find(a=>a.id==='sc-jeanne-2.luck-play')!;
  expect(jeanne.sourceEligibility).toBeUndefined();expect(jeanne.activation.requiresSourceState).toBe('active');
});
it('rejects malformed source eligibility declarations instead of silently dropping them',()=>{
  const raw=JSON.parse(readFileSync(new URL('../../../../data/authoring/servants/servant.hassanser.playtest.json',import.meta.url),'utf8'));
  const find=(input:typeof raw)=>input.cards.find((c:{id:string})=>c.id==='servant.hassanser.skill.sc-hassanser-2').abilities.find((a:{id:string})=>a.id==='sc-hassanser-2.wither');
  expect(loadAuthoringJson(raw).report).toEqual([]);
  for(const policy of [true,{kind:'native_skill_or_active',bypass:true},{kind:'unknown'}]){
    const forged=structuredClone(raw);find(forged).sourceEligibility=policy;
    expect(loadAuthoringJson(forged).report.some(e=>e.abilityId==='sc-hassanser-2.wither'&&e.path==='sourceEligibility')).toBe(true);
  }
  const active=structuredClone(raw);find(active).activation.requiresSourceState='active';
  expect(loadAuthoringJson(active).report.some(e=>e.abilityId==='sc-hassanser-2.wither'&&e.path==='sourceEligibility')).toBe(true);
});

it('qualifies a future explicitly declared original master skill slot without a per-master exception',()=>{
  const original=masterSkills.find(def=>def.id==='master.kayneth.skill.alchemist')!;
  expect(original).toBeDefined();
  const def=structuredClone(original), ability=def.abilities.find(a=>a.id==='alchemist.draw-volumen')!;
  const input=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
  const archive=input.rules.archives.find(a=>a.id===def.ownerId)!;
  const authored=archive.cards.find(c=>c.id===def.id)!.abilities.find(a=>a.id===ability.id)!;
  expect(authored.sourceEligibility).toBeUndefined();
  authored.sourceEligibility={kind:'native_skill_or_active'};
  expect(loadAuthoringJson(archive).report).toEqual([]);
  const compiled=compileExecutableCardPack(input).cards[def.id]!.abilities.find(a=>a.id===ability.id)!;
  expect(compiled.sourceEligibility).toEqual(authored.sourceEligibility);
  expect(LEGACY_NATIVE_SKILL_SOURCE_POLICIES.some(([id,,aid])=>id===def.id&&aid===ability.id)).toBe(false);
  const {s,r,p,setup}=matrixState();const {c,face}=setup(def);
  // A standalone controlled authoring fixture, using a real master roster,
  // declared metadata and original physical instance identity (not a grant).
  ability.sourceEligibility={kind:'native_skill_or_active'};
  r.pack={...r.pack,cards:{...r.pack.cards,[def.id]:def}};
  face.faceDown=true;
  expect(isOwnedNativeMasterPolicySlot(s,c,ability)).toBe(true);
  expect(skillCurrentlyFaceUp(s,c)).toBe(false);
  c.controllerPlayerId='p2';expect(isOwnedNativeMasterPolicySlot(s,c,ability)).toBe(false);c.controllerPlayerId=p.id;
  c.ownerPlayerId='p2';expect(isOwnedNativeMasterPolicySlot(s,c,ability)).toBe(false);c.ownerPlayerId=p.id;
  c.generatedBy='forged-grant';expect(isOwnedNativeMasterPolicySlot(s,c,ability)).toBe(false);delete c.generatedBy;
  const nativeId=c.instanceId;c.instanceId='copied-master-card';expect(isOwnedNativeMasterPolicySlot(s,c,ability)).toBe(false);c.instanceId=nativeId;
  def.initialPlacement='outside_game';expect(isOwnedNativeMasterPolicySlot(s,c,ability)).toBe(false);delete def.initialPlacement;
  c.zone='attack_area';expect(isOwnedNativeMasterPolicySlot(s,c,ability)).toBe(false);c.zone='skill';
  const declaredOwner=def.ownerId;def.ownerId='master.fou';expect(isOwnedNativeMasterPolicySlot(s,c,ability)).toBe(false);def.ownerId=declaredOwner;
  delete ability.sourceEligibility;expect(isOwnedNativeMasterPolicySlot(s,c,ability)).toBe(false);
});


// Each actual production definition traverses the same source admission used
// by candidate/trigger collection. This static matrix supplements (not replaces)
// the real MatchSession round, trigger, payment, and signed-restore regressions.
it('ordinary playable red skills default to physical activation, never a public face or stale playedRound',()=>{
  const {s,setup}=matrixState();
  const classified=new Set<string>();
  let ordinary=0,implicitActions=0,automaticDefaults=0;
  for(const def of Object.values(pack.cards)){
    const {c,face}=setup(def);
    classified.add(def.id);
    const red=def.cardType==='servant_skill' || (def.cardType==='master_skill' && def.playKind!=='ability_only');
    const playable=def.playKind==='attack' || def.playKind==='support';
    if(red && playable) ordinary++;
    c.visibility={scope:'public'}; // Includes a prior public face, not a play.
    c.zone='skill';
    const actions=def.abilities.filter(a=>classifyAbilityInteraction(a).kind==='phase_activation');
    for(const a of def.abilities){
      if(!red || !playable) {
        expect(ordinaryRedSkillSourceEligible(s,c,a),def.id+':'+a.id+' not an ordinary red-play gate').toBe(true);
        continue;
      }
      if(a.activation.requiresSourceState!=='active' && !hasNativeSkillSourceEligibility(def,a,true) && actions.includes(a)){
        // Bazett's self-join requires the actual live day state, absent here.
        expect(ordinaryRedSkillSourceEligible(s,c,a),def.id+':'+a.id+' stale public skill').toBe(false);
        implicitActions++;
      }
      if(a.kind==='forced_trigger' && a.activation.requiresSourceState!=='active' && !hasNativeSkillSourceEligibility(def,a,true) &&
          !['game_start','after_master_ascension_unlocked','on_card_enters_skill_zone'].includes(String(a.activation.trigger))){
        expect(ordinaryRedSkillSourceEligible(s,c,a),def.id+':'+a.id+' no committed event').toBe(false);
        automaticDefaults++;
      }
      c.zone=def.destinationZone; face.active=true;
      expect(ordinaryRedSkillSourceEligible(s,c,a),def.id+':'+a.id+' actual active source').toBe(true);
      c.zone='skill';face.active=false;
    }
  }
  expect(classified.size).toBe(Object.keys(pack.cards).length);
  expect(ordinary).toBeGreaterThan(0);
  expect(implicitActions).toBeGreaterThan(0);
  expect(automaticDefaults).toBeGreaterThan(0);
});

// Definition/reader matrix only: synthetic historical rows exercise the formal
// copy admission predicate for each reviewed production definition. Native
// MatchSession play, additional play and signed restore are independently
// covered by runtime-atalanta-maiya-copy-audit and runtime-musashi-maiya-copy.
it('formal temporary attack copies use canonical attack classification and exact committed play facts, regardless of role or additional play',()=>{
  const {s,p,r,setup}=matrixState();
  const actor=p.id, peer=s.players[1]!.id, round=s.round.roundNumber;
  const families=new Set<string>();
  let ordinary=0,additional=0,denied=0;
  for(const def of Object.values(pack.cards)){
    const {c,face}=setup(def);
    c.zone=def.destinationZone;c.visibility={scope:'public'};face.active=true;
    const source='formal-copy-host';
    const fact={instanceId:c.instanceId,definitionId:def.id,playerId:actor,round,faceDown:false};
    const expected=classifyCardPlay(def).playKind==='attack' && def.mode==='automatic' && def.abilities.every(a=>a.execution.mode==='automatic');
    const read=()=>temporaryCopySource(s,actor,source,c.instanceId);
    // Active/visible alone (including a direct join) is not a formal play.
    r.attackPlayFacts=[];
    expect(read(),def.id+' not actually played').toBeUndefined();
    r.attackPlayFacts=[fact];
    if(expected){
      families.add(def.cardType);
      if(hasRequiredAdditionalPlayMarker(def))additional++;else ordinary++;
      expect(read(),def.id+' canonical formal attack').toEqual({index:0,definition:def});
      expect(temporaryCopySource(s,actor,c.instanceId,c.instanceId),def.id+' self').toBeUndefined();
      expect(temporaryCopySource(s,peer,source,c.instanceId),def.id+' wrong actor').toBeUndefined();
      r.attackPlayFacts=[{...fact,round:round+1}];
      expect(read(),def.id+' wrong round').toBeUndefined();
      r.attackPlayFacts=[{...fact,faceDown:true}];
      expect(read(),def.id+' dark play').toBeUndefined();
      r.attackPlayFacts=[fact];
      // A directly activated temporary copy must not recursively become an original.
      face.temporaryAttack={version:1,sourceCardId:source,sourceDefinitionId:def.id,creatorPlayerId:actor,abilityId:'copy',createdRound:round,basePower:0,attributes:['力量'],basic:true};
      expect(read(),def.id+' temporary copy').toBeUndefined();
      delete face.temporaryAttack;
    }else{
      denied++;
      expect(read(),def.id+' nonattack/manual execution even with forged play row').toBeUndefined();
    }
  }
  expect(families).toContain('master_skill');
  expect(ordinary).toBeGreaterThan(0);expect(additional).toBeGreaterThan(0);expect(denied).toBeGreaterThan(0);
});

it('every production temporary attack copy declares an exact card target routed by the common formal-copy target detector',()=>{
  // Discover the consumers structurally, without freezing ability or card IDs.
  function collect(value:unknown, out:Record<string,unknown>[]=[]):Record<string,unknown>[] {
    if(Array.isArray(value)){for(const child of value)collect(child,out);}
    else if(value&&typeof value==='object'){
      const record=value as Record<string,unknown>;
      if(record.type==='copy_temporary_attack')out.push(record);
      for(const child of Object.values(record))collect(child,out);
    }
    return out;
  }
  let targets=0;
  for(const def of Object.values(pack.cards))for(const ability of def.abilities){
    for(const copy of collect([...ability.effects,...ability.creates])){
      const label=def.id+':'+ability.id;
      const target=ability.targets.find(t=>t.id===copy.target);
      expect(target,label).toBeDefined();
      expect(target,label).toMatchObject({type:'card_instance',count:{min:1,max:1}});
      expect(hasTemporaryCopyTarget(ability,target!.id),label+' shared formal-copy candidate route').toBe(true);
      targets++;
    }
  }
  expect(targets).toBeGreaterThan(0);
});

it('validates every official native red attack and rejects missing, non-eight, nested or self-declared gate exceptions',()=>{
  expect(()=>validateProductionSkillManaGates(library,pack.cards)).not.toThrow();
  const id='servant.artoriac.skill.sc-artoriac-1';
  const mutate=(change:(definition:ExecutableCardDefinition)=>void)=>{
    const definition=structuredClone(pack.cards[id]!);change(definition);
    expect(()=>validateProductionSkillManaGates(library,{...pack.cards,[id]:definition})).toThrow('Production skill mana gate: '+id);
  };
  mutate(c=>{c.playRequirements=[];});
  for(const value of [0,3,4,5,9,10,11])mutate(c=>{c.playRequirements=[{type:'skill_zone_mana_at_least',value}];});
  mutate(c=>{c.playRequirements=[{type:'not',condition:{type:'controller_mana_at_least',value:8}}];});
  mutate(c=>{c.playRequirements[0]!.negated=true;});
  mutate(c=>{c.abilities[0]!.ruleModifiers.push({rule:'skill_zone_mana_at_least',operation:'ignore',scope:{object:'source_card'}});});
  mutate(c=>{c.playRequirements=[];c.initialPlacement='outside_game';delete c.initialZone;});
});

it('binds legal existing low-mana and reverse requirements to exact approved card text and gate provenance',()=>{
  const id='servant.sasaki.skill.sc-sasaki-1';
  const ordinary=structuredClone(pack.cards[id]!);ordinary.playRequirements=[{type:'skill_zone_mana_at_least',value:0}];
  expect(()=>validateProductionSkillManaGates(library,{...pack.cards,[id]:ordinary})).toThrow('reviewed exception evidence changed');
  const altered=structuredClone(library);altered.cards.find((card:{id:string})=>card.id===id).printedText+=' changed';
  expect(()=>validateProductionSkillManaGates(altered,pack.cards)).toThrow('reviewed exception evidence changed');
  const wrongOwner=structuredClone(pack.cards[id]!);wrongOwner.ownerId='servant.drake';
  expect(()=>validateProductionSkillManaGates(library,{...pack.cards,[id]:wrongOwner})).toThrow('reviewed exception evidence changed');
  const reverse='servant.ibaraki.skill.sc-ibaraki-2',positive=structuredClone(pack.cards[reverse]!);
  positive.playRequirements=[{type:'skill_zone_mana_at_least',value:8}];
  expect(()=>validateProductionSkillManaGates(library,{...pack.cards,[reverse]:positive})).toThrow('reviewed exception evidence changed');
  const beast='master.chaos.skill.s2',wrongZone=structuredClone(pack.cards[beast]!);wrongZone.initialZone='skill';
  expect(()=>validateProductionSkillManaGates(library,{...pack.cards,[beast]:wrongZone})).toThrow('native Beast hand-pool contract changed');
});

it('blocks a missing native magic gate in the actual production authoring compiler',()=>{
  const input=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
  const id='servant.artoriac.skill.sc-artoriac-1';
  const authored=input.rules.archives.find(a=>a.id==='servant.artoriac')!.cards.find(card=>card.id===id)!;
  expect(authored.playRequirements).toContainEqual({type:'skill_zone_mana_at_least',value:8});
  authored.playRequirements=[];
  expect(()=>compileProductionExecutableCardPack(input)).toThrow('Production skill mana gate: '+id);
});

it('admits only the exact printed Frank low-mana exception through the formal compiler',()=>{
  const input=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
  const result=compileProductionExecutableCardPack(input);
  const id='servant.frank.skill.sc-frank-1';
  const exact=result.cards[id]!;
  expect(exact.cardFace).toMatchObject({cost:0,basePower:3});
  expect(exact.playRequirements).toEqual([]);
  const wrong=structuredClone(exact);wrong.playRequirements=[{type:'skill_zone_mana_at_least',value:0}];
  expect(()=>validateProductionSkillManaGates(input,{...result.cards,[id]:wrong})).toThrow('reviewed exception evidence changed');
  const altered=structuredClone(input);altered.cards.find(c=>c.id===id)!.printedText+=' changed';
  expect(()=>validateProductionSkillManaGates(altered,result.cards)).toThrow('reviewed exception evidence changed');
  for(const sibling of ['servant.frank.skill.sc-frank-2','servant.frank.skill.sc-frank-3']){
    expect(result.cards[sibling]?.playRequirements).toContainEqual({type:'skill_zone_mana_at_least',value:8});
    const missing=structuredClone(result.cards[sibling]!);missing.playRequirements=[];
    expect(()=>validateProductionSkillManaGates(input,{...result.cards,[sibling]:missing})).toThrow('Production skill mana gate: '+sibling);
  }
});
