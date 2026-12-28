import type { ActivateAbilityAction, ChooseTargetAction, UseRulerSealBindingAction } from '../../ability/types';
import type { Choice, Context } from '../context';
import type { AiRulerSealOffer } from '../types';
import { projectedAttackPower } from './deploy';

type Player = Context['self'];
const battle = (loc?: string) => loc === 'miyama_town' || loc === 'shinto';

function targetThreat(ctx:Context,target:Player) {
  const {self,input}=ctx;
  const location=target.locationId;
  const lead=Math.max(0,Math.min(12,target.vp-self.vp));
  const active=target.effectDefeated?-3:0;
  const pressure=ctx.advanced && input.humanOpponentIds?.includes(target.id) ? 24 : 0;
  return pressure + lead*0.45*ctx.weights.leaderTargeting + (location&&location===self.locationId?2.5:0) +
    Math.min(12,target.totalPower??target.handCount*3)*0.12 + Math.min(4,target.mana)*0.18 +
    Math.min(4,input.memory.knownThreats[target.id]??0)*0.16 + active;
}

function othersAt(ctx:Context,loc:string,except:string):Player[] {
  return ctx.opponents.filter(p=>p.id!==except&&p.locationId===loc);
}

function maxPublished(peers:Player[]):number|undefined {
  if(peers.some(p=>p.totalPower===undefined))return;
  return Math.max(0,...peers.map(p=>p.totalPower!));
}

/** A native forced move changes a matchup, not printed cards or VP already banked. */
function destinationValue(ctx:Context,target:Player,to:string) {
  const from=target.locationId,self=ctx.self;
  if(!battle(to)||from===to)return -8;
  const targetPower=target.totalPower;
  const oldCrowd=from ? othersAt(ctx,from,target.id) : [];
  const newCrowd=othersAt(ctx,to,target.id);
  const otherTop=from ? maxPublished(oldCrowd) : undefined;
  const newTop=maxPublished(newCrowd);
  if (from && from===self.locationId && battle(from)) {
    if (self.totalPower !== undefined && targetPower !== undefined && targetPower>=self.totalPower &&
        otherTop!==undefined && otherTop<=self.totalPower) return 10 + (targetPower===self.totalPower?0:1) + targetThreat(ctx,target)*0.2;
    return -1;
  }
  if (to===self.locationId) return -7;
  if (battle(from) && targetPower!==undefined && otherTop!==undefined && newTop!==undefined &&
      targetPower>otherTop && newTop>=targetPower+2) return 3.0+targetThreat(ctx,target)*0.45;
  return -3;
}

function branchValue(ctx:Context,offer:AiRulerSealOffer,branch:string) {
  const target=ctx.input.view.players.find(p=>p.id===offer.targetPlayerId);
  if(!target || target.id===ctx.self.id || target.effectDefeated)return -8;
  const self=ctx.self;
  if(branch==='move')return offer.moveAddsCard?-2:Math.max(-8,...offer.moveDestinations.map(to=>destinationValue(ctx,target,to)));
  if(branch==='lock_movement') {
    // Don't spend on a player whose movement window is over, already locked,
    // or who already occupies our field and has no threatened advantage to deny.
    if(!offer.canStillMove||!target.locationId||target.locationId===self.locationId)return -6;
    if(battle(self.locationId)&&offer.moveDestinations.includes(self.locationId!)&&
       !battle(target.locationId)&&target.handCount>=2&&target.mana>=2)
      return 2.6 + targetThreat(ctx,target)*0.3;
    return -2;
  }
  if(branch==='free_play_reward') {
    if(ctx.advanced && ctx.input.humanOpponentIds?.includes(target.id)) return -5;
    // The choice and the victory belong to the recipient. Don't buy a chance
    // to let a direct rival strengthen this battle, or feed a point leader.
    if(!battle(target.locationId)||target.locationId===self.locationId||target.vp>self.vp+3||
       target.totalPower===undefined)return -5;
    const peers=othersAt(ctx,target.locationId!,target.id);
    const top=maxPublished(peers);
    return top!==undefined && target.totalPower>=top+3 ? 1.45 : -4;
  }
  if(branch==='seal_power_plus_four') {
    if(offer.powerRecipientId!==self.id||!battle(self.locationId)||self.totalPower===undefined)return -7;
    const top=maxPublished(ctx.rivals);
    return top!==undefined&&ctx.rivals.length>0&&self.totalPower<=top&&self.totalPower+4>=top?6:-5;
  }
  return -8;
}

function bestBranch(ctx:Context,offer:AiRulerSealOffer,allowed:readonly string[]) {
  return offer.options.filter(o=>allowed.includes(o)).map(option=>({option,value:branchValue(ctx,offer,option)}))
    .sort((a,b)=>b.value-a.value)[0];
}

export function evaluateRulerUse(ctx:Context,action:UseRulerSealBindingAction):Choice|undefined {
  if(ctx.novice)return;
  const facts=ctx.input.rulerSeals;
  const offer=facts?.offers.find(q=>q.bindingId===action.bindingId);
  if(!facts)return;
  const best=offer&&bestBranch(ctx,offer,offer.options);
  return {command:{type:'use_ruler_seal_binding',bindingId:action.bindingId},score:best?.value??-8,reasonCode:best&&best.value>0?'ruler.'+best.option:'ruler.hold'};
}

export function evaluateAlternateRulerUse(ctx:Context,action:ActivateAbilityAction):Choice|undefined {
  if(ctx.novice||!ctx.input.rulerSeals?.alternateUse.some(x=>x.cardInstanceId===action.cardInstanceId&&x.abilityId===action.abilityId))return;
  // Use the native direct binding, where both target and permitted effects can
  // be assessed before opening an irrevocable second menu.
  return {command:action,score:-10,reasonCode:'ruler.prefer-binding'};
}

export function evaluateRulerTarget(ctx:Context,action:ChooseTargetAction):Choice|undefined {
  if(ctx.novice)return;
  const p=ctx.input.rulerSeals?.pending;
  if(!p||p.decisionId!==action.decisionId)return;
  const offered=new Set(action.candidates);
  const players=(ids:readonly string[])=>ids.map(id=>ctx.input.view.players.find(t=>t.id===id))
    .filter((t):t is Player=>!!t);
  let selected: string[]|undefined;
  let label:string=p.kind;
  if(p.kind==='grant-pair') {
    const pair=[...p.pairs].filter(pair=>pair.every(id=>offered.has(id)))
      .map(ids=>({ids,value:players(ids).reduce((sum,target)=>sum+targetThreat(ctx,target),0)}))
      .sort((a,b)=>b.value-a.value)[0];
    if(pair)selected=[...pair.ids];
  } else if(p.kind==='temporary-grant'||p.kind==='reverse-grant') {
    const ranked=players(action.candidates).filter(t=>t.id!==ctx.self.id&&!t.effectDefeated)
      .map(t=>({id:t.id,score:targetThreat(ctx,t)})).sort((a,b)=>p.kind==='reverse-grant'?a.score-b.score:b.score-a.score);
    selected=ranked.length&&(action.min>0||ranked[0]!.score>=2)?[ranked[0]!.id]:[];
  } else if(p.kind==='options') {
    const best=bestBranch(ctx,p.offer,action.candidates);
    if(best){selected=[best.option];label=best.option;}
  } else if(p.kind==='destination') {
    const target=players([p.targetPlayerId])[0];
    if(target)selected=[...action.candidates].sort((a,b)=>destinationValue(ctx,target,b)-destinationValue(ctx,target,a)).slice(0,1);
  } else if(p.kind==='free-play') {
    const self=ctx.self;
    if(!battle(self.locationId)||self.effectDefeated) selected=[];
    else {
      const best=action.candidates.map(id=>ctx.cards.get(id))
        .filter((c):c is NonNullable<typeof c>=>!!c&&(c.controllerPlayerId??c.ownerPlayerId)===self.id&&c.zone==='hand'&&c.currentPower!=null)
        .map(c=>({id:c.instanceId,power:projectedAttackPower(ctx,c,self.locationId),cost:c.currentManaCost??0}))
        .sort((a,b)=>b.power-a.power || b.cost-a.cost)[0];
      const top=maxPublished(ctx.rivals);
      const useful=best&&best.power>0&&(self.totalPower===undefined||top===undefined||
        (self.totalPower<=top && self.totalPower+best.power>=top && ctx.rivals.length>0));
      selected=useful?[best.id]:[];
    }
  }
  if(!selected||selected.length<action.min||selected.length>action.max||!selected.every(id=>offered.has(id)))return;
  return {command:{type:'choose_target',decisionId:action.decisionId,selectedIds:selected},score:1,reasonCode:'ruler.'+label};
}
