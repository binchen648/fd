import type { GameState } from '../schema/game';
import { ALIEN_GOD_MASTER } from './olga-olive-branch';

export function additionalStartingAlienElimination(state:GameState):string[] {
  const origin=state.startingAlienGod;
  if(!origin || state.round.roundNumber!==8 || state.round.activePhase!=='round_end' || origin.expandedBattleIds.length) return [];
  return state.players.some(p=>p.status==='active' && p.id===origin.playerId && p.masterCardId===ALIEN_GOD_MASTER)
    ? [origin.playerId] : [];
}

/** All candidates, including this printed elimination, use the same substitution pipeline. */
export function withStartingAlienElimination<T extends {eliminatedPlayerIds:string[]}>(state:GameState,result:T):T {
  const extra=additionalStartingAlienElimination(state);
  return extra.some(id=>!result.eliminatedPlayerIds.includes(id))
    ? {...result,eliminatedPlayerIds:[...new Set([...result.eliminatedPlayerIds,...extra])]} : result;
}
import { ALIEN_CLIMAX_IDS } from './olga-olive-branch';
import { climaxSituations, situationById } from '../core/match-situations';
import type {PendingDecision} from './types';

export const STARTING_ALIEN_EXPANSION='starting_alien_expansion';
/** Take the first unspent final result in scoring order. Never consult VP or board position. */
export function startingAlienExpansionDecision(s:GameState):PendingDecision|undefined {
  const origin=s.startingAlienGod,r=s.abilityRuntime,round=s.round.roundNumber;
  if(!origin || !r || r.preventEffects || s.round.activePhase!=='battle' || round<1 || round>8 ||
    !s.currentSituationCardId || !situationById.has(s.currentSituationCardId) || situationById.get(s.currentSituationCardId)?.isClimax ||
    !s.players.some(p=>p.id===origin.playerId&&p.status==='active'&&p.masterCardId===ALIEN_GOD_MASTER)) return;
  const deck=s.situationDeck;if(!deck || deck.length<3) return;
  const tail=deck.slice(-3);
  if(!tail.every((id,i)=>id===climaxSituations[i]?.id||id===ALIEN_CLIMAX_IDS[i])) return;
  const options=ALIEN_CLIMAX_IDS.flatMap((id,i)=>tail[i]===climaxSituations[i]?.id
    ? [{id,label:'第'+(9+i)+'回合：'+situationById.get(id)!.name}] : []);
  if(!options.length) return;
  const phase='battle-phase:'+round;
  for(const [id,b] of Object.entries(r.trustedBattleResultSnapshots??{})){
    const prefix=phase+':battle:'+b.battlefieldId+':';
    const participants=new Set(b.battleParticipantIds);
    if (origin.expandedBattleIds.includes(id)||id!==b.resultId||id!==b.battleId+':result'||b.battlePhaseResolutionId!==phase||
      !b.battleId.startsWith(prefix)||!/^[1-9][0-9]*$/.test(b.battleId.slice(prefix.length))||
      !s.map.locations.some(x=>x.id===b.battlefieldId)||participants.size<1||!participants.has(origin.playerId)||
      !b.winners.includes(origin.playerId)||![...participants].every(x=>s.players.some(p=>p.id===x)))continue;
    return {id:'starting-alien-expansion:'+id,controllerId:origin.playerId,min:1,max:1,candidates:options.map(o=>o.id),
      target:{id:STARTING_ALIEN_EXPANSION,type:'choice',count:{min:1,max:1},options},
      context:{controllerId:origin.playerId,sourceCardId:ALIEN_GOD_MASTER,abilityId:'u-olga.head-of-state.expansion',variables:{},selections:{}},remainingEffects:[]};
  }
}
export function commitStartingAlienExpansion(s:GameState,d:PendingDecision,selected:readonly string[]):boolean {
  const expected=startingAlienExpansionDecision(s),r=s.abilityRuntime;
  if(!r||r.pendingDecision?.id!==d.id||!expected||expected.id!==d.id||d.controllerId!==expected.controllerId||
    !Array.isArray(selected)||selected.length!==1||!expected.candidates.includes(selected[0]!))return false;
  const slot=ALIEN_CLIMAX_IDS.findIndex(x=>x===selected[0]), deck=s.situationDeck!;
  s.situationDeck=deck.map((id,i)=>i===deck.length-3+slot?selected[0]!:id);
  const battleId=d.id.slice('starting-alien-expansion:'.length);
  s.startingAlienGod={playerId:expected.controllerId,expandedBattleIds:[...s.startingAlienGod!.expandedBattleIds,battleId]};
  delete r.pendingDecision;
  r.events.push({type:'starting_alien_climax_replaced',playerId:expected.controllerId,abilityId:expected.context.abilityId,
    details:{situationId:selected[0]!,resultId:battleId,round:String(s.round.roundNumber)}});
  return true;
}
export const STARTING_ALIEN_APOSTLES = [
  ALIEN_GOD_MASTER+'.skill.apostle-muramasa', ALIEN_GOD_MASTER+'.skill.apostle-rasputin', ALIEN_GOD_MASTER+'.skill.apostle-douman',
] as const;

/** Historical snapshots without a direct-start origin remain unmodified. */
export function validStartingAlienProgress(s:GameState):boolean {
  const data=s.startingAlienGod;
  const events=s.abilityRuntime?.events.filter(e=>e.type==='starting_alien_climax_replaced')??[];
  if(data===undefined) return events.length===0;
  if(!data || typeof data!=='object' || Object.keys(data).sort().join(',')!=='expandedBattleIds,playerId' ||
    !Array.isArray(data.expandedBattleIds) || data.expandedBattleIds.length>3 ||
    typeof data.playerId!=='string' || !s.players.some(p=>p.id===data.playerId&&p.masterCardId===ALIEN_GOD_MASTER) ||
    !STARTING_ALIEN_APOSTLES.every(id=>s.cards.some(c=>c.instanceId===data.playerId+'-'+id&&c.definitionId===id)) ||
    new Set(data.expandedBattleIds).size!==data.expandedBattleIds.length || events.length!==data.expandedBattleIds.length)return false;
  const slots=new Set<string>();
  return events.every((e,i)=>{
    const id=e.details?.situationId, result=e.details?.resultId, round=e.details?.round;
    if(e.playerId!==data.playerId || !id || !ALIEN_CLIMAX_IDS.some(x=>x===id) || slots.has(id) ||
      !round || !/^[1-8]$/.test(round) || !result || result!==data.expandedBattleIds[i] ||
      !result.startsWith('battle-phase:'+round+':battle:') || !result.endsWith(':result')) return false;
    slots.add(id);return true;
  });
}
