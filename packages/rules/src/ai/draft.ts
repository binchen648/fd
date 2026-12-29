import { buildTacticalProfile } from './tactical-profile';
import type { ExecutableCardDefinition, ExecutableCharacterDefinition, RuleNode } from '../ability/types';
import { computeDraftPairHabitBias, HABIT_BIAS_LIMITS } from './habit-bias';
import type { PairingPlaybookV1 } from './playbook-types';
import type { AiSeatConfig } from './types';

export interface DraftCandidate {
  readonly character: ExecutableCharacterDefinition;
  readonly skills: readonly ExecutableCardDefinition[];
  readonly deck: readonly ExecutableCardDefinition[];
}
export interface DraftPair { masterId:string; servantId:string }
const primaryColors = new Set(['力量','迅捷','魔术']);
const attr = (tag:string) => tag==='敏捷' ? '迅捷' : tag;
const record = (x:unknown):RuleNode => x && typeof x==='object' && !Array.isArray(x)?x as RuleNode:{};
const nodes = (x:unknown):RuleNode[] => Array.isArray(x)?x.map(record):[];
const finite = (x:unknown):number|undefined => typeof x==='number'&&Number.isFinite(x)?x:undefined;
const attack = (c:ExecutableCardDefinition) => c.playKind==='attack' && c.destinationZone==='attack_area';

function normalSkills(candidate:DraftCandidate) {
  const excluded=new Set(candidate.character.excludedCards?.map(c=>c.id)??[]);
  return candidate.skills.filter(c=>c.initialZone==='skill' && !excluded.has(c.id) && !/(?:^|[.])ascension(?:[.]|$)/.test(c.id));
}

function draftTraits(candidate:DraftCandidate) {
  const skills=normalSkills(candidate);
  const {tags}=buildTacticalProfile({...candidate.character,cardIds:skills.map(c=>c.id)},
    Object.fromEntries(skills.map(c=>[c.id,c])));
  return {skills,tags};
}

function masterProfile(master:DraftCandidate) {
  const {tags,skills}=draftTraits(master);
  const opens=finite(master.character.publicInformation.initialMana)??4;
  const waiver=tags.includes('waiver');
  const discount=tags.includes('attackDiscount');
  const draw=tags.includes('draw');
  const freeDraw=skills.some(c=>c.abilities.some(a=>a.id==='alchemist.draw-volumen'));
  const convert=tags.includes('handConversion');
  const constrained=tags.includes('forcedDeploy');
  return { opens,waiver,discount,draw,freeDraw,convert,
    baseline:(opens-4)*0.31+(draw?0.48:0)+(freeDraw?0.3:0)-(constrained?0.28:0) };
}

function handProfile(servant:DraftCandidate, discount:number) {
  const entries=servant.deck.filter(attack);
  const size=Math.max(1,servant.deck.length);
  const low=entries.filter(c=>{
    const cost=finite(c.cardFace.cost);return cost!==undefined&&cost-discount<=1&&(finite(c.cardFace.basePower)??0)>0;
  });
  const lowPower=low.reduce((sum,c)=>sum+Math.min(6,finite(c.cardFace.basePower)??0),0)/size;
  const append=low.filter(c=>(finite(c.cardFace.basePower)??Infinity)<=3).length/size;
  const density=new Map<string,number>();
  for(const c of low){
    const tags=Array.isArray(c.cardFace.attributes)?c.cardFace.attributes.filter((t):t is string=>typeof t==='string').map(attr):[];
    for(const tag of new Set(tags.filter(t=>primaryColors.has(t))))density.set(tag,(density.get(tag)??0)+1);
  }
  const common=Math.max(0,...density.values())/size;
  return { lowPower, rate:low.length/size, append, common };
}

function skillOption(c:ExecutableCardDefinition, master:ReturnType<typeof masterProfile>) {
  const cost=finite(c.cardFace.cost), power=finite(c.cardFace.basePower);
  if(cost===undefined||power===undefined||!attack(c)||power<=0)return 0;
  const modifiers=c.abilities.flatMap(a=>a.ruleModifiers);
  const selfBypass=modifiers.some(m=>m.rule==='skill_zone_mana_requirement'&&m.operation==='ignore');
  const reqs=c.playRequirements.concat(nodes(c.cardFace.requirements));
  const threshold=Math.max(0,...reqs.map(r=>{
    if(r.type==='skill_zone_mana_at_least'&&!master.waiver&&!selfBypass)return finite(r.value)??0;
    if(r.type==='controller_mana_at_least'||r.type==='min_mana')return finite(r.value)??0;
    return 0;
  }));
  const gate=threshold > master.opens+2 ? 0.49 : threshold > master.opens ? 0.78 : 1;
  const rate=c.abilities.some(a=>a.limit.type==='per_game')?0.58:1;
  const paid=Math.max(0,cost-(master.discount?1:0));
  return Math.min(10,power)*0.28*gate*rate - paid*(paid>=6?0.16:0.10);
}

/** Draft-time preference only: printed deck composition and already-understood mechanics, not a win-rate tier. */
export function scoreAiDraftPair(
  master: DraftCandidate,
  servant: DraftCandidate,
  config: AiSeatConfig,
  options?: { playbooks?: readonly PairingPlaybookV1[]; rulesVersion?: string; skipHabitBias?: boolean },
) {
  return scorePrepared(master,servant,config,masterProfile(master),draftTraits(servant),options);
}

function scorePrepared(master:DraftCandidate,servant:DraftCandidate,config:AiSeatConfig,
  m:ReturnType<typeof masterProfile>,{skills,tags}:ReturnType<typeof draftTraits>,
  options:Parameters<typeof scoreAiDraftPair>[3]):number {
  const hand=handProfile(servant,m.discount?1:0);
  const attacks=skills.map(c=>skillOption(c,m)).sort((a,b)=>b-a);
  const abilities=skills.flatMap(c=>c.abilities);
  const riding=abilities.some(a=>/^sc-[a-z0-9-]+[.]mount-summon$/.test(a.id));
  const concealed=tags.includes('ambush');
  const steady=tags.includes('scoring');
  // Copy needs a prior attack. Discounts help pay for the original only.
  // A whole-hand conversion competes for material, but is optional.
  const copySupport=tags.includes('copy') ?
    (m.draw?0.18:0)+(m.discount?0.12:0)-(m.convert?0.1:0) : 0;
  const economy=(hand.lowPower*0.48+hand.rate*0.45+hand.common*0.34);
  const tactics=(riding?hand.append*1.45+hand.common*0.2:0)+(concealed?0.27:0)+(steady?0.22:0);
  // Getting extra draws is most useful when it finds cheap, useful attacks.
  // Mana conversion is a small option, not a guarantee the entire hand is expendable.
  const synergy=copySupport+(m.draw?hand.rate*0.42:0)+(m.convert?Math.max(0,0.5-hand.rate)*0.28:0);
  const burst=Math.max(0,attacks[0]??0)+Math.max(0,attacks[1]??0)*0.36;
  const style=config.archetype;
  const profile=style==='builder'?economy*0.24+tactics*0.18 :
    style==='aggressive'?burst*0.2+hand.lowPower*0.07 :
      style==='control'?tactics*0.28+(concealed?0.23:0):0;
  const habitBias = options?.skipHabitBias
    ? 0
    : computeDraftPairHabitBias(master.character.id, servant.character.id, config, options);
  return m.baseline+economy+tactics+synergy+burst+profile+habitBias;
}

export interface DraftSelectionOptions {
  rng?: () => number;
  explorationRate?: number;
  playbooks?: readonly PairingPlaybookV1[];
  rulesVersion?: string;
}

export function selectAiDraftPair(
  masters: readonly DraftCandidate[],
  servants: readonly DraftCandidate[],
  config: AiSeatConfig,
  options?: DraftSelectionOptions,
): DraftPair | undefined {
  const firstM=masters[0],firstS=servants[0];
  if(!firstM||!firstS)return;
  let best={masterId:firstM.character.id,servantId:firstS.character.id};
  if(config.difficulty==='novice')return best;
  const explorationRate = options?.explorationRate ?? HABIT_BIAS_LIMITS.DEFAULT_EXPLORATION_RATE;
  const exploring = Boolean(options?.rng && explorationRate > 0 && options.rng() < explorationRate);
  let bestScore=-Infinity;
  const preparedMasters=masters.map(masterProfile);
  const preparedServants=servants.map(draftTraits);
  for(const [i,master] of masters.entries())for(const [j,servant] of servants.entries()){
    const score = scorePrepared(master,servant,config,preparedMasters[i]!,preparedServants[j]!,{
      ...(options?.playbooks ? { playbooks: options.playbooks } : {}),
      ...(options?.rulesVersion ? { rulesVersion: options.rulesVersion } : {}),
      skipHabitBias: exploring,
    });
    // Keep the original seeded offer order for exact ties.
    if(score>bestScore+0.000001){bestScore=score;best={masterId:master.character.id,servantId:servant.character.id};}
  }
  return best;
}
