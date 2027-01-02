import type {MatchClientState, ProjectedVisualEvent} from '@fd/rules/match-session';
import type {Beat, Labels} from './phase-beats';
import type {UnifiedVfxEvent} from './vfx/VfxDispatcher';
import type {F06CRuleVfxPulse} from './f06c/f06c-rule-vfx';

export interface PresentationEffect {
  event?: UnifiedVfxEvent;
  pulse?: F06CRuleVfxPulse;
  reward?: {place:string;id:string;amount:number};
  /** A sequence/source published by the server, not inferred from time. */
  source?: ProjectedVisualEvent;
  receiptId?: string;
  notice?: {slot:'vp'|'shield'|'defeat';text:string};
}
export type PresentedResourceCues = Partial<Record<'MANA'|'VP', {id:string; trend:'up'|'down'|'mixed'}>>;

/** Decoration for this beat only. Account balances and command eligibility still read the latest projection. */
export function presentedResourceCues(effects:readonly PresentationEffect[], playerId:string):PresentedResourceCues {
  const cues:PresentedResourceCues={};
  for(const {event} of effects){
    if(event?.kind!=='resource_delta'||event.playerId!==playerId||event.resource==='POWER'||event.prevValue===event.nextValue)continue;
    const trend=event.nextValue>event.prevValue?'up':'down';
    const prior=cues[event.resource];
    cues[event.resource]={id:prior?prior.id+'|'+event.eventId:event.eventId,
      trend:prior&&prior.trend!==trend?'mixed':trend};
  }
  return cues;
}
export interface PresentationFrame {
  match: MatchClientState;
  effects: readonly PresentationEffect[];
}
export interface PresentationBeat extends Beat {
  effects: readonly PresentationEffect[];
}

const ordinary = (beat: Beat) => beat.kind === 'action';
const compressible = (beat: Beat) => ordinary(beat) && beat.mergeable===true;
const priority = (beat: Beat) => ['winner','award','phase','power','event','flip','situation'].includes(beat.kind);
const length = (beat: Beat) => beat.personalImpact ? 3000 : beat.kind === 'winner' ? 2800 : beat.kind === 'award' ? 2500
  : ordinary(beat) ? 1500 : beat.ms;

function playerOf(effect: PresentationEffect) {
  const event=effect.event;
  return effect.source?.actorPlayerId ?? (event && 'playerId' in event ? event.playerId : undefined);
}

function labelFor(effect: PresentationEffect, labels: Labels) {
  const e=effect.event; const source=effect.source;
  if(effect.notice)return effect.notice.text;
  if(source?.kind==='master_ascension_used')return '升华发动';
  if(!e&&source?.kind==='chain_node_updated')return '效果结算';
  if(e?.kind==='resource_delta'){
    const p=labels.players.get(e.playerId) ?? '玩家';
    const delta=e.nextValue-e.prevValue;
    return p+' '+({MANA:'魔力',VP:'战果',POWER:'威力'} as Record<string,string>)[e.resource]+' '+(delta>0?'+':'')+delta;
  }
  if(e?.kind==='card_play_confirm') return (labels.players.get(source?.actorPlayerId ?? '') ?? '玩家')+
    (source?.cardName && source.visibility!=='owner_only' ? ' 打出《'+source.cardName+'》' : ' 完成出牌');
  if(e?.kind==='skill_activate'||e?.kind==='skill_effect_feedback')return '能力效果生效';
  if(e?.kind==='command_spell')return e.effectLabel;
  if(e?.kind==='true_name_reveal')return (e.playerName??'玩家')+' 解放真名';
  if(effect.pulse?.kind==='battle_victory_crown')return '战斗胜出';
  return '';
}

/** Only stable receipt/visual/card references may link a specific narration to a cue. */
export function composePresentation(beats: readonly Beat[], effects: readonly PresentationEffect[], labels: Labels): PresentationBeat[]{
  const rows:PresentationBeat[]=[];
  // Group rows that the server actually put in the same receipt before linking
  // effects. A repeated numeric value or neighboring position is not proof.
  for(const beat of beats){
    const prior=rows[rows.length-1];
    if(prior && !prior.personalImpact && !beat.personalImpact && beat.receiptId && prior.receiptId===beat.receiptId && ordinary(prior) && ordinary(beat)){
      rows[rows.length-1]={...prior,text:[prior.text,beat.text].filter(Boolean).join(' · '),
        flows:[...(prior.flows??[]),...(beat.flows??[])],
        mergeable:prior.mergeable===true&&beat.mergeable===true,
        sourceCardIds:[...new Set([...(prior.sourceCardIds??[]),prior.sourceCardId,beat.sourceCardId].flatMap(id=>id?[id]:[]))],
        nodes:[...new Set([...(prior.nodes??[]),...(beat.nodes??[])])],
      };
    }else rows.push({...beat,ms:length(beat),effects:[]});
  }
  const standalone:PresentationBeat[]=[];
  const standaloneBySource=new Map<string,PresentationBeat>();
  for (const effect of effects){
    const visual=effect.source;
    const e=effect.event;
    // A snapshot diff is decorative. Only replace it with a complete receipt trail.
    if(!visual && !effect.receiptId && e?.kind==='resource_delta' && e.resource!=='POWER'
      && e.eventId.includes(':'+e.resource.toLowerCase()+'-diff:')){
      const trail=beats.flatMap(b=>b.flows??[]).filter(f=>f.player===e.playerId && f.resource===e.resource.toLowerCase());
      // Ability receipts have signed deltas only. Reconcile the entire frame
      // against both snapshot endpoints, never pair individual effects by amount.
      let balance=e.prevValue;
      const covered=trail.every(f=>{
        if(f.before!==undefined && f.before!==balance)return false;
        balance+=f.amount;
        return f.after===undefined || f.after===balance;
      });
      if(trail.length && covered && balance===e.nextValue)continue;
    }
    const matches=rows.filter(b=>{
      if(effect.receiptId)return b.receiptId===effect.receiptId;
      if(visual && b.visualSeq===visual.seq)return true;
      if(visual?.nodeId && b.nodes?.includes(visual.nodeId))return true;
      if(effect.pulse?.kind==='battle_victory_crown')return b.kind==='winner'&&b.place===effect.pulse.locationId;
      if(effect.pulse?.kind==='situation_event_flip')return b.kind==='situation';
      return visual?.kind==='card_played' && !!visual.cardInstanceId && (b.sourceCardIds?.includes(visual.cardInstanceId)||b.sourceCardId===visual.cardInstanceId) &&
        b.player===visual.actorPlayerId && b.title==='出牌';
    });
    if(effect.reward && matches.length>1){
      const payout=matches.find(b=>b.kind==='award'&&b.place===effect.reward?.place);
      if(payout){payout.effects=[...payout.effects,effect];continue;}
    }
    if(matches.length===1){
      const match=matches[0]!;
      match.effects=[...match.effects,effect];
      // A true resource change is never superseded by a later similar action.
      if(effect.event?.kind==='resource_delta'||effect.source?.kind==='chain_node_updated')match.mergeable=false;
      continue;
    }
    const text=labelFor(effect,labels);
    const id=visual?.eventId??effect.event?.eventId??effect.pulse?.id;
    if(!id)continue;
    const sameSource=visual && standaloneBySource.get(visual.eventId);
    if(sameSource){
      sameSource.effects=[...sameSource.effects,effect];
      if(effect.notice || !sameSource.text)sameSource.text=text;
      continue;
    }
    const standaloneBeat:PresentationBeat={kind:'action',id:'fx:'+id,title:'',text,ms:1500,
      player:playerOf(effect),effects:[effect]};
    if(visual)standaloneBySource.set(visual.eventId,standaloneBeat);
    standalone.push(standaloneBeat);
  }
  // Missing lineage must not be presented as a consequence of a specific play.
  // Put authorized orphan cues before the phase/winner presentation, without inventing a cause.
  const nextPhase=rows.findIndex(priority);
  rows.splice(nextPhase<0?rows.length:nextPhase,0,...standalone);
  return rows;
}

const MAX_PENDING_ORDINARY=4;
export function appendPresentation(queue: readonly PresentationBeat[], next: readonly PresentationBeat[],
  aiPlayers: readonly string[]): PresentationBeat[] {
  const out=[...queue];
  const isAi=(b:PresentationBeat)=>compressible(b) && !!b.player && aiPlayers.includes(b.player);
  const frozenHead=out.length>0;
  for(const item of next){
    const tail=out[out.length-1];
    const pendingOrdinary=out.slice(frozenHead?1:0).filter(compressible).length;
    if(tail && (!frozenHead||out.length>1) && compressible(item) && compressible(tail) &&
      ((isAi(tail)&&isAi(item))||pendingOrdinary>=MAX_PENDING_ORDINARY)){
      const n=(tail.mergedCount??1)+(item.mergedCount??1);
      const ai=isAi(tail)&&isAi(item);
      // Keep the latest visible action/cues; history and scores remain unchanged.
      out[out.length-1]={...tail,title:(ai?'AI 连续行动':'连续行动')+' · '+n+' 拍',text:item.text,
        effects:item.effects,mergedCount:n};
    }else out.push(item);
  }
  return out;
}
