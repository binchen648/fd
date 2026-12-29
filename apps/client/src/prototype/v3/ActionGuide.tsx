import { feedbackFace, interactionFace } from './target-choice-display';
import { orderedVisuals, isTerminal } from './table-visual-stream';
import type { MatchClientState, ProjectedVisualEvent } from '@fd/rules/match-session';
import type { InspectableCard } from '../../state/playtest-fixture-loader';

const verbs = new Map([
  ['activate_ability','发动技能'], ['resolve_response','发动响应'],
  ['decline_this_window','放弃响应'], ['choose_target','提交选择'],
  ['confirm_staged_attack','提交出牌'], ['play_card','提交出牌'],
]);
const signed = (n:number) => n > 0 ? '+' + n : String(n);

// Keep decisions and effects in their own server order. Their cursors are unrelated.
export function decisionHistory(match:Pick<MatchClientState,'logs'|'round'>, viewer:string | undefined,
  names:ReadonlyMap<string,string>, cards:ReadonlyMap<string,InspectableCard>) {
  if (!viewer) return [];
  return match.logs.flatMap(log=>{
    if (log.type !== 'dispatch_ok' || log.round !== match.round) return [];
    const cmd=log.payload?.command as {type?:string;cardInstanceId?:string} | undefined;
    const verb=cmd?.type && verbs.get(cmd.type);
    if (!verb || !cmd?.type) return [];
    const actor=log.playerId ?? (log.message.endsWith(':'+cmd.type)
      ? log.message.slice(0,-cmd.type.length-1) : undefined);
    if (!actor || !names.has(actor)) return [];
    const card=cmd.cardInstanceId ? interactionFace(cards.get(cmd.cardInstanceId), viewer) : undefined;
    // Never attribute a private decision to another player based on a log message.
    if (actor!==viewer && (card?.visibility!=='公开' || !['activate_ability','play_card'].includes(cmd.type))) return [];
    const title=card && card.visibility!=='暗置' && card.name!==card.definitionId ? ' · '+card.name : '';
    return [(actor===viewer?'你':names.get(actor))+' · '+verb+title];
  }).slice(-8);
}

export function effectHistory(events:readonly ProjectedVisualEvent[], names:ReadonlyMap<string,string>,
  cards?:ReadonlyMap<string,InspectableCard>, viewer?:string) {
  return orderedVisuals(events).flatMap(e=>{
    if (isTerminal(e)) {
      if (e.resolutionStatus === 'declined') return ['本次未响应'];
      if (e.resolutionStatus === 'cancelled') return ['行动中止'];
      if (e.effectOutcome === 'blocked' && e.resolutionStatus === 'negated') return ['触发抵抗'];
      if (e.effectOutcome === 'partial') return ['部分效果被挡下'];
      return [];
    }
    const who=(e.targetPlayerIds?.length ? e.targetPlayerIds : e.actorPlayerId ? [e.actorPlayerId] : [])
      .map(id=>names.get(id)).filter(Boolean).join('、');
    const parts:string[]=[];
    if(e.kind==='resource_delta' && e.resource && typeof e.delta==='number')
      parts.push(({MANA:'魔力',VP:'战果',POWER:'威力'})[e.resource]+' '+signed(e.delta));
    if(e.kind==='skill_effect_feedback'){
      const face = feedbackFace(e, cards, viewer);
      if (face) {
        if(e.cardName) parts.push(face.name);
        if(e.summaryZh) parts.push(e.summaryZh);
      }
      if(typeof e.powerDelta==='number') parts.push('威力 '+signed(e.powerDelta));
      if(typeof e.costDelta==='number') parts.push('费用 '+signed(e.costDelta));
    }
    if(e.kind==='immunity_shield') parts.push('免疫效果触发');
    if(e.kind==='hand_all_dark_fallback') parts.push(e.summaryZh || '因事件牌限制该玩家无法全部明置打牌');
    if(e.kind==='effect_defeat_timing') parts.push(e.defeatTiming==='immediate_in_phase'?'阶段内败北':'战后结算败北');
    if(e.kind==='command_spell_used') parts.push('使用令咒');
    return parts.length ? [[who,...parts].filter(Boolean).join(' · ')] : [];
  }).slice(-8);
}

export function ActionGuide({hint,records,effects}:{hint:string;records:string[];effects:string[]}) {
  return <div className="table-guide">
    <strong role="status">{hint}</strong>
    {([['本轮操作',records],['近期效果',effects]] as const).map(([title,rows])=>rows.length>0 &&
      <details key={title}>
        <summary><span>{title}</span> {rows[rows.length-1]}</summary>
        <ol>{rows.map((text,i)=><li key={i}>{text}</li>)}</ol>
      </details>)}
  </div>;
}
