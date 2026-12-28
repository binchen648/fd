import type { ChooseTargetAction } from '../../ability/types';
import type { Choice, Context } from '../context';

// Only score the intersection offered by this pending window. The runtime
// remains responsible for play provenance, payments and execution.
export function servantTarget(ctx: Context, action: ChooseTargetAction): Choice | undefined {
  const {input,self,cards}=ctx;
  const pending=input.view.pendingDecision;
  if (ctx.novice || !pending || pending.id!==action.decisionId || pending.playBudget) return;
  const min=Math.max(action.min,pending.min);
  const max=Math.min(action.max,pending.max);
  const ids=[...new Set(action.candidates)].filter(id=>pending.candidates.includes(id));
  const choose=(selectedIds:string[]):Choice|undefined=>{
    if (selectedIds.length<min || selectedIds.length>max) return;
    return {command:{type:'choose_target',decisionId:action.decisionId,selectedIds},score:1,reasonCode:'target.servant'};
  };
  if (!ids.length || max<1 || min>max) return;
  const ability=pending.abilityId;
  if (ability==='sc-kintoki-3.golden-eater' && min===0 && max===1) {
    const field=self.locationId==='shinto'||self.locationId==='miyama_town';
    return choose(field && self.mana>=7 ? ids.slice(0,1) : []);
  }
  const own=ids.filter(id=>{
    const c=cards.get(id);
    return c && (c.controllerPlayerId??c.ownerPlayerId)===self.id;
  });
  if (ability==='sc-billy-3.quick-draw' && max===1) {
    const agility=own.find(id=>{
      const fact=input.ownCardFacts?.[id];
      return cards.get(id)?.zone==='hand' && fact?.basic && fact.attributes.some(a=>a==='迅捷'||a==='敏捷');
    });
    return agility ? choose([agility]) : undefined;
  }
  if ((ability==='sc-musashi-six-wheels.wind'||ability==='sc-atalanta-2.copy') && max===1) {
    const ranked=own.flatMap(id=>{
      const card=cards.get(id)!;
      if (card.zone!=='attack_area'||card.temporaryAttack||card.faceDown) return [];
      const steps=card.powerBreakdown??[];
      const base=ability==='sc-musashi-six-wheels.wind' ? 1 : steps.find(s=>s.stage==='base')?.after;
      if (base===undefined) return [];
      // Estimate only public environment bonuses. Source-only modifiers do not transfer.
      const bonus=steps.reduce((sum,s)=>sum+(['event','situation'].includes(s.stage)?s.after-s.before:0),0);
      return [{id,power:base+bonus}];
    }).sort((a,b)=>b.power-a.power);
    return ranked.length ? choose([ranked[0]!.id]) : undefined;
  }
  if (ability!=='servant.muramasa.skill.sc-muramasa-2.tameshigiri'||min!==0||
      ctx.rivals.length===0 || self.totalPower===undefined || ctx.rivals.some(r=>r.totalPower===undefined) ||
      input.view.extraPlayerPresences?.length || self.effectDefeated) return;
  if (ctx.gap<0) return choose([]);
  const hand=own.map(id=>({id,power:input.ownCardFacts?.[id]?.printedBasePower??0}))
    .filter(c=>cards.get(c.id)?.zone==='hand' && c.power>0);
  if (hand.length>24) return;
  let best:string[]=[];
  let cost=Infinity;
  function visit(start:number,picks:string[],sum:number) {
    if (sum>ctx.gap) {
      if (!best.length || picks.length<best.length || (picks.length===best.length && sum<cost)) {
        best=picks; cost=sum;
      }
      return;
    }
    if (picks.length>=Math.min(max,3)) return;
    for(let i=start;i<hand.length;i++) visit(i+1,[...picks,hand[i]!.id],sum+hand[i]!.power);
  }
  visit(0,[],0);
  return choose(best);
}

export function preferFreeWinModifier(ctx: Context, action: import('../../ability/types').ActivateAbilityAction): Choice | undefined {
  if (ctx.novice || ctx.input.view.phase!=='battle' || !ctx.rivals.length || ctx.self.effectDefeated ||
      action.abilityId!=='servant.hassan.skill.sc-hassan-np.double-win-vp'||action.variableCosts?.length) return;
  const card=ctx.cards.get(action.cardInstanceId);
  if (card?.definitionId!=='servant.hassan.skill.sc-hassan-np'||(card.controllerPlayerId??card.ownerPlayerId)!==ctx.self.id) return;
  return {command:action,score:5,reasonCode:'battle.free-win-modifier'};
}
