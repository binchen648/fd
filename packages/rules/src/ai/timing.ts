import type { Context } from './context';
import { timingById } from './roster';

const field = (id?:string) => id === 'shinto' || id === 'miyama_town';

function unlimitedMana(ctx:Context):boolean {
  return ctx.self.tokens?.some(t=>t.id==='sakura.corrupted-grail.infinite-mana' && t.stacks>0) ?? false;
}

// Estimate a two-card exchange from this seat's own visible, affordable cards.
function humanDuel(ctx:Context, location:string, mana:number):number {
  const {self,input,opponents}=ctx;
  if (!ctx.advanced || !input.humanOpponentIds?.length || !field(location)) return 0;
  const crowd=opponents.filter(p=>p.locationId===location);
  if (crowd.length>2 || !crowd.some(p=>input.humanOpponentIds?.includes(p.id))) return 0;
  const cards=input.view.cards.filter(c=>(c.controllerPlayerId??c.ownerPlayerId)===self.id &&
    !c.faceDown && (c.zone==='hand'||c.zone==='skill') && c.currentManaCost!=null && c.currentManaCost<=mana);
  let best=0;
  for (const c of cards) {
    const id=c.definitionId??'';
    const tag=timingById[id];
    const power=c.currentPower??0;
    const skill=c.zone==='skill' || id.startsWith('master.') || id.startsWith('servant.');
    if (!skill) continue;
    // Count burst effects whose extra attacks or variable power are not on the printed face.
    const remaining=mana-c.currentManaCost!;
    const extra=id==='servant.iskandar.skill.sc-iskandar-np' || id==='servant.darius.skill.sc-darius-3' ? 10
      : id==='servant.okita.skill.sc-okita-2' ? 8 : 0;
    const variable=id==='servant.mordred.skill.sc-mordred-2' || id==='servant.tesla.skill.sc-tesla-2';
    if (!variable && power+extra<6 && !(power>=4 && (tag==='burst'||tag==='combo'))) continue;
    // Reserve the partner's cost before estimating mana conversion. Never spend it twice.
    const converted=(available:number)=>id==='servant.mordred.skill.sc-mordred-2'
      ? 2*Math.min(10,available) : id==='servant.tesla.skill.sc-tesla-2'?available:0;
    let support=c.requiredAdditionalPlay ? -Infinity : converted(remaining);
    for (const b of cards) {
      if (b===c || b.requiredAdditionalPlay || b.currentManaCost!>remaining) continue;
      support=Math.max(support,(b.currentPower??0)+converted(remaining-b.currentManaCost!));
    }
    best=Math.max(best,power+extra+support);
  }
  const base=self.locationId===location?self.totalPower??0:0;
  if (best<6 || base+best<Math.max(...crowd.map(p=>p.totalPower??0))) return 0;
  return crowd.length===1?8:2;
}

// Only score offered destinations. Leave elimination and final-round forecasts in control.
export function roundPlan(ctx:Context, location:string, deploying:boolean, cost:number):number {
  const {input,self,opponents}=ctx;
  const later=input.laterActionPlayerIds;
  if (!later || input.view.round===11) return 0;
  // At capacity there is no mana to bank. Let event and active territory payouts decide.
  if (deploying && self.mana>=self.manaCap && !opponents.some(p=>field(p.locationId))) return 0;
  const count=input.matchView.publicRouteFacts?.activePlayerIds.length ?? opponents.length+1;
  // The round-end cuts to four, three and two survivors take precedence.
  if ((input.view.round===8 && count>4) || (input.view.round===9 && count>3) ||
      (input.view.round===10 && count>2)) return 0;
  const early=later.length>=Math.ceil(count/2);
  const crowd=opponents.filter(p=>p.locationId===location);
  // The public chalice marker removes the need to bank mana, even at zero displayed mana.
  if (unlimitedMana(ctx)) return field(location) ? 8 : 0;
  const mana=self.mana-cost;
  const advantage=crowd.length>0 && crowd.every(p=>p.mana+3<=mana && !later.includes(p.id));
  const ready=mana>=Math.min(8,self.manaCap) || (mana>=6 && advantage);
  if (location==='magic_workshop') {
    if (!deploying && self.locationId!==location) return 0;
    return early || !ready ? 10 : 0;
  }
  if (!field(location)) return 0;
  if (self.masterCardId==='master.sion' && crowd.length>=2) return 10+(ready && !early?humanDuel(ctx,location,mana):0);
  if (early && mana>=4) {
    const slots=input.view.terrainSlots?.[location];
    const slot=slots?.occupants.indexOf(deploying?null:self.id) ?? -1;
    const terrain=(slots?.bonuses[slot]??0)>0;
    const specialist=input.view.cards.some(c=>{
      if (c.zone!=='skill' || c.faceDown || (c.controllerPlayerId??c.ownerPlayerId)!==self.id ||
          (c.currentManaCost??0)>mana) return false;
      const tag=timingById[c.definitionId??''];
      if (tag==='terrain' && terrain) return true;
      if (tag==='entry' || tag==='tax') return true;
      return (tag==='lock' || tag==='engine' || tag==='drain') && (deploying || crowd.some(p=>later.includes(p.id)));
    });
    if (specialist) return 12;
  }
  if (!ready || (early && !advantage)) return 0;
  return (advantage?13:8)+humanDuel(ctx,location,mana);
}

export function positionBias(ctx:Context, location:string, deploying:boolean, routeScored=false):number {
  const {self,opponents,input,climax}=ctx;
  const master=self.masterCardId;
  const servant=self.servantPackage?.id ?? input.ownServant?.id;
  const crowd=opponents.filter(p=>p.locationId===location);
  const n=crowd.length;
  const low=self.mana<2 && !climax && !unlimitedMana(ctx);
  const owned=input.view.cards.filter(c=>c.zone==='skill' && !c.faceDown &&
    (c.controllerPlayerId??c.ownerPlayerId)===self.id);
  const has=(key:string)=>owned.some(c=>c.definitionId===key);
  if (location==='recon' && has('master.akasha.skill.s3')) return 1;
  if (location==='magic_workshop') {
    if (!deploying) return 0;
    const specialist=['master.caules','master.caules-yggdmillennia','master.dan'].includes(master)
      || servant==='servant.corday' || master==='master.chaos'
      || (master==='master.zouken' && self.manaCap-self.mana>=3);
    // MatchSession verifies the active trigger. A card in the skill zone alone earns nothing.
    const territory=routeScored?0:2*(input.workshopTerritorySources??0);
    if (unlimitedMana(ctx)) return territory-6;
    return territory+(low?3:0)+(specialist && !climax && self.mana<7?1.6:0);
  }
  if (!field(location)) return 0;
  if (low && master==='master.sion' && n>=2) return 8+n;
  if (low && deploying) return 0;
  const slots=input.view.terrainSlots?.[location];
  const terrain=deploying && slots ? slots.bonuses[slots.occupants.indexOf(null)] ?? 0 : 0;
  let score=0;
  if (master==='master.bazett' && has('master.bazett.skill.s1d') && n===1 && crowd.some(p=>p.mana<self.mana)) score+=1.5;
  if (master==='master.caren' && n && self.mana>0) score+=1;
  if (master==='master.kayneth' && n===1 && crowd.some(p=>p.vp<self.vp)) score+=1;
  if (master==='master.fujino' && !climax && self.handCount<2) score-=1;
  if (master==='master.shinji' && location==='miyama_town' && self.mana<self.manaCap) score+=1.5;
  if (master==='master.akiha') score+=Math.min(2,crowd.filter(p=>p.mana>=6).length);
  if (master==='master.sieg' && (self.commandSpells??3)<3) score+=Math.min(2,crowd.filter(p=>p.mana>=4).length);
  if (master==='master.fiore' && crowd.some(p=>p.vp<self.vp)) score-=1.5;
  if (master==='master.dan' && !deploying && self.locationId!==location && n===2) score-=2;
  if (master==='master.sion' || master==='master.taiga' || master==='master.gatou') score+=Math.min(3,n)*1.2;
  if (master==='master.araya' && terrain>0) score+=1;
  if (master==='master.darnic' && slots) score+=Math.min(2,slots.occupants.filter(x=>!x).length);
  if (servant==='servant.hijikata' && location!==self.locationId &&
      crowd.some(p=>p.vp<self.vp && opponents.every(o=>o===p || o.vp>p.vp))) score-=3;
  // Derive preferences from available own skills, never unrevealed enemy packages.
  const tags=new Set(owned.map(c=>timingById[c.definitionId??'']));
  if (master==='master.alice' && terrain>0 && has('master.alice.skill.ascension')) score+=1;
  if (terrain>0 && (tags.has('terrain') || tags.has('drain'))) score+=Math.min(3,terrain);
  if (tags.has('duel') && n===1) score+=1.5;
  if (tags.has('empty') && !n) score+=1.5;
  if (tags.has('crowd') || tags.has('engine')) score+=Math.min(2,n)*0.9;
  if ((tags.has('tax') || tags.has('lock')) && n) score+=0.8;
  if (input.laterActionPlayerIds && n && crowd.every(p=>!input.laterActionPlayerIds!.includes(p.id)) &&
      self.mana>=Math.max(...crowd.map(p=>p.mana))+3 && tags.has('burst')) score+=1;
  return score*(climax?0.25:1);
}

export function burstBias(ctx:Context,id:string):number {
  const {self,input,rivals,climax}=ctx;
  const card=ctx.cards.get(id);
  const tag=timingById[card?.definitionId??''];
  if (self.locationId==='magic_workshop') return card?.zone==='skill'?-18:-12;
  if (!field(self.locationId) || (!tag && card?.zone!=='skill')) return 0;
  const later=input.laterActionPlayerIds;
  if (!later) return 0;
  const slots=input.view.terrainSlots?.[self.locationId!];
  const terrain=slots?.occupants.some((p,i)=>p===self.id && (slots.bonuses[i]??0)>0);
  const early=rivals.some(p=>later.includes(p.id));
  const rich=rivals.length>0 && self.mana>=Math.max(...rivals.map(p=>p.mana))+3;
  if (tag==='entry' && later.length) return 2;
  if (tag==='entry' && !rivals.length) return -2;
  if (tag==='initiative') return 2; // The engine checks any first-half requirement.
  if (tag==='empty') return rivals.length?-2:3;
  if (tag==='workshop') return self.mana>=8?0:-2;
  if (tag==='trigger' || tag==='move') return 0;
  if (tag==='setup') return 0.5;
  if (!rivals.length) return -2;
  if (tag==='terrain' && terrain) return 2;
  if (tag==='drain' && (terrain || (early && rivals.some(p=>p.mana>0)))) return 2;
  if (tag==='lock' || tag==='tax') return early?3:0;
  if (tag==='engine') return early && rivals.some(p=>later.includes(p.id) && p.mana>=2)?3:-2;
  if (tag==='duel') return rivals.length===1?2:-2;
  if (tag==='crowd' && rivals.length>=2) return early?0.5:2;
  if (tag==='allIn' && (ctx.gap<0 || early) && !climax) return -7;
  if (early) return climax?-1:tag==='gift' || tag==='counter' || tag==='conceal'?-6:-5;
  if (ctx.gap<0) return 0;
  if (tag==='combo' && self.handCount===0) return 0;
  const duel=tag==='burst' || tag==='combo' || tag==='allIn' || (card?.currentPower??0)>=6;
  const bonus=duel && !climax && self.mana>=6 && humanDuel(ctx,self.locationId!,self.mana)>0 ? 1.5 : 0;
  return (rich?3:1)+bonus;
}
