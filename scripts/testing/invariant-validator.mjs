import { isDeepStrictEqual } from 'node:util';

const arr=v=>Array.isArray(v)?v:[];
const key=(p,r)=>p+'|'+r;
const resource=r=>({MANA:'mana',VP:'vp',victory_points:'vp',command_spells:'command_seals'}[r]??r);
const number=Number.isSafeInteger;
const project=p=>p?.match??p;
const logs=p=>arr(project(p)?.logs);
export function authoritativeFacts(entries){
 return arr(entries).flatMap(log=>arr(log.payload?.automaticReceipts).map(({ownerId,...fact},i)=>({...fact,ownerId,id:log.id+':auto:'+i})));
}
const projectedFacts=p=>logs(p).flatMap(l=>arr(l.payload?.automaticFacts));

/** Only the identity this exact public visual was authorized to carry at emission. */
export function authorizedHistoricalVisualPaths(view,emissions){
 const allowed=new Map(), byId=new Map(arr(emissions).map(row=>[row.eventId,row]));
 for(const [index,row] of arr(view?.match?.recentVisualEvents).entries()){
  const e=byId.get(row.eventId), id=row.cardInstanceId;
  if(typeof id==='string'&&e?.visibility==='public'&&e.seq===row.seq&&e.kind===row.kind&&
    e.cardInstanceId===id&&arr(e._publicCardIds).includes(id)) {
   allowed.set('$.match.recentVisualEvents['+index+'].cardInstanceId',id);
  }
 }
 return allowed;
}
function scanForbidden(root,forbidden,onHit,allowedHistoricalPaths=new Map()){
 const byFirst=new Map(), seen=new Set();
 let active=0;
 for(const q of forbidden){
  const {value,kind,paths}=typeof q==='string'?{value:q,kind:'private_identifier'}:q;
  if(typeof value!=='string'||!value)continue;
  const first=value.split(':',1)[0];
  let values=byFirst.get(first);
  if(!values)byFirst.set(first,values=new Map());
  const specifications=values.get(value)??[];
  specifications.push({value,kind,paths});values.set(value,specifications);active++;
 }
 if(!active)return 0;
 function match(v,path,reportedPath=path){
  if(!v)return false;
  let isSensitive=false;
  const segments=v.split(':');
  for(let start=0;start<segments.length;start++){
   const targets=byFirst.get(segments[start]);
   if(!targets)continue;
   let token='';
   for(let end=start;end<segments.length;end++){
    token=end===start?segments[end]:token+':'+segments[end];
    const specifications=targets.get(token);
    if(!specifications)continue;
    isSensitive=true;
    if(allowedHistoricalPaths.get(path)===token)continue;
    for(const spec of specifications){
     if(seen.has(spec))continue;
     if(spec.paths?.length&&!spec.paths.some(prefix=>{
      const scope=prefix.startsWith('$')?prefix:'$.'+prefix;
      return path===scope||path.startsWith(scope+'.')||path.startsWith(scope+'[');
     }))continue;
     seen.add(spec);
     onHit(spec.kind,reportedPath);
    }
   }
  }
  return isSensitive;
 }
 function walk(v,path,safePath){
  if(typeof v==='string'){match(v,path,safePath);return;}
  if(!v||typeof v!=='object')return;
  if(Array.isArray(v)){for(let i=0;i<v.length;i++)walk(v[i],path+'['+i+']',safePath+'['+i+']');return;}
  for(const [k,x] of Object.entries(v)){
   // Keep actual path for checking scope, never echo a matched identifier as a property name.
   const child=path+'.'+k;
   const masked=match(k,child,safePath+'.<key>');
   walk(x,child,safePath+'.'+(masked?'<key>':k));
  }
 }
 walk(root,'$','$');
 return active;
}
const proof=(r,b,a,d)=>number(b)&&number(a)&&number(d)&&a-b===d&&['mana','vp','command_seals','power'].includes(r);
const values=p=>({mana:p.mana,vp:p.vp,command_seals:p.commandSpells??p.commandSeals??3});
export function createInvariantValidator(seed){
 const issues=[],counts={},firstByType={},coverage={steps:0,resource:0,close:0,move:0,defeat:0,zero:0,privacy:0,restore:0,journal:0,complete:0};
 const note=(type,context,detail)=>{counts[type]=(counts[type]??0)+1;const issue={type,seed,context,detail};firstByType[type]??=issue;if(issues.length<35)issues.push(issue);};
 function step({context,before,after,events=[],coreLogs=[],rawViews=[],facts=[],cancelled=false}){
  coverage.steps++;
  const moves=new Map(), players=new Map(arr(before?.players).map(p=>[p.id,p]));
  function edge(p,r,b,a,d,source){
   r=resource(r);if(!p||!['mana','vp','command_seals','power'].includes(r))return;
   if(!proof(r,b,a,d)){note('invalid_resource_proof',context,{playerId:p,resource:r,source});return;}
   coverage.resource++;
   if(d!==0){const k=key(p,r);const rows=moves.get(k)??[];rows.push([b,a]);moves.set(k,rows);}
  }
  for(const e of events) {
   const r=e.resource??({mana_adjusted:'mana',command_seals_adjusted:'command_seals',vp_adjusted:'vp',victory_points_adjusted:'vp'}[e.type]);
   if(r&&[e.before,e.after,e.delta].every(number))edge(e.playerId,r,e.before,e.after,e.delta,e.type);
  }
  const byId=new Map();
  for(const f of facts){
   if(!f.id||byId.has(f.id))note('duplicate_or_missing_authority_id',context,{id:f.id});
   byId.set(f.id,f);
   const c=f.change??{};
   if(c.kind==='resource'){
    edge(f.playerId,c.resource,c.before,c.after,c.delta,'automatic');
    if(c.delta===0)note('zero_published_as_applied',context,{id:f.id});
   }
   if(cancelled)note('cancelled_or_rejected_settlement',context,{id:f.id});
  }
  for(const p of arr(after?.players)){
   const prev=players.get(p.id);if(!prev)continue;
   for(const [r,from] of Object.entries(values(prev))){
    const to=values(p)[r];if(!(number(from)&&number(to)))continue;
    if(cancelled&&from!==to)note('cancelled_or_rejected_state_change',context,{playerId:p.id,resource:r});
    const edges=moves.get(key(p.id,r))??[], reachable=new Set([from]);
    // Both typed state ledgers and projected receipts can describe the same mutation.
    // Resolve the before/after chain rather than double-counting aliases.
    for(let n=0;n<=edges.length;n++){const old=reachable.size;for(const [b,a] of edges)if(reachable.has(b))reachable.add(a);if(old===reachable.size)break;}
    if(!reachable.has(to))note('resource_change_without_matching_proof',context,{
     playerId:p.id,resource:r,before:from,after:to,edges:edges.slice(0,8),
     eventTypes:[...new Set(events.filter(e=>e.playerId===p.id).map(e=>e.type))].slice(0,12),
     coreTypes:[...new Set(coreLogs.filter(l=>l.payload?.playerId===p.id).map(l=>l.type))].slice(0,12),
    });
    if(from===to&&edges.some(([b,a])=>b===from&&a!==to)){
     const canFinish=new Set([to]);
     for(let n=0;n<=edges.length;n++){const old=canFinish.size;for(const [b,a] of edges)if(canFinish.has(a))canFinish.add(b);if(old===canFinish.size)break;}
     if(edges.some(([b,a])=>b===from&&!canFinish.has(a))) note('effect_without_committed_state_change',context,{playerId:p.id,resource:r});
    }
   }
   if(prev.status==='active'&&p.status==='eliminated'){
    coverage.defeat++;
    if(!facts.some(f=>f.playerId===p.id&&f.change?.kind==='elimination')&&
       !events.some(e=>e.playerId===p.id&&/eliminated/.test(e.type)))
     note('elimination_without_authority',context,{playerId:p.id});
   }
   if(prev.locationId&&p.locationId&&prev.locationId!==p.locationId){
    coverage.move++;
    if(!facts.some(f=>f.playerId===p.id&&f.change?.kind==='deployment'&&f.change.to===p.locationId)&&
      !events.some(e=>e.playerId===p.id&&/moved|deployed|enters_location/.test(e.type)&&
        [e.locationId,e.battlefieldId,e.details?.locationId,e.details?.toLocationId].includes(p.locationId))&&
       !coreLogs.some(l=>l.type==='movement'&&l.payload?.playerId===p.id&&
        l.payload.from===prev.locationId&&l.payload.to===p.locationId))
     note('movement_without_authority',context,{playerId:p.id,from:prev.locationId,to:p.locationId});
   }
  }
  const physical=new Map(arr(after?.cards).map(c=>[c.instanceId,c]));
  if(before?.round?.activePhase!=='cleanup'&&before?.round?.roundNumber===after?.round?.roundNumber)
  for(const c of arr(before?.cards)){
   const next=physical.get(c.instanceId);
   if(c.zone!=='attack_area'||next?.zone!=='skill')continue;
   coverage.close++;
   const controller=c.controllerPlayerId??c.ownerPlayerId;
   const verified=events.some(e=>{
    if(!controller||e.playerId!==controller)return false;
    if(e.type==='attack_closed'||e.type==='source_card_closed')return e.sourceCardId===c.instanceId;
    // move_source_card is an explicit owned-source return, not a generic card transfer.
    if(e.type==='source_card_moved')return c.ownerPlayerId===controller&&next.ownerPlayerId===controller&&
      next.controllerPlayerId===controller&&e.sourceCardId===c.instanceId&&e.cardInstanceId===c.instanceId&&
      e.fromZone===c.zone&&e.toZone===next.zone&&e.movedCount===1&&
      typeof e.abilityId==='string'&&e.abilityId.length>0&&typeof e.resultId==='string'&&e.resultId.length>0;
    if(!['opponent_card_closed','opponent_card_closed_to_one','battle_opponent_attack_closed_with_refund_draw'].includes(e.type))return false;
    return e.cardInstanceId===c.instanceId&&(e.fromZone===undefined||e.fromZone===c.zone)&&
      (e.toZone===undefined||e.toZone===next.zone);
   });
   if(!facts.some(f=>f.source?.id===c.instanceId&&f.change?.kind==='cleanup')&&!verified)
    note('close_without_authority',context,{playerId:c.ownerPlayerId});
  }
  for(const defeat of arr(after?.abilityRuntime?.effectDefeats)){
   const prior=arr(before?.abilityRuntime?.effectDefeats);
   if(prior.some(e=>isDeepStrictEqual(e,defeat)))continue;
   for(const p of arr(defeat.targetPlayerIds)){
    coverage.defeat++;
    if(!facts.some(f=>f.playerId===p&&f.change?.kind==='defeat'&&f.change.locationId===defeat.battlefieldId)&&
      !events.some(e=>e.playerId===p&&e.sourceCardId===defeat.sourceCardId&&/effect_defeat_applied|player_defeated_by_mana_overflow/.test(e.type)))
     note('defeat_without_authority',context,{playerId:p,location:defeat.battlefieldId});
   }
  }
  for(const {viewerId,projection,forbidden=[],visibleFacts,allowedHistoricalPaths,unprovedHistoricalRows=[]} of rawViews){
   for(const path of unprovedHistoricalRows)note('unauthorized_historical_intel',context,{viewerId,path});
   coverage.privacy+=scanForbidden(projection,forbidden,(kind,path)=>note('unauthorized_raw_payload',context,{viewerId,kind,path}),allowedHistoricalPaths);
   const seen=new Map();
   for(const f of projectedFacts(projection)){
    if(seen.has(f.id))note('duplicate_projected_fact',context,{viewerId,id:f.id});seen.set(f.id,f);
    if(f.change?.kind==='resource'){coverage.zero++;if(f.change.delta===0)note('zero_published_as_applied',context,{viewerId,id:f.id});}
    const a=byId.get(f.id);
    if(!a)continue;coverage.journal++;
    if(a.audience==='owner'&&a.ownerId!==viewerId)note('unauthorized_fact',context,{viewerId,id:f.id});
    const {ownerId,...publicFact}=a;
    if(!isDeepStrictEqual(publicFact,f))note('journal_fact_mismatch',context,{viewerId,id:f.id});
   }
   const expected=visibleFacts??facts.filter(f=>f.audience==='public'||f.ownerId===viewerId);
   for(const f of expected)if(!seen.has(f.id))note('missing_projected_fact',context,{viewerId,id:f.id});
   // Journal rows on a rejected or cancel-only command must never report an applied effect.
   for(const l of logs(projection))for(const f of arr(l.payload?.tableJournal)){
    if(cancelled&&l.id===context?.logId&&f.outcome==='applied')note('cancelled_or_rejected_settlement',context,{viewerId,id:l.id});
    for(const d of arr(f.deltas)){coverage.zero++;if(d.amount===0)note('zero_published_as_applied',context,{viewerId,id:l.id});}
   }
  }
 }
 function restore({context,before,after,rawBefore=[],rawAfter=[],boundary='restore',count=true}){
  if(count)coverage.restore++;
  if(!isDeepStrictEqual(before,after))note('signed_restore_state_mismatch',context,{});
  for(const previous of rawBefore){
   const next=rawAfter.find(x=>x.viewerId===previous.viewerId);
   const left=JSON.parse(JSON.stringify(logs(previous.projection))),right=JSON.parse(JSON.stringify(logs(next?.projection)));
   if(!next||!isDeepStrictEqual(left,right)){
    const i=left.findIndex((l,j)=>!isDeepStrictEqual(l,right[j]));
    const a=left[i]??null,b=right[i]??null;
    const keys=Object.keys(a?.payload??{}).filter(k=>!isDeepStrictEqual(a?.payload?.[k],b?.payload?.[k]));
    note('signed_restore_history_mismatch',context,{viewerId:previous.viewerId,boundary,
     beforeCount:left.length,afterCount:right.length,beforeId:a?.id,afterId:b?.id,beforeType:a?.type,afterType:b?.type,
     differentPayloadKeys:keys.filter(k=>/^[a-z][a-zA-Z_]{0,26}$/.test(k)).slice(0,8)});
   }
   if(next){const ids=projectedFacts(next.projection).map(f=>f.id);if(new Set(ids).size!==ids.length)note('signed_restore_duplicate_fact',context,{viewerId:previous.viewerId});}
  }
 }
 function finish({context,complete}){if(complete)coverage.complete++;else note('match_not_completed',context,{});}
 return {step,restore,finish,summary:()=>({seed,issues:[...issues],counts:{...counts},firstByType:{...firstByType},coverage:{...coverage}})};
}
