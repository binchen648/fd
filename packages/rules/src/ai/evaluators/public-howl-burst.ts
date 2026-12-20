import type { Choice, Context } from '../context';

const eaId='servant.gil.skill.sc-gil-np';
const gainMana='command-spell.gain-mana';

/** Pilot only the fixed-price original EA in a clearly priced late-seat battle. */
export function preferPublicHowlBurst(ctx: Context): Choice | undefined {
  const {input,self,rivals,cards}=ctx;
  const {view,matchView,publicHowl:howl,ownCardFacts:facts}=input;
  const loc=self.locationId;
  const crowded=rivals.length>1;
  const rival=crowded
    ? rivals.find(p=>howl?.doubled.some(id=>cards.get(id)?.controllerPlayerId===p.id))
    : rivals[0];
  if(!howl || !facts || !rival || rivals.length>3 || ctx.novice || view.round>7 ||
      self.effectDefeated || self.totalPower!==undefined || rival.effectDefeated ||
      view.phase!=='action' || view.pendingDecision || view.responseWindow || view.extraPlayerPresences?.length ||
      input.laterActionPlayerIds?.length!==0 || matchView.priorityPlayerId!==self.id ||
      (loc!=='miyama_town'&&loc!=='shinto') || howl.locationId!==loc ||
      view.actionTurn?.regularPlay!=='pending'||view.actionTurn.movement==='pending' ||
      view.playSummary?.attackAllowance!==2 || view.playSummary.attacksDeclaredThisRound ||
      view.playSummary.attackAreaOccupancy || !howl.doubled.length) return;
  const pool=matchView.publicRouteFacts?.locations[loc];
  if(!pool||pool.eventVpIncomplete||pool.publicCardPower?.length||
     matchView.currentSituation?.effects.some(e=>e.kind==='power'&&e.status==='active')) return;
  // Use only an already affordable play in a crowded field; no speculative refill.
  if(crowded ? (!Number.isSafeInteger(self.mana)||self.mana<9||
      pool.eventVp+(pool.competitionVp??0)<5) : pool.eventVp<6)return;
  const battle=view.battlePowerBreakdownsByPlayer?.[rival.id];
  if(!battle||battle.effectivePower!==rival.totalPower||battle.modifiers.some(m=>m.source!=='location')) return;
  const ids=new Set(howl.doubled);
  if(ids.size!==howl.doubled.length)return;
  let high=0, rivalLoss=0;
  for(const id of ids){
    const c=cards.get(id);
    if(!c?.publiclyVisible||c.faceDown||c.temporaryAttack||c.zone!=='attack_area'||c.ownerPlayerId!==rival.id||
        c.controllerPlayerId!==rival.id||!c.definitionId) return;
    const n=rival.servantPackage?.skillCards.find(k=>k.id===c.definitionId)?.cardFace.basePower;
    if(typeof n!=='number'||!Number.isSafeInteger(n)||n<=0||(high&&n!==high)||c.currentPower!==n*2)return;
    high=n;rivalLoss+=n;
  }
  if(battle.basePower!==rivalLoss*2 || view.cards.some(c=>c.zone==='attack_area'&&c.controllerPlayerId===rival.id&&
      !ids.has(c.instanceId)&&(!c.publiclyVisible||c.faceDown||c.temporaryAttack||c.currentPower!==0||
        c.definitionId!=='master.maiya.deck.support-shot')))return;
  const own=view.cards.filter(c=>c.ownerPlayerId===self.id&&c.controllerPlayerId===self.id&&!c.faceDown&&!c.temporaryAttack);
  const ea=own.find(c=>c.zone==='skill'&&c.definitionId===eaId&&!c.requiredAdditionalPlay);
  if(!ea||ea.currentManaCost!==9||ea.currentPower!==15||facts[ea.instanceId]?.printedBasePower!==15||high>=15) return;
  const staged=view.stagedAttacks?.find(s=>s.playerId===self.id)?.cards??[];
  if(staged.length>1 || staged.some(s=>s.cardInstanceId!==ea.instanceId||s.faceDown||s.slotKind==='additional'))return;
  const p=(id:string)=>view.legalActions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===id&&
     !a.faceDown&&!a.declaredAttribute&&(!('slotKind' in a)||a.slotKind!=='additional'));
  const slots=view.terrainSlots?.[loc], terrain=slots?.bonuses[slots.occupants.indexOf(self.id)]??0;
  if(battle.effectivePower<=15+high+terrain+2*(self.commandSpells??0))return;
  if(crowded){
    const firstAfter=battle.effectivePower-rivalLoss;
    for(const p of rivals){
      if(p.id===rival.id)continue;
      const line=view.battlePowerBreakdownsByPlayer?.[p.id];
      const attacks=view.cards.filter(c=>c.zone==='attack_area'&&c.controllerPlayerId===p.id);
      if(!line||line.effectivePower!==p.totalPower||!Number.isSafeInteger(line.effectivePower)||
         line.effectivePower>=firstAfter||line.modifiers.some(m=>m.source!=='location')||
         !attacks.length||attacks.some(c=>!c.publiclyVisible||c.faceDown||c.temporaryAttack||!c.definitionId||
           c.ownerPlayerId!==p.id||c.currentPower==null||!Number.isSafeInteger(c.currentPower)||
           c.currentPower<0||c.currentPower>=high)||
         attacks.reduce((sum,c)=>sum+c.currentPower!,0)!==line.basePower)return;
    }
  }
  const free=own.filter(c=>c.zone==='hand'&&!c.requiredAdditionalPlay&&c.currentManaCost===0&&
    c.currentPower!=null&&c.currentPower>=2&&c.currentPower<=5&&facts[c.instanceId]?.basic&&
    c.currentPower===facts[c.instanceId]?.printedBasePower&&
    facts[c.instanceId]!.attributes.some(a=>['力量','迅捷','敏捷','魔术'].includes(a))&&p(c.instanceId))
    .sort((a,b)=>a.currentPower!-b.currentPower!)
    .find(c=>30+c.currentPower!+terrain>battle.effectivePower-rivalLoss);
  if(!free)return;
  if(self.mana>=9){
    const command=p(staged.length?free.instanceId:ea.instanceId);
    if(command?.type==='stage_attack_card')return {command,score:150,reasonCode:'battle.print-cutover'};
    return;
  }
  // The balance is not a grant quote. Restrict prediction to unspent, ordinary R1
  // Waver and never repeat; after the actual command, read the real legal offers.
  if(staged.length||view.round!==1||self.masterCardId!=='master.waver'||self.commandSpells!==3||
     !Number.isSafeInteger(self.mana)||!Number.isSafeInteger(self.manaCap)||
     Math.min(self.mana+4,self.manaCap)<9||!matchView.logs?.length||
     self.tokens?.some(t=>t.tone==='debuff'||['aura.skadi.forbid_mana','aura.sitonai.forbid_mana','aura.hassanser.workshop_forbid'].includes(t.id))||
     matchView.logs.some(l=>l.round===view.round&&l.phase==='action'&&l.type==='dispatch_ok'&&
       Array.isArray(l.payload?.events)&&l.payload.events.some(e=>e?.type==='command_seals_adjusted'&&e.playerId===self.id&&
         e.abilityId===gainMana&&e.delta===-1))||
     !view.playDiagnostics?.some(d=>d.cardInstanceId===ea.instanceId&&!d.faceDown&&d.playKind==='attack'&&
       d.destinationZone==='attack_area'&&(d.reasonCode==='skill_zone_mana_at_least'||d.reasonCode==='insufficient_mana'))) return;
  const command=view.legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===gainMana&&!a.variableCosts?.length&&
    own.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='skill'&&c.definitionId==='master.waver.command-spell'));
  if(command?.type==='activate_ability') return {command,score:150,reasonCode:'resource.print-cutover'};
}
