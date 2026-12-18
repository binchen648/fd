import { describe,expect,it } from 'vitest';
import { authoritativeFacts,authorizedHistoricalVisualPaths,createInvariantValidator } from '../testing/invariant-validator.mjs';
const context={round:2,step:4};
const state=(mana:number)=>({players:[{id:'p1',mana,vp:4,status:'active'}],cards:[]});
const change={kind:'resource',resource:'mana',before:3,after:4,delta:1};
const authority={stage:'situation',source:{kind:'situation',id:'local'},playerId:'p1',audience:'public',change};
const [fact]=authoritativeFacts([{id:'log:2',payload:{automaticReceipts:[authority]}}]);
const {ownerId:_owner,...wire}=fact!;
const view=(rows:unknown[])=>({match:{logs:[{id:'log:2',payload:{automaticFacts:rows}}]}});
const holder=(projection:unknown)=>[{viewerId:'p2',projection,forbidden:[{value:'secret-id',kind:'dark'}]}];
describe('2B invariant harness smoke',()=>{
 it('accepts one actual change, one public projection, and an idempotent signed state',()=>{
  const v=createInvariantValidator(991),raw=holder(view([wire]));
  v.step({context,before:state(3),after:state(4),facts:[fact],rawViews:raw});
  v.restore({context,before:state(4),after:structuredClone(state(4)),rawBefore:raw,rawAfter:raw});
  v.finish({context,complete:true});
  expect(v.summary()).toMatchObject({issues:[],coverage:{steps:1,resource:1,privacy:1,restore:1,journal:1,complete:1}});
 });
 it('reports authority and raw privacy violations without copying private IDs into findings',()=>{
  const v=createInvariantValidator(992);
  const bad={...wire,change:{...change,after:3,delta:0}};
  const raw=holder({match:{...view([bad,bad]).match,private:'choose:secret-id:option'}});
  v.step({context,before:state(3),after:state(5),facts:[fact],rawViews:raw,cancelled:true});
  v.restore({context,before:state(5),after:state(6),rawBefore:holder(view([wire])),rawAfter:raw});
  v.finish({context,complete:false});
  expect(v.summary().issues.map(x=>x.type)).toEqual(expect.arrayContaining([
   'cancelled_or_rejected_settlement','resource_change_without_matching_proof','zero_published_as_applied','unauthorized_raw_payload',
   'journal_fact_mismatch','duplicate_projected_fact','signed_restore_state_mismatch','signed_restore_history_mismatch',
   'signed_restore_duplicate_fact','match_not_completed',
  ]));
  expect(JSON.stringify(v.summary())).not.toContain('secret-id');
 });
 it('rejects unproved movement, close, defeat and missing authorized journal rows',()=>{
  const v=createInvariantValidator(993);
  v.step({context,before:{...state(3),players:[{...state(3).players[0]!,locationId:'a'}],cards:[{instanceId:'c',zone:'attack_area'}]},
   after:{...state(3),players:[{...state(3).players[0]!,locationId:'b'}],cards:[{instanceId:'c',zone:'skill'}],
    abilityRuntime:{effectDefeats:[{targetPlayerIds:['p1'],sourceCardId:'o',battlefieldId:'b'}]}},
   facts:[fact],rawViews:holder(view([]))});
  expect(v.summary().issues.map(x=>x.type)).toEqual(expect.arrayContaining([
   'movement_without_authority','close_without_authority','defeat_without_authority','missing_projected_fact',
  ]));
 });
});

it('scans protected path prefixes once and caps detailed findings without capping counts',()=>{
 const v=createInvariantValidator(994);
 const exposed=Array.from({length:40},(_,i)=>'private:unit-'+i);
 const forbidden=exposed.map(value=>({value,kind:'private',paths:['$.match.logs']}));
 forbidden.push({value:'benign-id',kind:'out_of_scope',paths:['match.logs']});
 const projection={match:{logs:exposed.map(value=>({msg:'choose:'+value+':done'})),
  benign:'benign-id',logsAdjacent:'benign-id'}};
 v.step({context,before:state(3),after:state(3),rawViews:[{viewerId:'p2',projection,forbidden}]});
 expect(v.summary()).toMatchObject({counts:{unauthorized_raw_payload:40},coverage:{privacy:41}});
 expect(v.summary().issues).toHaveLength(35);
 expect(JSON.stringify(v.summary())).not.toContain('private:unit-');
});

it('authorizes only the exact historical intel field and reads committed core movement', () => {
  const v=createInvariantValidator(11);
  const context={step:1};
  const before={players:[{id:'p1',locationId:'recon',mana:1,vp:1}]};
  const after={players:[{id:'p1',locationId:'shinto',mana:1,vp:1}]};
  const path='$.match.view.exposedIntelByPlayer.p1[0].instanceId';
  const projection={match:{view:{exposedIntelByPlayer:{p1:[{instanceId:'dark-id'}]}},logs:[{message:'dark-id'}]}};
  v.step({context,before,after,coreLogs:[{type:'movement',payload:{playerId:'p1',from:'recon',to:'shinto'}}],
    rawViews:[{viewerId:'p2',projection,forbidden:[{value:'dark-id',kind:'dark'}],
      allowedHistoricalPaths:new Map([[path,'dark-id']])}]});
  expect(v.summary().counts).toEqual({unauthorized_raw_payload:1});
  expect(v.summary().issues[0]?.detail.path).toBe('$.match.logs[0].message');
});

it('allows only exact historical visual receipt identity and never a later dark action or log',()=>{
 const old={kind:'card_zone_transition',eventId:'evt:25',seq:25,cardInstanceId:'history-public-id'};
 const later={...old,eventId:'evt:36',seq:36};
 const projection={match:{recentVisualEvents:[old,later],logs:[{id:'log:20',payload:{selected:'history-public-id'}}]}};
 const allowed=authorizedHistoricalVisualPaths(projection,[
   {...old,visibility:'public',_publicCardIds:[old.cardInstanceId]},
   {...later,visibility:'public'}, // Present on wire but not authorized at emission.
 ]);
 expect([...allowed]).toEqual([['$.match.recentVisualEvents[0].cardInstanceId',old.cardInstanceId]]);
 const v=createInvariantValidator(997);
 v.step({context,before:state(3),after:state(3),rawViews:[{
  viewerId:'p2',projection,allowedHistoricalPaths:allowed,
  forbidden:[
   {value:old.cardInstanceId,kind:'dark',paths:['$.match.recentVisualEvents']},
   {value:old.cardInstanceId,kind:'private_choice',paths:['$.match.logs']},
  ],
 }]});
 expect(v.summary().issues.map(x=>x.detail.path)).toEqual([
  '$.match.recentVisualEvents[1].cardInstanceId','$.match.logs[0].payload.selected',
 ]);
});
