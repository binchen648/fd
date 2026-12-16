import type { ResolveResponseAction } from '../../ability/types';
import { resolveStandardRoundEnd } from '../../core/elimination-resolver';
import type { Choice, Context } from '../context';
import { manaOpportunityCost } from './battle-pressure';
import { projectedAttackPower } from './deploy';

const bloodbath = 'servant.carmilla.skill.sc-carmilla-1.bloodbath-rebirth';
const baseVolumen = 'master.kayneth.deck.volumen-hydrargyrum';

function outcome(ctx:Context, ownPower:number, included:boolean, vpPaid:number) {
  const {input,self}=ctx;
  const field=self.locationId;
  const facts=input.matchView.publicRouteFacts;
  if (!facts || (field!=='miyama_town' && field!=='shinto')) return;
  const row=facts.locations[field];
  if (!row || row.eventVpIncomplete) return;
  const active=new Set(facts.activePlayerIds);
  const players=input.view.players.filter(p=>active.has(p.id));
  if (!active.has(self.id) || players.length!==active.size) return;
  const participants=players.filter(p=>p.locationId===field);
  const rivals=participants.filter(p=>p.id!==self.id && !p.effectDefeated);
  if (rivals.some(p=>p.totalPower==null || !Number.isFinite(p.totalPower))) return;
  const powers=rivals.map(p=>({id:p.id,power:p.totalPower!}));
  if (included) powers.push({id:self.id,power:ownPower});
  const peak=Math.max(...powers.map(p=>p.power));
  const winners=powers.filter(p=>p.power===peak).map(p=>p.id);
  const pool=row.eventVp+(participants.length>1 ? row.competitionVp??0 : 0);
  const perWinner=winners.length ? Math.ceil(pool/winners.length) : 0;
  const won=winners.includes(self.id);
  const mine=won ? perWinner : 0;
  const round=input.view.round;
  let goal=false;
  if (round>=8 && round<=11) {
    const scored=players.map(p=>({id:p.id,status:'active' as const,
      vp:p.vp+(winners.includes(p.id)?perWinner:0)-(p.id===self.id?vpPaid:0)}));
    const result=resolveStandardRoundEnd(scored,round,field==='miyama_town'?winners:[]);
    goal=round===11 ? result.outcome?.kind==='winner' && result.outcome.winnerPlayerId===self.id
      : !result.eliminatedPlayerIds.includes(self.id);
  }
  return {mine,winShare:won?1/winners.length:0,goal};
}

/** Two printed, source-bound responses only. This does not simulate native effects or touch other response families. */
export function evaluatePaidBattleResponse(ctx:Context, action:ResolveResponseAction):Choice|undefined {
  if (ctx.novice) return;
  const {input,self}=ctx;
  const window=input.view.responseWindow;
  const source=ctx.cards.get(action.cardInstanceId);
  const isVolumen=action.abilityId==='volumen.extra-play'&&source?.definitionId===baseVolumen&&source.zone==='hand';
  const isBloodbath=action.abilityId===bloodbath&&source?.definitionId==='servant.carmilla.skill.sc-carmilla-1'&&
    window?.opens==='native_carmilla_bloodbath';
  if (!window || action.windowId!==window.id || (!isBloodbath && !isVolumen) ||
      !source || (source.controllerPlayerId??source.ownerPlayerId)!==self.id ||
      input.view.extraPlayerPresences?.length || input.view.phase!=='battle') return;
  const skip={command:action,score:-5,reasonCode:isBloodbath?'response.keep-vp':'response.keep-mana'};
  if (input.settledResponseWindowId===window.id || (isBloodbath?self.vp<3:self.mana<2)) return skip;
  const power=self.totalPower;
  if (power==null || !Number.isFinite(power)) return;
  // Bloodbath's native offer proves this seat faces an actual defeat effect
  // (including a pre-scoring Presence effect not yet marked on the player).
  const before=outcome(ctx,power,isVolumen&&!self.effectDefeated,0);
  const delta=isVolumen?projectedAttackPower(ctx,source,self.locationId):0;
  const after=outcome(ctx,power+delta,isBloodbath||!self.effectDefeated,isBloodbath?3:0);
  if (!before || !after) return;
  if ((!after.goal&&before.goal) || (after.winShare<=before.winShare && !(after.goal&&!before.goal))) return skip;
  const lateGoal=after.goal&&!before.goal;
  const gain=(after.mine-before.mine)*1.6*ctx.weights.vpGreed +
    (lateGoal?16:0) - (isBloodbath?3*1.6*ctx.weights.vpGreed+0.25:manaOpportunityCost(ctx,2));
  return gain>0.3 ? {command:action,score:8+gain,reasonCode:isBloodbath?'response.bloodbath':'response.paid-flip'} : skip;
}
