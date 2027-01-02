import {resolveCardImageUrl} from '../../state/fd-asset-registry';
import type {MatchClientState,MatchSessionLogEntry as Receipt} from '@fd/rules/match-session';
import type {F06ATraceableLogEntry as Row} from './f06a/f06a-types';
import {journalAwardRows,journalBattle,journalSpeech,publicBoardEvent,replacedAutomaticReceipts,situationEffects} from './f06a/journal-receipts';

export interface Labels {
  viewerPlayerId?:string;
  players:ReadonlyMap<string,string>;
  locations:ReadonlyMap<string,string>;
}
export interface ResourceFlow {
  player:string; label:string; amount:number; resource:'mana'|'vp';
  before?:number; after?:number; place?:string;
}
function resourceFlows(row:Row, place=row.locationId):ResourceFlow[] {
  const change=row.resourceChange;
  if(!change||!row.actorPlayerId||row.actorPlayerId==='board'||row.privateOnly||row.silent)return [];
  const {resource,before,after,scoreId}=change;
  const label=place && scoreId ? new Map([
    [place+'.vp','胜利'],[place+'.competition','竞争'],[place+'.location','地点'],
    [place+'.adjustment','战果修正'],['recon.scout','侦察'],
  ]).get(scoreId) : undefined;
  return [{player:row.actorPlayerId,resource,before,after,amount:after-before,label:label??change.label,place}];
}
export interface Beat {
  round?:number;
  comparisons?:{player:string;value:string}[];
  flows?:ResourceFlow[];
  id:string;
  kind:'deploy'|'action'|'situation'|'effects'|'event'|'flip'|'phase'|'power'|'winner'|'award';
  title:string;
  text:string;
  place?:string;
  player?:string;
  art?:string;
  winnerPlayers?:string[];
  activation?:boolean;
  mergeable?:boolean;
  personalImpact?:boolean;
  ms:number;
  receiptId?:string;
  sourceCardId?:string;
  sourceCardIds?:readonly string[];
  visualSeq?:number;
  nodes?:readonly string[];
  mergedCount?:number;
}
export function readBeats(match:MatchClientState, logs:readonly Receipt[], labels:Labels, rows:readonly Row[]=[]):Beat[] {
  const beats:Beat[]=[];
  const visibleLogs=new Map(match.logs.map(log=>[log.id,log]));
  const legacyAwardLocation=(log: Receipt) => log.type==='recon_reward_scored' ? 'recon' :
    log.type==='battle_scored' && typeof log.payload?.battlefieldId==='string' ? log.payload.battlefieldId : undefined;
  const settlementLocations=new Map<string,string>();
  for (const log of logs) {
    if (log.type!=='automatic_settlement' || !Array.isArray(log.payload?.automaticFacts) ||
        !Array.isArray(log.payload?.replacesLogIds) || !log.payload.replacesLogIds.length) continue;
    const linked=log.payload.replacesLogIds.map(id=>{
      const old=typeof id==='string' ? visibleLogs.get(id) : undefined;
      return old?.round===log.round ? legacyAwardLocation(old) : undefined;
    });
    const field=linked[0];
    if (field && labels.locations.has(field) && linked.every(place=>place===field)) settlementLocations.set(log.id,field);
  }
  const replaced=replacedAutomaticReceipts(logs);
  const awardLocation=(log:Receipt)=>settlementLocations.get(log.id)??legacyAwardLocation(log);
  // A single projection commits all results before all awards. Group only a
  // contiguous, same-round settlement batch, never across an intervening action.
  const ordered:Receipt[]=[];
  for(let i=0;i<logs.length;){
    const first=logs[i];
    if(first.type!=='battle_resolved'){ordered.push(first);i++;continue}
    const results:Receipt[]=[], awards:Receipt[]=[];
    while(logs[i]?.round===first.round&&logs[i].type==='battle_resolved')results.push(logs[i++]);
    while(logs[i]?.round===first.round&&awardLocation(logs[i])&&awardLocation(logs[i])!=='recon')awards.push(logs[i++]);
    for(const result of results){
      ordered.push(result);
      const field=result.payload?.battlefieldId;
      if (typeof field==='string') {
        for (let j=0; j<awards.length;) {
          if (awardLocation(awards[j])===field) ordered.push(...awards.splice(j,1)); else j++;
        }
      }
    }
    ordered.push(...awards);
  }
  const automaticByReceipt=new Map<string,Row[]>();
  for (const row of rows) {
    if (!row.receiptId || row.privateOnly || row.silent || !row.type.startsWith('automatic_')) continue;
    const group=automaticByReceipt.get(row.receiptId) ?? [];
    group.push(row);
    automaticByReceipt.set(row.receiptId,group);
  }
  for (const log of ordered) {
    if(log.type!=='automatic_settlement' && replaced.has(log.id))continue;
    const p=log.payload??{};
    const loc=typeof p.locationId==='string' ? labels.locations.get(p.locationId) : undefined;
    const who=typeof p.playerId==='string' ? labels.players.get(p.playerId) : undefined;
    const add=(kind:Beat['kind'],title:string,text:string,extra:Partial<Beat>={})=>{
      beats.push({round:log.round,ms:kind==='deploy'?900:1500,receiptId:log.id,id:log.id+':'+kind,kind,title,text,...extra});
    };
    const hasAutomatic=Array.isArray(p.automaticFacts);
    if(hasAutomatic && log.type!=='situation_applied'){
      const entries=automaticByReceipt.get(log.id) ?? [];
      const field=settlementLocations.get(log.id);
      const awarded=field ? entries.filter(row=>row.award!==undefined && row.actorPlayerId && row.actorLabel) : [];
      const net=new Map<string,{label:string;amount:number;sources:Set<string>}>();
      for (const row of awarded) {
        const id=row.actorPlayerId!, entry=net.get(id)??{label:row.actorLabel!,amount:0,sources:new Set<string>()};
        entry.amount+=row.award!;
        if (row.abilityLabel) entry.sources.add(row.abilityLabel);
        net.set(id,entry);
      }
      if (net.size) add('award',labels.locations.get(field!)+' · 战果结算',[...net.values()].map(entry=>
        entry.label+' '+(entry.sources.size ? [...entry.sources].join('、')+' · ' : '')+
        (entry.amount===0 ? '战果净变动 0' : '战果 '+(entry.amount>0?'+':'')+entry.amount)).join('　/　'),
        {place:field,personalImpact:!!labels.viewerPlayerId && net.has(labels.viewerPlayerId),
          flows:awarded.flatMap(row=>resourceFlows(row,field)),player:net.size===1 ? awarded[0].actorPlayerId : undefined});
      for(const row of entries){
        if (field && row.award!==undefined && row.actorPlayerId && row.actorLabel) continue;
        const personal=!!labels.viewerPlayerId && !!row.effectControllerId && row.effectControllerId!==labels.viewerPlayerId &&
          !!row.impactIds?.includes(labels.viewerPlayerId);
        add(row.award!==undefined?'award':row.type==='automatic_deployment'?'deploy':'action',
          personal?'你受到影响':row.award!==undefined?'战果结算':'自动结算',journalSpeech([row]),{
          personalImpact:personal,
          id:row.id+':automatic',flows:resourceFlows(row),player:row.actorPlayerId,place:row.locationId,
        });
      }
      if(log.type!=='dispatch_ok')continue;
    }
    if(log.type==='player_deployed' && loc && who){
      add('deploy','部署',who+' 进驻 '+loc,{place:String(p.locationId),player:String(p.playerId)});
    }
    if(log.type==='dispatch_ok'||log.type==='deployment_bid_paid'||log.type==='nitocris_event_buried'||log.type==='public_board_change'){
      // The journal has already checked authority, source privacy and recipients.
      for(const row of rows){
        if(row.receiptId!==log.id || row.silent || row.type.startsWith('automatic_'))continue;
        if(row.privateOnly){
          // Only purpose-built safe copies reach this seat. Never narrate private journal text.
          if(labels.viewerPlayerId && row.personalNotice?.recipient===labels.viewerPlayerId)
            add('action','仅你可见',row.personalNotice.text,{id:row.id+':personal',personalImpact:true,
              player:labels.viewerPlayerId,mergeable:false,ms:3000});
          continue;
        }
        const personal=!!labels.viewerPlayerId && row.actorPlayerId!==labels.viewerPlayerId &&
          !!row.impactIds?.includes(labels.viewerPlayerId);
        const title=personal?'你受到影响':row.type==='player_moved'?'移动':row.type==='deployment_bid_paid'?'竞价':
          row.type.startsWith('play_')?'出牌':row.type==='ability_resolution'?'结算':'能力';
        const summary=personal && labels.viewerPlayerId
          ? row.impactBySeat?.[labels.viewerPlayerId] ?? row.impactSummary : undefined;
        add('action',title,summary ?? journalSpeech([row]),{id:row.id+':action',flows:row.abilityChanges,player:row.actorPlayerId,
          activation:['ability_activation','ability_event','passive_triggered'].includes(row.type),
          personalImpact:personal,mergeable:!personal && (row.presentationOnly || ['play_public','play_hidden'].includes(row.type)),
          sourceCardId:row.sourceCardId??row.sourceCard?.instanceId,nodes:row.settledNodes});
      }
    }
    if(log.type==='phase_started' && log.phase==='battle')
      add('phase','行动阶段结束','进入战斗阶段 · 依次决定是否发动能力');
    if(log.type==='battle_decisions_completed'&&log.phase==='battle')
      add('phase','战斗阶段结束','本轮战斗行动已完成 · 准备结算战力');
    if(log.type==='battle_resolved'){
      const battle=journalBattle(log,labels);
      if(!battle)continue;
      const {place,winners}=battle;
      if(battle.powers)add('power',place.label+' · 战力对比',battle.powers,{place:place.id,comparisons:battle.comparisons});
      const special=battle.explanations.filter(row=>row.reason);
      const own=special.find(row=>row.player.id===labels.viewerPlayerId);
      if(own) add('phase',place.label+' · 你的判定',own.reason,{
        id:log.id+':own-verdict',place:place.id,personalImpact:true,ms:3400,
      });
      const others=special.filter(row=>row!==own);
      if(others.length)add('phase',place.label+' · 判定说明',
        others.map(row=>row.player.label+' · '+row.reason).join('　/　'),{place:place.id,ms:3400});
      const verdict=battle.winning??(Array.isArray(p.winnerPlayerIds)&&!p.winnerPlayerIds.length&&battle.participantIds.length?'无人获胜':undefined);
      if(verdict)add('winner',place.label+' · 胜者',verdict,
        {place:place.id,winnerPlayers:winners.map(w=>w.id),player:winners.length===1?winners[0].id:undefined});
    }
    if(log.type==='battle_scored'||log.type==='recon_reward_scored'){
      const rows=journalAwardRows(log,labels);
      const first=rows[0];
      if(first) add('award',first.place.label+' · '+(rows.some(r=>r.heading==='已列战果合计')?'已列战果合计':first.heading),
        rows.map(r=>r.who.label+' '+r.text).join('　/　'),{place:first.place.id});
    }
    if(log.type==='situation_applied' && hasAutomatic){
      const s=match.currentSituation;
      if(log.round===match.round && s && log.message===s.id && p.name===s.name){
        add('situation','第 '+log.round+' 回合 · 局势揭晓','《'+s.name+'》',{
          art:resolveCardImageUrl({definitionId:s.id,cardType:'situation'}),
        });
        const effects=s.effects.filter(e=>e.sourceId===s.id&&e.status!=='pending'&&e.kind!=='resource').map(e=>e.label);
        const description=s.rulesText?.trim() || effects.join(' · ');
        if(description)add('effects','局势规则 · '+s.name,description);
      }
      for(const row of automaticByReceipt.get(log.id) ?? []){
        add('action','自动结算',journalSpeech([row]),{id:row.id+':automatic',player:row.actorPlayerId});
      }
      continue;
    }
    if(log.round!==match.round)continue;
    if(log.type==='situation_applied'){
      const s=match.currentSituation;
      if(!s||log.message!==s.id||p.name!==s.name)continue;
      add('situation','第 '+log.round+' 回合 · 局势揭晓','《'+s.name+'》',{
        art:resolveCardImageUrl({definitionId:s.id,cardType:'situation'}),
      });
      const effects=situationEffects(s,true);
      const description=[...new Set([s.rulesText?.trim(),effects.join(' · ')].filter(Boolean))].join(' ｜ '); if(description)add('effects','局势效果 · '+s.name,description);
    }
    if(log.type==='event_placed'||log.type==='event_revealed'){
      const event=publicBoardEvent(log,match);
      if(!event?.text)continue;
      const flip=log.type==='event_revealed';
      const name=labels.locations.get(event.place);
      if(!name)continue;
      const heading=flip ? (event.place==='shinto' && log.phase==='action'?'暗置事件翻开':'事件翻开') : event.extra??'事件揭晓';
      const text=event.text+(event.face?.rulesText?.trim()?' ｜ '+event.face.rulesText.trim():'');
      add(flip?'flip':'event',name+' · '+heading,text,{
        place:event.place,art:event.face ? resolveCardImageUrl({definitionId:event.face.definitionId,cardType:'event'}) : undefined,
      });
    }
  }
  return beats;
}
