import type { GameState } from '../schema/game';
import type { PendingDecision } from './types';
import { cardTextSuppressionSource } from './interpreter';
import { isPublishedTrueNameSkillSlot } from './owner-self-mechanics';

export function roundEndHandLimit(state: GameState, playerId: string): number {
  const hasParvatiBonus = !state.abilityRuntime?.preventEffects &&
    !!state.abilityRuntime?.revealedServants.includes(playerId) &&
    state.cards.some(c => c.controllerPlayerId === playerId &&
      c.definitionId === 'servant.parvati.skill.sc-parvati-1' && isPublishedTrueNameSkillSlot(state,c) &&
      !cardTextSuppressionSource(state, c.instanceId));
  return 3 + (hasParvatiBonus ? 1 : 0);
}
const TARGET = 'round-end-hand-limit-discard';
const RULE = 'rule.round-end-hand-limit';

/** Only the ordinary hand is capped; separate beast/independent zones are not hand cards. */
function nextDecision(state: GameState, players: readonly GameState['players'][number][]): PendingDecision | undefined {
  const runtime = state.abilityRuntime;
  if (state.round.activePhase !== 'round_end' || !runtime ||
      runtime.hostRequests.length || runtime.responseWindows.length || runtime.pendingPostBattleEvents?.length) return;
  const round = state.round.roundNumber;
  const definitions=runtime.pack.cards;
  const number=(value:unknown):number=>typeof value==='number'&&Number.isFinite(value)?value:0;
  for (const p of players) {
    // Deterministic headless fallback: low printed power, then expensive cards, then stable instance ID.
    const candidates = state.cards.filter(c => c.ownerPlayerId === p.id && c.zone === 'hand').sort((a,b)=>{
      const x=definitions[a.definitionId]?.cardFace,y=definitions[b.definitionId]?.cardFace;
      return number(x?.basePower)-number(y?.basePower) || number(y?.cost)-number(x?.cost) ||
        (a.instanceId < b.instanceId ? -1 : a.instanceId > b.instanceId ? 1 : 0);
    }).map(c=>c.instanceId);
    const excess = candidates.length - roundEndHandLimit(state,p.id);
    if (excess <= 0) continue;
    return { id: `${TARGET}:${round}:${p.id}`, controllerId:p.id,
      target:{id:TARGET,type:'card_instance',count:{min:excess,max:excess}},
      candidates,min:excess,max:excess,context:{controllerId:p.id,sourceCardId:'',abilityId:RULE,variables:{},selections:{}},
      remainingEffects:[],roundEndHandLimit:{round} };
  }
}

function exact(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) || Array.isArray(right)) return Array.isArray(left) && Array.isArray(right) &&
    left.length === right.length && left.every((v,i)=>exact(v,right[i]));
  if (left && right && typeof left==='object' && typeof right==='object') {
    const a=left as Record<string,unknown>, b=right as Record<string,unknown>;
    return Object.keys(a).length===Object.keys(b).length && Object.keys(a).every(k=>Object.prototype.hasOwnProperty.call(b,k)&&exact(a[k],b[k]));
  }
  return Object.is(left,right);
}

export function isRoundEndHandLimitDecision(d: PendingDecision | undefined): boolean {
  return !!d && (d.target?.id === TARGET || d.context?.abilityId === RULE || d.roundEndHandLimit !== undefined);
}
export function validateRoundEndHandLimitDecision(state: GameState, d: PendingDecision, players: readonly GameState['players'][number][]): boolean {
  const expected=nextDecision(state,players);
  return !!expected && exact(expected,d);
}
export function stageRoundEndHandLimit(state: GameState, players: readonly GameState['players'][number][]): boolean {
  const r=state.abilityRuntime;
  if (!r || r.pendingDecision) return false;
  const d=nextDecision(state,players);
  if (!d) return false;
  r.pendingDecision=d;
  r.revision++;
  return true;
}

export function validRoundEndHandLimitSelection(state: GameState, actor: string, id: string, selected: readonly string[], players: readonly GameState['players'][number][]): boolean {
  const d=state.abilityRuntime?.pendingDecision;
  return !!d && isRoundEndHandLimitDecision(d) && d.controllerId===actor && d.id===id &&
    validateRoundEndHandLimitDecision(state,d,players) && Array.isArray(selected) && selected.length===d.min &&
    new Set(selected).size===selected.length && selected.every(i=>d.candidates.includes(i));
}
