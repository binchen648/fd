// Run from repository root with node scripts/audit-ability-announcements.mjs [output directory].
// Optional R1 sample: node --import tsx scripts/audit-ability-announcements.mjs <output> <roster.json>
// Pass a single roster or a non-empty array for independent first-round samples. Each roster contains seed, startingMasterIds and startingServantIds (seven entries each).
// Contract probes start AFTER resolution. They cannot prove an ability produces the supplied event.
import {readFileSync, readdirSync, mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createServer} from 'vite';

const json = path => JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''));
const pack = json('data/generated/fd-playtest-v1.content-library.json').rules;
const out = process.argv[2] || 'artifacts/ability-announcements';
const source = new Map();
for (const folder of ['masters','servants']) {
  const dir='data/authoring/'+folder;
  for(const file of readdirSync(dir).filter(n=>n.endsWith('.json')).sort()){
    for(const card of json(join(dir,file)).cards) for(const a of card.abilities){
      const id=card.id+'#'+a.id;
      if(!source.has(id))source.set(id,[]);
      source.get(id).push(dir+'/'+file);
    }
  }
}
const unique = xs=>[...new Set(xs)];
const tally = xs=>Object.fromEntries(unique(xs).sort().map(k=>[k,xs.filter(v=>v===k).length]));
const server=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false},optimizeDeps:{noDiscovery:true}});
const records=[];
let sample;
const samples=[];
try {
  const load=path=>server.ssrLoadModule('/'+path+'.ts');
  const {publicTableJournal}=await load('packages/rules/src/projection/table-journal');
  const client='apps/client/src/prototype/v3/';
  const {adaptTraceableLogs}=await load(client+'f06a/f06a-types');
  const {readBeats}=await load(client+'phase-beats');
  const {composePresentation}=await load(client+'presentation-queue');
  const players=new Map([['p1','甲'],['p2','乙']]);
  const locations=new Map([['shinto','新都'],['recon','侦察']]);
  function present(facts,card,viewerPlayerId='p2'){
    const log={id:'probe',type:'dispatch_ok',round:1,phase:'action',payload:{tableJournal:facts}};
    const match={logs:[log],round:1};
    const labels={players,locations,viewerPlayerId};
    const rows=adaptTraceableLogs({rawLogs:[log],playerLabelById:players,locationLabelById:locations,
      cardsById:new Map([['s',{instanceId:'s',definitionId:card.id,name:card.name,visibility:'公开'}]])});
    return composePresentation(readBeats(match,[log],labels,rows),[],labels);
  }
  // Each probe uses an authorized, face-up fixture, never a player's actual hand.
  function probe(card,a,eventCard,channel){
    const state={round:{roundNumber:1},players:[{id:'p1'},{id:'p2'}],
      cards:['s','target'].map((instanceId,i)=>({instanceId,definitionId:i?'audit.target':card.id,zone:'attack_area',
        visibility:{scope:'public'},ownerPlayerId:i?'p2':'p1',controllerPlayerId:i?'p2':'p1'})),
      eventPlacements:[{ruleInstanceId:'s',visibility:{scope:'public'},eventCardId:card.id,locationId:'shinto'}],
      abilityRuntime:{pack,cardState:{},effectDefeats:[{round:1,battlefieldId:'shinto',controllerId:'p1',
        sourceCardId:'s',abilityId:a.id,targetPlayerIds:['p2']}]}};
    const command={type:'activate_ability',cardInstanceId:'s',abilityId:a.id};
    const base={sourceCardId:'s',abilityId:a.id,controllerId:'p1',playerId:'p2'};
    const change={before:3,after:2,delta:-1};
    const events={
      魔力:{type:'mana_adjusted',...change},战果:{type:'vp_adjusted',...change},令咒:{type:'command_seals_adjusted',...change},
      威力:{type:'power_adjusted',roundPower:change},败北:{type:'effect_defeat_applied',battlefieldId:'shinto'},
      移动:{type:'ability_player_moved',details:{fromLocationId:'shinto',locationId:'recon'}},
      关闭:{type:'opponent_card_closed',cardInstanceId:'target'},
    };
    const privateFact={kind:'resolution',actor:'p1',players:['p2'],publicSourceName:card.name};
    if(channel==='禁用'||channel==='暗置'){
      const facts=[{...privateFact,...(channel==='禁用'?{privateAbility:'opponent_category_banned',bannedCategory:'seal'}:
        {privateAbility:'skill_turned_face_down',affectedCardName:'不可播报的牌名'})}];
      const visible=present(facts,card);
      assert(!JSON.stringify(visible).includes('不可播报的牌名'));
      assert.equal(present(facts,card,'p1').length,0);
      assert.equal(present(facts,card,'').length,0);
      return visible.some(b=>b.personalImpact && b.text.includes(card.name));
    }
    const opening=channel==='发动';
    const trigger=['passive','forced_trigger'].includes(a.kind);
    if(!opening||trigger)command.type='choose_target';
    else if(['response','optional_trigger'].includes(a.kind))command.type='resolve_response';
    const event=opening ? (trigger?{type:'effect_resolved'}:null) : events[channel];
    const facts=publicTableJournal(state,'p1',command,event?[{...base,...event}]:[],
      {attacks:0,sequence:0,beforePublicCardIds:new Set(['s','target']),publicEventDefinition:eventCard?card.id:undefined},[],false);
    const beats=present(facts,card);
    if(opening)return beats.some(b=>b.text.includes(card.name));
    const expected={魔力:'魔力 -1',战果:'战果 -1',令咒:'令咒 -1',威力:'合计威力 -1',败北:'败北',移动:'从新都移至侦察',关闭:'被关闭'};
    return beats.some(b=>b.personalImpact && b.text.includes(card.name) && b.text.includes(expected[channel]));
  }
  function effectsOf(node){
    if(Array.isArray(node))return node.flatMap(effectsOf);
    if(!node||typeof node!=='object')return [];
    return [...(node.type?[node]:[]),...['branches','then','else','effects','variants'].flatMap(k=>effectsOf(node[k]))];
  }
  const contracts={
    adjust_mana:['魔力'],adjust_victory_points:['战果'],adjust_command_seals:['令咒'],adjust_round_total_power:['威力'],
    move_player:['移动'],close_cards:['关闭'],apply_defeat_status:['败北'],defeat_highest_power_opponents:['败北'],
    drain_engaged_opponents_mana_or_defeat:['魔力','败北'],forbid_chosen_opponent_use_category:['禁用'],
  };
  for(const [group,cards] of [['cards',pack.cards],['eventRules',pack.eventRules]]){
    for(const card of Object.values(cards))for(const a of card.abilities??[]){
      const key=card.id+'#'+a.id;
      const event=group==='eventRules';
      const owner=pack.characters[card.ownerId];
      const clause=String(a.printedClause??'');
      const targets=a.targets??[];
      const effects=effectsOf([a.effects,a.creates]);
      const modifiers=(a.ruleModifiers??[]).map(m=>[m.rule,m.operation,m.scope?.subject].filter(Boolean).join('/'));
      const modifierTargets=modifiers.filter(m=>/opponent|players_at_|all_players/.test(m));
      const created=unique(effects.filter(e=>e.modifier?.type).map(e=>e.modifier.type));
      const types=unique(effects.map(e=>e.type));
      const references=targets.filter(t=>t.type==='player' && t.selector!=='controller' ||
        /opponent|other_player/.test(JSON.stringify(t.scope??{}))).map(t=>t.selector||t.id);
      const other=types.filter(t=>/opponent|other_player|all_players|target_hand/.test(t));
      const hint=clause.match(/对手|其他玩家|其它玩家|所有玩家|每名玩家|任意玩家|一名玩家|另一名|交战方|除你以外|除自己以外|对方|其他所有玩家|该玩家|其余玩家|任一玩家|各玩家/);
      const scope=references.length||other.length||modifierTargets.length?'结构候选':hint?'印文候选':'未命中';
      const channels=unique(effects.flatMap(e=>e.type==='move_card' && e.face==='face_down' &&
        targets.some(t=>t.id===e.target && t.scope?.controller==='opponents_same_location')?['暗置']:contracts[e.type]??[]));
      const unknown=types.filter(t=>!contracts[t] && t!=='branch' && !(t==='move_card'&&channels.includes('暗置')));
      const generic=['phase_action','response','optional_trigger','forced_trigger','passive'].includes(a.kind) &&
        (!event||a.kind==='phase_action');
      const opened=generic && probe(card,a,event,'发动');
      const passed=channels.filter(c=>probe(card,a,event,c));
      const missing=channels.filter(c=>!passed.includes(c));
      const mode=passed.length ? (missing.length||unknown.length||modifiers.length?'部分明细可播':'明细模板可播') :
        opened?'仅测到发动或触发':/reveal|continuous_formula/.test(a.kind)?'独立展示待核':'未测到通用路径';
      const priority=scope==='未命中'?'常规':(!passed.length||missing.length||unknown.length||a.ruleModifiers?.length||a.creates?.length)?'优先核查':'核实实际回执';
      records.push({priority,scope,mode,owner:owner?.name??card.ownerId??'',card:card.name,kind:a.kind,
        opening:opened?'通过':generic?'未命中':'未探测',passed:passed.join('、'),missing:missing.join('、'),
        unknown:unknown.join('、'),basis:[...references,...other,...modifierTargets,hint?.[0]].filter(Boolean).join('、'),
        modifiers:modifiers.join('；'),created:created.join('、'),effects:types.join('、'),clause,key,files:(source.get(key)??[]).join('；')});
    }
  }
  // Optional bounded R1 sample: only link a fresh receipt to a uniquely identified public ability.
  // Never infer identity from card text, actor, resource delta or a later reveal.
  if(process.argv[3]){
    const {createMatchSession}=await import('../packages/rules/src/match-session.ts');
    const input=json(process.argv[3]);
    const rosters=Array.isArray(input)?input:[input];
    assert(rosters.length>0,'需要至少一组阵容');
    function runSample({seed,startingMasterIds,startingServantIds}) {
      assert(Number.isSafeInteger(seed) && startingMasterIds?.length===7 && startingServantIds?.length===7);
      const room=createMatchSession({seed,startingMasterIds,startingServantIds,preserveRosterOrder:true,
        manualAiSteps:true,humanPlayerId:'p1',humanPlayerIds:['p1']});
      const byKey=new Map(records.map(r=>[r.key,r]));
      const seats=room.state.players.map(p=>p.id);
      const names=new Map(seats.map(id=>[id,id.toUpperCase()]));
      const cursors=new Map(seats.map(id=>[id,room.projectToClientState(id).logs.at(-1)?.id]));
      const sample={seed,startingMasterIds,startingServantIds,steps:0,stop:'step limit',cursorGaps:0,unlinkedViews:0,privateViews:0,missingBeatViews:0,missingPersonalViews:0,observations:[]};
      const seen=new Set();
      for(;sample.steps<180 && room.state.round.roundNumber===1;sample.steps++){
        let step=room.stepAiOnce();
        if(!step.acted && step.pauseReason==='human_input' && step.playerId==='p1')step=room.executeProjectedAiDecision('p1',true);
        if(!step.acted){sample.stop=step.pauseReason;break}
        for(const viewerPlayerId of seats){
          const m=room.projectToClientState(viewerPlayerId);
          const anchor=m.logs.findIndex(l=>l.id===cursors.get(viewerPlayerId));
          cursors.set(viewerPlayerId,m.logs.at(-1)?.id);
          if(anchor<0){sample.cursorGaps++;continue}
          const fresh=m.logs.slice(anchor+1).filter(l=>l.type==='dispatch_ok' && Array.isArray(l.payload?.tableJournal));
          if(!fresh.length)continue;
          const cardsById=new Map(m.view.cards.filter(c=>c.publiclyVisible===true && pack.cards[c.definitionId])
            .map(c=>[c.instanceId,{instanceId:c.instanceId,definitionId:c.definitionId,name:pack.cards[c.definitionId].name,visibility:'公开'}]));
          const labels={players:names,locations,viewerPlayerId};
          const rows=adaptTraceableLogs({rawLogs:fresh,match:m,cardsById,playerLabelById:names,locationLabelById:locations});
          const inputs=readBeats(m,fresh,labels,rows);
          const beats=composePresentation(inputs,[],labels);
          // Grouped actions retain the first ID only. Consume each constituent text in order
          // within that receipt, so duplicate text cannot certify two distinct actions.
          const delivered=new Map();
          for(const beat of beats){
            if(beat.kind!=='action')continue;
            let rest=beat.text;
            const start=inputs.findIndex(item=>item.id===beat.id);
            if(start<0)continue;
            for(let j=start;j<inputs.length && rest;j++){
              const item=inputs[j];
              if(item.receiptId!==beat.receiptId || item.kind!=='action' || !item.text ||
                 (j>start && (item.personalImpact || beat.personalImpact)))break;
              if(rest!==item.text && !rest.startsWith(item.text+' · '))break;
              delivered.set(item.id,{text:item.text,personalImpact:beat.personalImpact});
              rest=rest.slice(item.text.length+3);
            }
          }
          for(const log of fresh)for(const [i,fact] of log.payload.tableJournal.entries()){
            if(!['activation','response','passive','trigger','resolution'].includes(fact.kind))continue;
            const id=log.id+':fact:'+i;
            const card=pack.cards[cardsById.get(fact.source)?.definitionId];
            const ability=card?.abilities[card.abilities.length===1 && fact.abilityNumber===undefined?0:fact.abilityNumber-1];
            const record=ability && byKey.get(card.id+'#'+ability.id);
            const row=rows.find(r=>r.id===id);
            if(row?.privateOnly){sample.privateViews++;continue}
            if(!record||!row){sample.unlinkedViews++;continue}
            const personal=row.impactIds?.includes(viewerPlayerId) && fact.actor!==viewerPlayerId;
            const item=delivered.get(id+':action');
            const beat=item?.text.includes(card.name)?item:undefined;
            if(personal && !beat?.personalImpact)sample.missingPersonalViews++;
            if(!beat){sample.missingBeatViews++;continue}
            const level=personal && beat.personalImpact?'受影响席位提示':'公开播报';
            const token=id+'#'+level;
            if(seen.has(token))continue;
            seen.add(token);
            if(!record.observed || personal)record.observed=level;
            sample.observations.push({key:record.key,id,level,outcome:fact.outcome});
          }
        }
      }
      if(room.state.round.roundNumber>1)sample.stop='round advanced';
      return sample;
    }
    for(const roster of rosters){
      const result=runSample(roster);
      samples.push(result);
      console.log('R1',result.seed,result.steps,result.stop,result.observations.length);
    }
    if(!Array.isArray(input))sample=samples[0];
  }
} finally {await server.close()}
const keys=new Set(records.map(r=>r.key));
const lock=records.find(r=>r.key==='servant.enkidu.skill.sc-enkidu-2#sc-enkidu-2.enuma-choice');
if(lock?.clause.includes('除你以外'))assert.notEqual(lock.scope,'未命中','恩奇都群体限制必须进入受影响方核查');
assert.equal(keys.size,records.length,'重复的卡牌与能力组合');
assert(records.some(r=>r.passed.includes('魔力')) && records.some(r=>r.opening==='通过'));
const byPriority=['优先核查','核实实际回执','常规'];
records.sort((a,b)=>byPriority.indexOf(a.priority)-byPriority.indexOf(b.priority)||a.key.localeCompare(b.key,'en'));
const unmatched=[...source].filter(([id])=>!keys.has(id)).map(([key,files])=>({key,files:files.join('；')}));
const effectMatrix=new Map();
for(const r of records){
  for(const type of r.effects.split('、').filter(Boolean)){
    if(!effectMatrix.has(type))effectMatrix.set(type,{type,count:0,candidates:0,unmapped:0});
    const stats=effectMatrix.get(type);
    stats.count++;
    if(r.scope!=='未命中')stats.candidates++;
    if(r.unknown.split('、').includes(type))stats.unmapped++;
  }
}
const summary={
  effectTypes:effectMatrix.size,
  ...(sample?{sample}:samples.length?{samples}:{}),observedDefinitions:records.filter(r=>r.observed).length,base:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),definitionHash:pack.definitionHash,
  total:records.length,archivePairs:source.size,archiveOnly:unmatched.length,
  duplicateArchivePairs:[...source.values()].filter(v=>v.length>1).length,
  category:tally(records.map(r=>r.key.split('.')[0])),scope:tally(records.map(r=>r.scope)),
  opening:tally(records.map(r=>r.opening)),mode:tally(records.map(r=>r.mode)),
  priority:tally(records.map(r=>r.priority)),candidateMode:tally(records.filter(r=>r.scope!=='未命中').map(r=>r.mode)),
  modifiers:records.filter(r=>r.modifiers).length,channels:tally(records.flatMap(r=>r.passed?r.passed.split('、'):[])),
  limits:'合成回执只验证公开来源下的模板，私有禁用与暗置从投影后测试。模板不证明实际触发、作用对象或权限。AI只核对第一回合有唯一公开来源的指令播报，未覆盖自动结算及重连。候选不代表确认影响他人，未命中也不代表漏播。',
};
const headers={priority:'优先级',scope:'跨玩家线索',mode:'受控探测结果',observed:'本次AI抽样（空白未证实）',owner:'角色',card:'卡名',kind:'能力类型',
  opening:'发动或触发模板',passed:'明细模板通过',missing:'明细模板未命中',unknown:'未映射效果',basis:'候选依据',
  effects:'效果类型',modifiers:'规则修正与作用域',created:'生成修正类型',clause:'规则包条款',key:'卡牌与能力标识',files:'编写目录对应文件'};
function csv(name,rows,fields=Object.keys(headers),labels=headers){
  const quote=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';
  writeFileSync(join(out,name),'\uFEFF'+[labels,...rows].map(r=>fields.map(f=>quote(r[f])).join(',')).join('\r\n'));
}
mkdirSync(out,{recursive:true});
csv('effects.csv',[...effectMatrix.values()].sort((a,b)=>b.candidates-a.candidates),
  ['type','count','candidates','unmapped'],{type:'效果类型',count:'涉及定义数',candidates:'跨玩家候选定义数',unmapped:'无对应探测模板的定义数'});
csv('abilities.csv',records);
csv('cross-player.csv',records.filter(r=>r.scope!=='未命中'));
csv('priority.csv',records.filter(r=>r.priority==='优先核查'));
csv('archive-only.csv',unmatched,['key','files']);
writeFileSync(join(out,'summary.json'),JSON.stringify(summary,null,2)+'\n');
console.log(summary);
