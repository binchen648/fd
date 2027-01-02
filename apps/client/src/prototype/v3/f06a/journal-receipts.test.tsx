import { sionExperienceCues } from '../../../state/sion-training-display';
import {fireEvent,render,within} from '@testing-library/react';
import {expect,it} from 'vitest';
import type {MatchClientState, MatchSessionLogEntry} from '@fd/rules/match-session';
import type {InspectableCard} from '../../../state/playtest-fixture-loader';
import {adaptTraceableLogs,buildRoundSummaries} from './f06a-types';
import {retainJournal} from './useJournalHistory';
import {V3ActionLogTrace} from './V3ActionLogTrace';
import {JournalTicker} from './JournalTicker';
import {journalSpeech,journalTurn} from './journal-receipts';
import {readBeats} from '../phase-beats';
import {recentJournalEffects} from './battle-journal';

const face=(id:string,name:string,visibility='公开'):InspectableCard=>({
  instanceId:id,definitionId:'def:'+id,name,visibility,cardType:'技能',ownerLabel:'甲',rulesSummaryZh:'效果',
});
const cards=[face('s','黄金鹿与暴风夜'),face('a','力量攻击 5'),face('hidden','暗牌秘密','仅本人')];
const ctx={cardsById:new Map(cards.map(c=>[c.instanceId,c])),
  playerLabelById:new Map([['p1','甲'],['p2','乙']]),locationLabelById:new Map([['recon','侦察'],['shinto','新都']])};
const entry=(id:string,type:string,payload:Record<string,unknown>):MatchSessionLogEntry=>({
  id,type,round:1,phase:'battle',message:'secret',payload,
});
const action=entry('1','dispatch_ok',{command:{type:'confirm_staged_attack'},tableJournal:[
  {kind:'play',actor:'p1',source:'s'},{kind:'hidden',actor:'p1',source:'hidden',cards:['hidden']},
]});
const power=entry('2','dispatch_ok',{command:{type:'choose_target',selectedIds:['hidden']},tableJournal:[
  {kind:'resolution',actor:'p1',source:'s',players:['p2'],cards:['a','hidden'],locations:['shinto'],
    outcome:'partial',nodes:['chain:1:n1'],deltas:[{player:'p2',amount:1}]},
  {kind:'response',actor:'p2',source:'a',outcome:'blocked'},
]});
const read=(...rawLogs:MatchSessionLogEntry[])=>adaptTraceableLogs({...ctx,rawLogs});
it('renders frozen public board facts once with anonymous hidden removals and no candidate reconstruction',()=>{
  const log=entry('board-facts','public_board_change',{tableJournal:[
    {kind:'public_board_change',actor:'p1',change:'event_removed',locationId:'shinto'},
    {kind:'public_board_change',actor:'p1',change:'event_placed',locationId:'shinto',eventName:'Public Event'},
  ]});
  const rows=read(log,log);
  expect(rows).toHaveLength(2);
  expect(rows.map(row=>row.receiptId)).toEqual(['board-facts','board-facts']);
  expect(rows[0]!.message).not.toContain('Public Event');
  expect(rows[1]!.message).toContain('Public Event');
  expect(rows.every(row=>row.locations?.[0]?.id==='shinto')).toBe(true);
});
const match=(logs:MatchSessionLogEntry[],revision:number)=>({logs,phase:'battle',priorityPlayerId:'p1',view:{revision}} as MatchClientState);
it('names public cards, actors, actual effects and targets in order without leaking private names or reusing the same terminal',()=>{
  const rows=read(action,action,power);
  expect(rows).toHaveLength(4);
  const text=journalSpeech(rows);
  expect(text).toContain('甲 打出《黄金鹿与暴风夜》 → 甲 暗置打出一张牌');
  expect(text).toContain('涉及 乙、新都、《力量攻击 5》 · 部分效果被抵抗 · 乙 技能战果 +1');
  expect(text).toContain('乙 响应《力量攻击 5》 · 效果被抵抗');
  expect(text).not.toMatch(/secret|hidden|暗牌秘密|p1|chain:1/);
  expect(recentJournalEffects([{kind:'chain_node_updated',eventId:'e',seq:1,chainId:'chain:1',nodeId:'chain:1:n1',
    resolutionStatus:'resolved',effectOutcome:'partial'}],ctx,new Set(rows.flatMap(r=>r.settledNodes??[])))).toEqual([]);
});
it('separates battle outcome, paid victory, location and recon from unrelated skill points and rolled totals',()=>{
  const logs=read(entry('a','battle_resolved',{battlefieldId:'shinto',winnerPlayerIds:['p1']}),
    entry('b','battle_scored',{battlefieldId:'shinto',winAwards:[{playerId:'p1',amount:1}],scoringBreakdown:[
      {playerId:'p1',vpDelta:99,reasons:[{source:'competition_vp',label:'shinto.competition',value:3},
        {source:'skill',label:'secret',value:95}]}]}),
    entry('c','recon_reward_scored',{playerId:'p2',vpDelta:3,reasons:[
      {source:'recon_vp',label:'recon.scout',value:2},{source:'recon_vp',label:'secret',value:1}]}));
  expect(logs.map(r=>r.message)).toEqual(['新都 · 甲 获胜','新都 · 胜利与地点战果 +4 战果（胜利 +1、竞争 +3）','侦察 · 基础侦察 +2 战果']);
  expect(buildRoundSummaries({logs,currentRound:1,battles:[]})[0].vpChanges.map(r=>r.delta)).toEqual([4,2]);
});
it('does not replay history; shows live priority, public source, and committed notices on a new log cursor only',()=>{
  const before=match([action],1),after=match([action,power],2);
  expect(journalTurn(before,ctx)).toBe('战斗 · 甲 正在决定是否发动能力');
  before.phase='action'; expect(journalTurn(before,ctx)).toBe('行动 · 甲 正在选择行动');
  before.view.activeChain={chainId:'c',resolvingNodeId:'n',nodes:[{nodeId:'n',kind:'response',status:'waiting',actorPlayerId:'p2',
    sourceCardInstanceId:'s',responseCardInstanceId:'hidden'}]};
  expect(journalTurn(before,ctx)).toBe('行动 · 乙正在决定是否响应');
  const screen=render(<JournalTicker match={before} rows={read(action)}/>);
  expect(screen.container.textContent).toBe('');
  screen.rerender(<JournalTicker match={after} rows={read(action,power)}/>);
  expect(screen.container.textContent).toContain('部分效果被抵抗');
  expect(screen.container.innerHTML).not.toMatch(/暗置打出|暗牌秘密|secret|selectedIds|chain:1/);
  screen.rerender(<JournalTicker match={before} rows={read(action)}/>);
  expect(screen.container.textContent).toBe('');
});

it('keeps signed actual mana receipts and ignores unknown resource labels',()=>{
  const log=entry('mana','dispatch_ok',{tableJournal:[
    {kind:'passive',actor:'p1',source:'s',players:['p2'],outcome:'no_change',deltas:[
      {player:'p2',amount:2,resource:'mana'},{player:'p2',amount:17,resource:'private'}]},
  ]});
  expect(journalSpeech(read(log))).toContain('乙 魔力 +2');
  expect(journalSpeech(read(log))).not.toMatch(/17|未记录到效果变化/);
});
it('shows public event name and credited pool, not hidden event identities',()=>{
  const placement={eventCardId:'def:public',locationId:'shinto',visibility:{scope:'public'}};
  const match={round:1,currentEventPlacements:[
    {key:'event',visibility:'public',locationId:'shinto',definitionId:'def:public',name:'归家之路',poolVp:3},
  ]} as MatchClientState;
  const rows=adaptTraceableLogs({...ctx,match,rawLogs:[
    entry('e','event_revealed',{placement}),
    entry('h','event_placed',{placement:{...placement,visibility:{scope:'owner'}}}),
  ]});
  expect(rows.map(row=>row.message)).toEqual(['新都 · 事件翻开 《归家之路》 · 奖池 3 战果']);
});

it('keeps public commitments but hides routine cleanup and zero draws',()=>{
  const rows=read(entry('bid','deployment_bid_paid',{playerId:'p1',locationId:'shinto',bid:2}),
    entry('burial','nitocris_event_buried',{playerId:'p2',printedVp:4,ownVpReduction:1}),
    entry('empty','cards_drawn',{playerId:'p1',drawCount:0}),
    entry('cleanup','attack_area_card_discarded',{}));
  expect(rows.map(r=>r.message)).toEqual(['新都 · 部署竞价支付 2 战果','埋葬事件 · 印刷战果 4 · 自身战果减少 1']);
});

it('retains projected plays across a sliding raw window, removes stale inspection and resets on scope/restore/gap',()=>{
 const start={...match([action,power],1),round:1};
 const history=retainJournal(undefined,'a',start,ctx);
 const ops=Array.from({length:79},(_,i)=>entry('op'+i,'priority_changed',{}));
 const next={...match([power,...ops],2),round:2};
 const dark={...ctx,cardsById:new Map()};
 const held=retainJournal(history,'a',next,dark);
 expect(held.rows.map(row=>row.message)).toEqual(history.rows.map(row=>row.message));
 expect(held.rows.some(r=>r.sourceCard || r.affectedCards?.length)).toBe(false);
 expect(buildRoundSummaries({logs:held.rows,currentRound:2,battles:[]}).map(r=>r.round)).toEqual([2,1]);
 for (const [scope,logs] of [['b',ops],['a',[...ops,entry('restore','replay_restored',{})]],['a',[ops[0]]]] as const)
   expect(retainJournal(held,scope,{...next,logs:[...logs]},ctx).rows).toHaveLength(0);
});

it('pins historical event value, records only the confirmed public event activation, and never expands dark copies',()=>{
  const open={eventCardId:'day',locationId:'shinto',victoryPoints:3,visibility:{scope:'public'}};
  const snapshot={round:1,currentEventPlacements:[{key:'k',locationId:'shinto',visibility:'public',definitionId:'day',name:'入夜',poolVp:6}]} as MatchClientState;
  const rawLogs=[entry('E','event_placed',{placement:open,publicEventName:'入夜'}),
    entry('D','event_placed',{placement:{...open,visibility:{scope:'hidden_until_trigger'}}}),
    entry('A','dispatch_ok',{tableJournal:[{kind:'event_activation',actor:'p2',eventName:'时来运转',locations:['shinto']}]})];
  for (const round of [1,2]) {
    const rows=adaptTraceableLogs({...ctx,rawLogs,match:{...snapshot,round}});
    expect(rows.map(r=>r.message)).toEqual(['新都 · 事件揭晓 《入夜》 · 奖池 3 战果','发动事件《时来运转》 · 新都']);
  }
});
it('announces only confirmed public visual terminals in sequence without replaying a shared log anchor',()=>{
  const ev={kind:'chain_node_updated' as const,seq:2,eventId:'e',chainId:'c',nodeId:'n',actorPlayerId:'p1',
    cardInstanceId:'s',effectOutcome:'applied' as const,resolutionStatus:'resolved' as const,publicAbilityNumber:2,targetPlayerIds:['p2']};
  const recent=recentJournalEffects([{...ev,nodeId:'hidden',eventId:'h',seq:3,visibility:'owner_only'},ev],ctx);
  expect(recent.filter(r=>r.visualSpeech)).toHaveLength(1);
  const before={...match([action],1),latestVisualEventSeq:1};
  const after={...before,latestVisualEventSeq:3};
  const props={players:ctx.playerLabelById,locations:ctx.locationLabelById,rows:read(action)};
  const page=render(<JournalTicker match={before} {...props}/>);
  page.rerender(<JournalTicker match={after} recentEffects={recent} {...props}/>);
  expect(page.container.textContent).toContain('甲 · 《黄金鹿与暴风夜》（第2项） · 效果生效 · 涉及 乙');
  page.unmount();
});
it('captures later settlement once without re-announcing the entire situation',()=>{
 const s={id:'s',name:'转机',rulesText:'',manaRecovery:0,effects:[{id:'e',sourceId:'s',kind:'event' as const,
   label:'新都明置事件 +1',detail:'',status:'pending' as const}]};
 const before={...match([action],1),round:1,currentSituation:s};
 const after={...before,currentSituation:{...s,effects:[{...s.effects[0],status:'resolved' as const}]}};
 const a=retainJournal(undefined,'a',before,ctx),b=retainJournal(a,'a',after,ctx);
 expect(retainJournal(b,'a',after,ctx).rows.filter(row=>row.type==='situation_resolved').map(row=>row.message))
   .toEqual(['局势结算 · 《转机》 · 新都明置事件 +1']);
 const props={players:ctx.playerLabelById,locations:ctx.locationLabelById,rows:read(action)};
 const page=render(<JournalTicker match={before} {...props}/>);
 page.rerender(<JournalTicker match={after} {...props}/>);
 expect(page.container.textContent).toContain('局势结算 · 转机 · 新都明置事件 +1');
 page.unmount();
});

it('shares battle power, co-winners and signed award components without treating the listed subtotal as all game VP',()=>{
 const field={battlefieldId:'shinto'};
 const resolved=entry('b','battle_resolved',{...field,winnerPlayerIds:['p1','p2'],
   participantBreakdowns:[{playerId:'p1',basePower:10,totalModifier:-2,effectivePower:8},{playerId:'p2',effectivePower:8}]});
 const scored=entry('s','battle_scored',{...field,winAwards:[{playerId:'p1',amount:2}],
   specialAwards:[{playerId:'p1',reasons:[
     {source:'battle_vp',label:'event.witch_on_the_holy_night.sleep_not_laugh.individual_event_vp',value:3},
     {source:'battle_vp',label:'event.midsummer.vast_ocean.sole_winner_bonus',value:2},
     {source:'battle_vp',label:'nitocris.egyptian_magic',value:-4},
     {source:'battle_vp',label:'other_unattributed',value:99},
     {source:'skill',label:'nitocris.egyptian_magic',value:-333},
   ]}]});
 const recon=entry('r','recon_reward_scored',{playerId:'p2',vpDelta:88,reasons:[
   {source:'recon_vp',label:'recon.scout',value:2},{source:'recon_vp',label:'akasha.s3.recon',value:1},
 ]});
 const rows=read(resolved,scored,recon);
 const beats=readBeats(match([resolved,scored,recon],1),[resolved,scored,recon],{players:ctx.playerLabelById,locations:ctx.locationLabelById});
 expect(beats.map(b=>b.kind)).toEqual(['power','winner','award','award']);
 expect(beats[0].text).toBe('甲 10 -2 → 8　/　乙 8');
 expect(beats[1].text).toBe('甲、乙 共同获胜');
 expect(rows[0].message).toContain(beats[0].text);
 expect(rows[1].message).toContain(beats[1].text);
 expect(beats[2].text).toBe('甲 +3 战果（胜利 +2、事件个体加分 +3、广阔海洋独胜加分 +2、埋葬事件扣分 -4）');
 expect(beats[3].text).toBe('乙 +3 战果（侦察 +2、神职特权 +1）');
 expect(rows[2].message).toContain(beats[2].text.slice(2));
 expect(rows[3].message).toContain(beats[3].text.slice(2));
 expect(rows.slice(2).map(row=>row.award)).toEqual([3,3]);
});

it('names the committed Remote Operation victory bonus in both the battle journal and the award beat',()=>{
 const scored=entry('remote-bonus','battle_scored',{battlefieldId:'shinto',winAwards:[{playerId:'p1',amount:2}],
   specialAwards:[{playerId:'p1',reasons:[{source:'battle_vp',label:'basic.preparation.win_bonus',value:2}]}]});
 const [row]=read(scored);
 const [beat]=readBeats(match([scored],1),[scored],{players:ctx.playerLabelById,locations:ctx.locationLabelById});
 expect(row?.award).toBe(4);
 expect(row?.message).toContain('远隔操作 +2');
 expect(beat?.text).toContain('远隔操作 +2');
});

it('does not confuse committed power/defeat with mana or elimination on the public desk',()=>{
 const rows=read(entry('power-defeat','dispatch_ok',{tableJournal:[
   {kind:'passive',actor:'p1',source:'s',deltas:[{player:'p1',resource:'power',amount:5}]},
   {kind:'resolution',actor:'p1',source:'a',players:['p2'],locations:['shinto'],defeatedPlayers:['p2','private']},
 ]}));
 const speech=journalSpeech(rows);
 expect(speech).toContain('甲 合计威力 +5');
 expect(speech).toContain('乙 受到效果败北');
 expect(speech).not.toMatch(/魔力|淘汰|private/);
});

it('renders committed true-name, Ruler spend and Xiang Yu reaction without guessing ordinary balances',()=>{
  const rows=read(entry('2a2-reveal','dispatch_ok',{tableJournal:[{kind:'true_name_revealed',actor:'p1'}]}),
    entry('2a2-lock','dispatch_ok',{tableJournal:[{kind:'ruler_seal_spent',actor:'p1',players:['p2'],bindingId:'private-binding'}]}),
    entry('2a2-reaction','reaction_counter_changed',{tableJournal:[
      {kind:'reaction_counter_changed',actor:'p2',deltas:[{player:'p2',resource:'reaction',amount:1}]},
      {kind:'reaction_counter_changed',actor:'p2',deltas:[{player:'p2',resource:'reaction',amount:-3}]},
      {kind:'reaction_counter_changed',actor:'p2',deltas:[{player:'p1',resource:'reaction',amount:3}]},
    ]}));
  expect(rows.map(r=>r.message)).toEqual(['真名解放','耗用 1 枚裁决者令咒 · 涉及 乙','【反应】 +1','【反应】 -3']);
  expect(rows[1]?.targets).toEqual([{id:'p2',label:'乙'}]);
  expect(JSON.stringify(rows)).not.toContain('private-binding');
});

it('names a committed public closure after the closed card leaves the public card catalog',()=>{
  const [row]=read(entry('closed','dispatch_ok',{tableJournal:[{
    kind:'resolution',actor:'p1',source:'s',players:['p2'],cards:['left-table'],
    closedCards:[{instanceId:'left-table',cardName:'公开技能'},{instanceId:'not-closed',cardName:'未选暗牌'}],
  }]}));
  expect(row?.message).toContain('关闭《公开技能》');
  expect(row?.message).not.toContain('未选暗牌');
  expect(row?.affectedCards).toEqual([]);
});

it('keeps committed situation mana in history without announcing it',()=>{
  const fact=(id:string,playerId:string,before:number,after:number,delta:number,audience='public')=>({
    id,stage:'situation',source:{kind:'situation',id:'s1',name:'魔力回流'},playerId,audience,
    change:{kind:'resource',resource:'mana',before,after,delta},
  });
  const log=entry('s','situation_applied',{name:'魔力回流',mana:5,automaticFacts:[
    fact('s:1','p1',11,12,1),fact('s:2','p2',12,12,0),fact('s:bad','p2',12,12,99),
    fact('s:private','p1',2,4,2,'owner'),
  ]});
  const rows=read(log);
  expect(rows.map(r=>r.message)).toEqual(['局势生效 · 《魔力回流》','《魔力回流》 · 魔力 +1','《魔力回流》 · 魔力 +2']);
  expect(journalSpeech(rows)).toBe('');
  expect(journalSpeech(rows)).not.toMatch(/\+2|\+5|99/);
  const beats=readBeats(match([log],1),[log],{players:ctx.playerLabelById,locations:ctx.locationLabelById},rows);
  expect(beats.map(b=>b.text)).toEqual([]);
});

it('uses one canonical settlement row and beat when a deployment receipt also has a legacy bid value',()=>{
  const log=entry('d','deployment_bid_paid',{playerId:'p1',locationId:'shinto',bid:7,automaticFacts:[{
    id:'deploy:bid:p1',stage:'deployment',source:{kind:'location',id:'shinto',name:'新都地利竞价'},playerId:'p1',audience:'public',
    change:{kind:'resource',resource:'vp',before:10,after:8,delta:-2},
  }]});
  const rows=read(log);
  expect(rows.map(r=>r.message)).toEqual(['《新都地利竞价》 · 战果 -2']);
  const beats=readBeats(match([log],1),[log],{players:ctx.playerLabelById,locations:ctx.locationLabelById},rows);
  expect(beats.map(b=>b.text)).toEqual(['甲 《新都地利竞价》 · 战果 -2']);
});

it('replaces only named legacy receipts and announces actual automatic defeat and power',()=>{
  const old=entry('old','deployment_bid_paid',{playerId:'p1',locationId:'shinto',bid:7});
  const keep=entry('keep','deployment_bid_paid',{playerId:'p1',locationId:'shinto',bid:3});
  const automatic=entry('automatic','automatic_settlement',{replacesLogIds:['old'],automaticFacts:[
    {id:'a:defeat',stage:'battle',source:{kind:'ability',id:'s1',name:'雷电'},playerId:'p2',audience:'public',
      change:{kind:'defeat',locationId:'shinto'}},
    {id:'a:power',stage:'battle',source:{kind:'ability',id:'s1',name:'雷电'},playerId:'p2',audience:'public',
      change:{kind:'resource',resource:'power',before:3,after:5,delta:2}},
  ]});
  const rows=read(old,keep,automatic);
  const beats=readBeats(match([old,keep,automatic],1),[old,keep,automatic],{players:ctx.playerLabelById,locations:ctx.locationLabelById},rows);
  for(const text of [journalSpeech(rows),beats.map(b=>b.text).join(' · ')]){
    expect(text).not.toContain('7 战果');
    expect(text).toContain('3 战果');
    expect(text).toContain('新都');
    expect(text).toContain('败北');
    expect(text).toContain('威力 +2');
  }
});


it('records an actor-only authoritative hidden true-name fact without exposing an identity', () => {
  const rows = read(entry('p04-conceal', 'dispatch_ok', { tableJournal: [{ kind: 'true_name_hidden', actor: 'p1' }] }))
    .filter(row => row.type === 'ability_true_name_hidden');
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    type: 'ability_true_name_hidden', category: 'ability', actorPlayerId: 'p1', message: '隐藏真名',
  });
});


it('reports the committed one-card exchange without naming either card', () => {
  const rows = read(entry('p06-exchange','dispatch_ok',{tableJournal:[{kind:'cards_exchanged',actor:'p1',players:['p1','p2'],count:1}]}))
    .filter(row => row.type === 'ability_cards_exchanged');
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ actorPlayerId:'p1', message:'交换 1 张牌' });
  expect(rows[0].impactBySeat?.p2).toBe('甲与你交换了 1 张牌');
  expect(rows[0]?.affectedCards ?? []).toEqual([]);
});

it('announces only the committed deck rebuild count and named identity, not underlying card IDs', () => {
  const rows=read(entry('p09','automatic_settlement',{automaticFacts:[
    {id:'deck',stage:'preparation',source:{kind:'rule',id:'exact_deck_rebuild'},playerId:'p1',audience:'public',
      change:{kind:'deck_rebuild',count:12,cards:['private-card']}},
    {id:'identity',stage:'cleanup',source:{kind:'ability',id:'p2-akiha'},playerId:'p2',audience:'public',
      change:{kind:'identity',identity:'red_vermilion'}},
    {id:'empty',stage:'preparation',source:{kind:'rule',id:'exact_deck_rebuild'},playerId:'p1',audience:'public',
      change:{kind:'deck_rebuild',count:0}},
  ]}));
  expect(rows.map(r=>r.message)).toEqual(['重建牌库：12 张牌','转为红赤朱']);
  expect(journalSpeech(rows)).not.toContain('private-card');
});

it('keeps round-start refills to three quiet but still announces extra and ability draws', () => {
  const prepare = (id: string, round: number, handLimit: number) => ({
    ...entry(id,'cards_drawn',{playerId:'p1',handLimit,automaticFacts:[
      {id:id+':draw',stage:'preparation',source:{kind:'rule',id:'preparation.draw'},playerId:'p1',audience:'public',
        change:{kind:'draw',count:2}},
    ] }), round, phase:'round_start' as const,
  });
  const start=prepare('opening',1,3);
  const next=prepare('later',2,3);
  const bonus=prepare('extra',2,5);
  const skill={...entry('skill-draw','automatic_settlement',{automaticFacts:[
    {id:'ability:draw',stage:'action',source:{kind:'ability',id:'skill.source',name:'额外抽牌'},playerId:'p2',audience:'public',
      change:{kind:'draw',count:1}},
  ]}),round:2};
  const logs=[start,next,bonus,skill];
  const rows=read(...logs);
  expect(rows.filter(r=>r.type==='automatic_draw')).toHaveLength(4);
  const speech=journalSpeech(rows);
  expect(speech.split('抽取 2 张牌')).toHaveLength(2);
  expect(speech).toContain('《额外抽牌》 · 抽取 1 张牌');
  expect(readBeats(match(logs,2),logs,{players:ctx.playerLabelById,locations:ctx.locationLabelById},rows)
    .map(beat=>beat.id)).toEqual(['automatic:extra:draw:automatic','automatic:ability:draw:automatic']);
});

it('mounts at most the newest 80 action rows until the viewer expands authorized earlier records',()=>{
  const logs = Array.from({length:167},(_,i)=>({
    id:`row:${i+1}`, message:`行动 ${i+1}`, type:'public', round:i<100?1:2, category:'action' as const,
  }));
  const ui=render(<V3ActionLogTrace logs={logs}
    passiveLogs={[]} recentEffects={[{id:'fresh-effect', message:'新效果', type:'public', category:'action'}]}
    battleRecords={[]} roundSummaries={[]} freshLogIds={new Set()}
    onInspectCard={()=>{}} onTraceLocate={()=>{}}/>);
  const rows=()=>within(ui.getByLabelText('近期行动记录')).getAllByRole('listitem');
  expect(rows()).toHaveLength(80);
  expect(rows()[0]?.textContent).toContain('行动 167');
  expect(rows()[79]?.textContent).toContain('行动 88');
  expect(ui.queryByText('新效果')).toBeNull();
  fireEvent.click(ui.getByText(/近期效果 ·/));
  expect(ui.getByText('新效果')).toBeTruthy();
  expect(rows()).toHaveLength(79);
  fireEvent.click(ui.getByRole('button',{name:/展开更早记录/}));
  expect(rows()).toHaveLength(159);
  fireEvent.click(ui.getByRole('button',{name:/展开更早记录/}));
  expect(rows()).toHaveLength(167);
  expect(rows()[166]?.textContent).toContain('行动 1');
  fireEvent.click(ui.getByRole('button',{name:/收起更早记录/}));
  expect(rows()).toHaveLength(79);
  fireEvent.change(ui.getByLabelText('按内容筛选战报'),{target:{value:'battle'}});
  expect(ui.queryByRole('button',{name:/展开更早记录/})).toBeNull();
});

it('does not render an unchanged trace row again when a different receipt is appended',()=>{
  let reads=0;
  const held={
    id:'unchanged',type:'public',
    get message(){reads++; return '历史行动';},
  };
  const props={passiveLogs:[],battleRecords:[],roundSummaries:[],
    onInspectCard:()=>{},onTraceLocate:()=>{}};
  const ui=render(<V3ActionLogTrace {...props} logs={[held]} freshLogIds={new Set()}/>);
  expect(ui.getByText('历史行动')).toBeTruthy();
  reads=0;
  ui.rerender(<V3ActionLogTrace {...props} logs={[held,{id:'new',type:'public',message:'新行动'}]}
     freshLogIds={new Set(['new'])}/>);
  expect(ui.getByText('新行动')).toBeTruthy();
  expect(reads).toBe(0);
});

it('keeps the journal view generation for ordinary appends, not for replay or viewer changes',()=>{
  const first=retainJournal(undefined,'room:viewer-a',{...match([action],10),round:1},ctx);
  const next=retainJournal(first,'room:viewer-a',{...match([action,power],11),round:1},ctx);
  expect(next.generation).toBe(first.generation);
  expect(next.rows[0]).toBe(first.rows[0]);
  const restart=entry('restore','replay_restored',{});
  const restored=retainJournal(next,'room:viewer-a',{...match([action,power,restart],12),round:1},ctx);
  expect(restored.generation).toBeGreaterThan(next.generation);
  const other=retainJournal(restored,'room:viewer-b',{...match([action,power,restart],12),round:1},ctx);
  expect(other.generation).toBeGreaterThan(restored.generation);
});
it('renders the committed public source after its face leaves view, keeping each affected balance ordered once',()=>{
  const log=entry('receipt:gate','dispatch_ok',{tableJournal:[{kind:'resolution',actor:'p1',source:'gone',
    publicSourceName:'Gate of Skye',players:['p2','p1'],outcome:'applied',deltas:[
      {player:'p2',resource:'mana',amount:-3},{player:'p1',resource:'mana',amount:3}]}]});
  const rows=read(log,log);
  expect(rows).toHaveLength(1);
  expect(rows[0]!.message).toMatch(/Gate of Skye.*-3.*\+3/);
  expect(rows[0]!.sourceCard).toBeUndefined();
});

it('names Waver Investigation and its actual target without naming any private card',()=>{
  const rows=read(entry('waver','dispatch_ok',{tableJournal:[{kind:'waver_investigation_topdeck',actor:'p1',players:['p2'],count:1}]}));
  const row=rows.find(r=>r.type==='ability_waver_investigation_topdeck');
  expect(row).toMatchObject({actorPlayerId:'p1',category:'ability',targets:[{id:'p2'}]});
  expect(journalSpeech(rows)).toContain('甲 韦伯发动《调查》，将乙的 1 张手牌放回其牌库顶');
  expect(row?.message).toContain('调查');
  expect(row?.message).toContain('1 张手牌');
  expect(row?.affectedCards??[]).toEqual([]);
});

it('renders owner-only darkening and category bans in the journal, never in table speech', () => {
  const rows = read(entry('private-effects','dispatch_ok',{tableJournal:[
    {kind:'resolution',actor:'p1',players:['p2'],privateAbility:'skill_turned_face_down',publicSourceName:'Olcott',affectedCardName:'Private Face'},
    {kind:'resolution',actor:'p1',players:['p2'],privateAbility:'opponent_category_banned',publicSourceName:'Benkei',bannedCategory:'seal',expiresAtRound:4},
  ]}));
  expect(rows).toHaveLength(2);
  expect(rows[0]?.message).toMatch(/Olcott.*Private Face/);
  expect(rows[1]?.message).toContain('Benkei');
  expect(rows.every(row=>row.privateOnly)).toBe(true);
  expect(journalSpeech(rows)).toBe('');
});

it('保留公开来源归属与不同收付人；旧档缺失的来源不猜',()=>{
 const auto=entry('auto','automatic_settlement',{automaticFacts:[{id:'fact1',audience:'public',playerId:'p2',affectedPlayerIds:['p2'],source:{kind:'ability'},sourceCardName:'黄金鹿',sourceOwnerPlayerId:'p1',sourceControllerPlayerId:'p1',change:{kind:'resource',resource:'mana',before:4,after:2,delta:-2}}]});
 const cmd=entry('cmd','dispatch_ok',{tableJournal:[{kind:'resolution',actor:'p2',publicSourceName:'黄金鹿',sourceOwnerPlayerId:'p1',players:['p1','p2'],deltas:[{player:'p1',resource:'mana',amount:2},{player:'p2',resource:'mana',amount:-2}]}]});
 const [aa]=read(auto),[cc]=read(cmd);
 expect(aa.message).toContain('甲的《黄金鹿》');expect(aa.message).toContain('魔力 -2');expect(aa.actorLabel).toBe('乙');
 expect(cc.message).toContain('甲的《黄金鹿》');expect(cc.message).toContain('甲 魔力 +2');expect(cc.message).toContain('乙 魔力 -2');
});

it('keeps owner-only Sion experience alongside committed non-experience receipts',()=>{
  const xp={id:'sion-test-xp',audience:'owner',playerId:'p1',sourceOwnerPlayerId:'p1',
    source:{kind:'ability',id:'gym',name:'迦勒底·体育馆'},sourceCardName:'迦勒底·体育馆',
    change:{kind:'sion_experience',before:1,after:2,delta:1}};
  const receipt=entry('xp','automatic_settlement',{automaticFacts:[xp]});
  const bad=entry('bad-xp','automatic_settlement',{automaticFacts:[{...xp,id:'bad',change:{...xp.change,after:7}}]});
  const rows=read(action,receipt,receipt,bad);
  expect(rows.filter(row=>row.type==='automatic_sion_experience')).toEqual([
    expect.objectContaining({message:'《迦勒底·体育馆》获得 1 点经验，当前共 2 点',privateOnly:true}),
  ]);
  expect(journalSpeech(rows)).not.toContain('当前共 2 点');
  expect([...sionExperienceCues([receipt,receipt,bad],'p1')]).toEqual([['gym',{key:xp.id,delta:1}]]);
  expect(sionExperienceCues([receipt],'p2').size).toBe(0);
  expect(sionExperienceCues([], 'p1').size).toBe(0);
  expect(rows.some(row=>row.receiptId===action.id)).toBe(true);
});

it('names verified terrain separately from total power in the action journal',()=>{
 const log=entry('terrain','dispatch_ok',{tableJournal:[{kind:'activation',actor:'p1',source:'s',outcome:'applied',deltas:[{player:'p1',resource:'terrain',amount:5}]}]});
 expect(journalSpeech(read(log))).toContain('地利 +5');
 expect(journalSpeech(read(log))).not.toContain('合计威力');
});

it('renders public random_hand_discard observations with discarded card names',()=>{
 const selfLog=entry('rf-self','dispatch_ok',{tableJournal:[{kind:'random_hand_discard',actor:'p1',target:'p1',cardName:'敏捷攻击2',sourceName:'时来运转'}]});
 const oppLog=entry('rf-opp','dispatch_ok',{tableJournal:[{kind:'random_hand_discard',actor:'p1',target:'p2',cardName:'幸运',sourceName:'疾风驰骋'}]});
 expect(read(selfLog).map(r=>r.message)).toEqual(['随机弃置了《敏捷攻击2》（时来运转）']);
 expect(read(oppLog).map(r=>r.message)).toEqual(['使 乙 随机弃置了《幸运》（疾风驰骋）']);
});

it('shows a private committed activation denial without displaying an opaque target or any card identity',()=>{
  const rows=read(entry('blocked-dark','dispatch_ok',{tableJournal:[
    {kind:'resolution',actor:'p1',privateAbility:'facedown_activation_forbidden'},
  ]}));
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({privateOnly:true,actorPlayerId:'p1'});
  expect(rows[0]?.message).toContain('\u7981\u6b62\u6fc0\u6d3b');expect(rows[0]?.message).toContain('\u5df2\u6d88\u8017');
  expect(rows[0]?.affectedCards??[]).toEqual([]);
  expect(journalSpeech(rows)).toBe('');
});

it('names the committed Rock and public location once without reading hidden event identity or reward',()=>{
  const log=entry('india-rock','dispatch_ok',{tableJournal:[
    {kind:'india_rock_event_removed',actor:'p2',locationId:'shinto',count:1}
  ]});
  const rows=read(log,log).filter(row=>row.type==='ability_india_rock_event_removed');
  expect(rows).toHaveLength(1);
  expect(rows[0]!.message).toBe('\u3010\u795e\u4e4b\u7a7a\u5ca9\u3011\uff1a\u65b0\u90fd 1 \u5f20\u4e8b\u4ef6\u724c\u79fb\u51fa\u6e38\u620f');
  expect(read(entry('bad-rock','dispatch_ok',{tableJournal:[
    {kind:'india_rock_event_removed',actor:'p2',locationId:'unknown',count:1},
    {kind:'india_rock_event_removed',actor:'p2',locationId:'recon',count:1},
    {kind:'india_rock_event_removed',actor:'p2',locationId:'shinto',count:2}
  ]})).filter(row=>row.type==='ability_india_rock_event_removed')).toEqual([]);
});

it('reports the exact anonymous Cold Storage removal once without reading any hidden identity',()=>{
  const log=entry('cold-storage','dispatch_ok',{tableJournal:[{kind:'cold_storage_card_removed',actor:'p2',count:1}]});
  const rows=read(log,log).filter(row=>row.type==='ability_cold_storage_card_removed');
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({actorPlayerId:'p2',message:'\u3010\u5c38\u4f53\u51b7\u85cf\u3011\uff1a\u5c06 1 \u5f20\u6697\u7f6e\u653b\u51fb\u79fb\u51fa\u6e38\u620f'});
  expect(rows[0]!.affectedCards??[]).toEqual([]);
  const invalid=entry('bad-cold-storage','dispatch_ok',{tableJournal:[
    {kind:'cold_storage_card_removed',actor:'p2',count:2},
    {kind:'cold_storage_card_removed',actor:'p2',count:1,cardInstanceId:'hidden'},
    {kind:'cold_storage_card_removed',actor:'p2',count:1,attribute:'secret'},
    {kind:'cold_storage_card_removed',actor:'p2',count:1,slot:1},
    {kind:'cold_storage_card_removed',actor:'missing',count:1},
  ]});
  expect(read(invalid).filter(row=>row.type==='ability_cold_storage_card_removed')).toEqual([]);
});

it('renders a public anonymous servant retirement once, never a player elimination or a source identity',()=>{
  const fact={id:'retired:1',stage:'battle',source:{kind:'rule',id:'servant.retired'},playerId:'p1',audience:'public',change:{kind:'identity',identity:'servant_retired'},affectedPlayerIds:['p1']};
  const log=entry('retired','automatic_settlement',{automaticFacts:[fact]});
  const rows=read(log,log).filter(row=>row.type==='automatic_servant_retired');
  expect(rows).toHaveLength(1);expect(rows[0]).toMatchObject({actorPlayerId:'p1',message:'\u4ece\u8005\u5df2\u9000\u573a'});
  expect(read(entry('bad-retired','automatic_settlement',{automaticFacts:[
    {...fact,id:'bad-owner',audience:'owner'}, {...fact,id:'bad-source',source:{kind:'rule',id:'servant.retired',name:'secret'}},
    {...fact,id:'bad-card',sourceCardName:'secret'}, {...fact,id:'bad-stage',stage:'action'},
    {...fact,id:'bad-actor',playerId:'unknown'}, {...fact,id:'bad-affected',affectedPlayerIds:['p2']}, {...fact,id:'bad-extra',change:{...fact.change,sourceCardId:'hidden'}},
  ]})).filter(row=>row.type==='automatic_servant_retired')).toEqual([]);
});

it('reports a public temporary departure once from its former location without exposing an attack or a destination',()=>{
 const fact={id:'offboard:1',stage:'action',source:{kind:'rule',id:'player.offboard'},playerId:'p1',audience:'public',change:{kind:'board_departure',from:'shinto'},affectedPlayerIds:['p1']};
 const log=entry('offboard','dispatch_ok',{automaticFacts:[fact]});
 const rows=read(log,log).filter(row=>row.type==='automatic_board_departure');
 expect(rows).toHaveLength(1);expect(rows[0]).toMatchObject({actorPlayerId:'p1',locationId:'shinto',message:'\u79bb\u5f00'+ctx.locationLabelById.get('shinto')+'\uff0c\u6682\u79bb\u684c\u9762'});
 expect(read(entry('bad-offboard','dispatch_ok',{automaticFacts:[
  {...fact,id:'bad-owner',audience:'owner'},{...fact,id:'bad-stage',stage:'cleanup'},
  {...fact,id:'bad-source',source:{kind:'rule',id:'player.offboard',name:'private'}},
  {...fact,id:'bad-target',change:{...fact.change,target:'recon'}},
  {...fact,id:'bad-area',change:{...fact.change,from:'unknown'}},
  {...fact,id:'bad-actor',playerId:'unknown'},{...fact,id:'bad-affected',affectedPlayerIds:['p2']},
  {...fact,id:'bad-card',sourceCardName:'private'},
 ]})).filter(row=>row.type==='automatic_board_departure')).toEqual([]);
});

it('explains stronger excluded players before announcing the winner and keeps clauses in the journal',()=>{
  const battle=entry('result','battle_resolved',{battlefieldId:'shinto',winnerPlayerIds:['p2'],
    excludedPlayerIds:['p1'],verdicts:[{playerId:'p1',kind:'defeat',sources:[
      {name:'公开技能',controllerSeat:2,clause:'赋予目标败北。'},{name:'玩家能力'}]},
      {playerId:'p2',kind:'defeat',sources:[{name:'错误归因'}]}],
    participantBreakdowns:[{playerId:'p1',effectivePower:19,terrainOmittedBy:{name:'归家之路'},
      modifiers:[{source:'skill',label:'private.raw',origin:{name:'公开修正'},setTo:0,value:-1}]},
      {playerId:'p2',effectivePower:4}]});
  const rows=read(battle);
  const beats=readBeats({logs:[battle]} as MatchClientState,[battle],
    {players:ctx.playerLabelById,locations:ctx.locationLabelById},rows);
  expect(beats.map(b=>b.kind)).toEqual(['power','phase','winner']);
  const own=readBeats(match([battle],2),[battle],
    {players:ctx.playerLabelById,locations:ctx.locationLabelById,viewerPlayerId:'p1'},rows);
  expect(own[1]).toMatchObject({personalImpact:true,title:'新都 · 你的判定'});
  expect(own[1].text).toContain('不参与最高威力比较');
  expect(own[2].winnerPlayers).toEqual(['p2']);
  expect(beats[1].text).toContain('2 层');
  expect(beats[1].text).toContain('P2 · 《公开技能》');
  const speech=journalSpeech(rows);
  expect(speech).toContain('赋予目标败北。');
  expect(speech).toContain('《归家之路》 · 地利不计入');
  expect(speech).toContain('设为 0');
  expect(speech).not.toMatch(/错误归因|private.raw/);
});

it('separates received effects from acting, private owners and round boundaries',()=>{
  const logs=read(entry('effects','dispatch_ok',{tableJournal:[
    {kind:'resolution',actor:'p1',source:'s',sourceOwnerPlayerId:'p1',deltas:[{player:'p2',resource:'power',amount:-2}]},
    {kind:'resolution',actor:'p2',immunePlayers:['p2'],outcome:'applied'},
  ]}),entry('cleanup','automatic_settlement',{automaticFacts:[
    {id:'dispute',audience:'public',stage:'action',playerId:'p2',affectedPlayerIds:['p2'],
      source:{kind:'rule',id:'roche.betrayal.dispute',name:'主从争斗：赋予败北并弃置变节'},change:{kind:'cleanup',count:3}},
    {id:'board',audience:'public',stage:'cleanup',playerId:'board',affectedPlayerIds:[],
      source:{kind:'rule',id:'board.cleanup',name:'版图清理'},change:{kind:'cleanup',count:4}},
  ]}),entry('end','standard_round_end_resolved',{}));
  const legacy={id:'legacy',type:'ability_activated',message:'仅选择了目标',targetPlayerIds:['p2']};
  const token={id:'t',tone:'buff',labelZh:'护盾',cleanup:'while_source_active',stacks:1,visibility:'public'};
  const {container}=render(<V3ActionLogTrace logs={[...logs,legacy]} viewerPlayerId="p1" impactPlayers={[
    {id:'p1',label:'甲',tokens:[]},{id:'p2',label:'乙',tokens:[token,{...token,id:'secret',labelZh:'秘密',visibility:'owner_only'}]}
  ]} passiveLogs={[]} battleRecords={[]} roundSummaries={[]} freshLogIds={new Set()} onInspectCard={()=>{}} onTraceLocate={()=>{}}/>);
  const scope=within(container);
  const picker=scope.getByLabelText('查看玩家受到的影响');
  fireEvent.change(picker,{target:{value:'p2'}});
  expect(container.textContent).toContain('合计威力 -2');
  expect(container.textContent).toContain('无视败北');
  expect(container.textContent).toContain('主从争斗：赋予败北并弃置变节');
  expect(container.textContent).not.toContain('版图清理');
  expect(container.textContent).not.toContain('仅选择了目标');
  expect(container.textContent).toContain('来源失效');
  expect(container.textContent).not.toContain('秘密');
  expect(container.textContent).toContain('回合结束');
  fireEvent.change(picker,{target:{value:'p1'}});
  expect(container.textContent).not.toContain('合计威力 -2');
  expect(container.textContent).not.toContain('无视败北');
});

it('keeps committed effects alongside automatic facts once, without broadcasting private names',()=>{
 const log=entry('mix','dispatch_ok',{automaticFacts:[{id:'m1',audience:'public',playerId:'p2',affectedPlayerIds:['p2'],
   source:{kind:'rule'},change:{kind:'resource',resource:'mana',before:3,after:2,delta:-1}}],
   tableJournal:[{kind:'resolution',actor:'p1',deltas:[{player:'p2',amount:-2,resource:'power'}]},
    {kind:'resolution',actor:'p1',players:['p2'],privateAbility:'skill_turned_face_down',affectedCardName:'秘密卡名'}]});
 const rows=read(log);
 expect(rows).toHaveLength(3);
 const labels={players:ctx.playerLabelById,locations:ctx.locationLabelById};
 const beats=readBeats(match([log],2),[log],labels,rows);
 expect(beats.map(b=>b.text).join()).toMatch(/魔力 -1.*合计威力 -2/);
 expect(beats).toHaveLength(2);
 expect(JSON.stringify(beats)).not.toMatch(/秘密卡名|暗置/);
});
it.each(['seal','np','copy','dark'])('only notifies the affected seat for %s without private details or replay',kind=>{
 const log=entry('restricted','dispatch_ok',{tableJournal:[{kind:'resolution',actor:'p1',players:['p2'],
  privateAbility:kind==='dark'?'skill_turned_face_down':'opponent_category_banned',bannedCategory:kind,
  publicSourceName:'公开能力',affectedCardName:'秘密卡名'}]});
 const rows=read(log);
 const props={players:ctx.playerLabelById,locations:ctx.locationLabelById,rows,inline:true};
 for(const viewerPlayerId of [undefined,'p1','p2']){
  const ui=render(<JournalTicker {...props} viewerPlayerId={viewerPlayerId} match={match([action],1)}/>);
  ui.rerender(<JournalTicker {...props} viewerPlayerId={viewerPlayerId} match={match([action,log],2)}/>);
  if(viewerPlayerId==='p2'){
    expect(ui.container.textContent).toContain('仅你可见');
    expect(ui.container.textContent).toContain(({seal:'令咒',np:'宝具',copy:'复制牌',dark:'暗置'} as Record<string,string>)[kind]);
    expect(ui.container.textContent).toContain('公开能力');
  } else expect(ui.container.textContent).not.toContain('公开能力');
  expect(ui.container.innerHTML).not.toContain('秘密卡名');
  ui.unmount();
 }
 const loaded=render(<JournalTicker {...props} viewerPlayerId="p2" match={match([action,log],2)}/>);
 expect(loaded.container.textContent).not.toContain('公开能力');
 loaded.unmount();
});

it('only marks verified moved pawns and closed card owners, never other candidates',()=>{
 const log=entry('mov','dispatch_ok',{tableJournal:[
   {kind:'resolution',actor:'p1',players:['p1','p2'],moves:[
     {player:'p2',from:'shinto',to:'recon',pawn:'phantom'},
     {player:'p1',from:'shinto',to:'shinto',pawn:'body'}]},
   {kind:'resolution',actor:'p1',players:['p2'],cards:['a'],closures:[{player:'p2',card:'a',name:'力量攻击 5'}]},
 ]});
 const rows=read(log);
 expect(rows[0].message).toContain('乙的分身从新都移至侦察');
 expect(rows[1].message).toContain('乙的《力量攻击 5》被关闭');
 const later=adaptTraceableLogs({...ctx,cardsById:new Map(),rawLogs:[log]});
 expect(later[1].message).toEqual(rows[1].message);
 expect(rows.map(x=>x.impactIds)).toEqual([['p2'],['p2']]);
 const beats=readBeats(match([log],2),[log],{players:ctx.playerLabelById,locations:ctx.locationLabelById,viewerPlayerId:'p2'},rows);
 expect(beats.map(b=>b.title)).toEqual(['你受到影响','你受到影响']);
});

it('protects automatic effects from other seats in the personal queue',()=>{
 const auto=entry('cross','automatic_settlement',{automaticFacts:[{id:'c',audience:'public',playerId:'p2',affectedPlayerIds:['p2'],
   source:{kind:'ability'},sourceCardName:'黄金鹿',sourceOwnerPlayerId:'p1',sourceControllerPlayerId:'p1',
   change:{kind:'resource',resource:'mana',before:4,after:2,delta:-2}}]});
 const rows=read(auto);
 const beats=(viewerPlayerId?:string)=>readBeats(match([auto],2),[auto],{players:ctx.playerLabelById,locations:ctx.locationLabelById,viewerPlayerId},rows);
 expect(beats('p2')[0]).toMatchObject({title:'你受到影响',personalImpact:true});
 expect(beats('p1')[0].personalImpact).toBeFalsy();
 expect(beats()[0].personalImpact).toBeFalsy();
});

it.each(['seal','np','copy'])('shows %s restrictions once with or without a private receipt', kind => {
  const log=entry('ban','dispatch_ok',{tableJournal:[{kind:'resolution',actor:'p1',players:['p2'],
    privateAbility:'opponent_category_banned',bannedCategory:kind,publicSourceName:'公开能力'}]});
  const token={id:'aura.benkei.forbid_'+kind,labelZh:'限制',summaryZh:'仁王立姿',stacks:1,tone:'debuff',
    visibility:'public',cleanup:'expire_at_round_end',expiresAtRound:1,iconKey:'seal'};
  for (const receipt of [false,true]) {
    const props={players:ctx.playerLabelById,locations:ctx.locationLabelById,rows:read(action,log),inline:true,viewerPlayerId:'p2'};
    const view=(revision:number)=> {
      const state=match(receipt && revision===2?[action,log]:[action],revision);
      return <JournalTicker {...props} match={{...state,view:{revision,players:[{id:'p2',tokens:revision===1?[]:[token]}]}} as MatchClientState}/>;
    };
    const page=render(view(1));
    page.rerender(view(2));
    expect(page.container.textContent).toContain(receipt?'仅你可见':'仁王立姿');
    expect(page.container.querySelector('.fd-beat button')?.textContent).toBe('跳过');
    page.unmount();
  }
});

it('announces a new restriction only to its affected viewer, without replaying stable or restored state', () => {
  const token = {id:'aura.skadi.forbid_mana',labelZh:'禁止获得魔力',summaryZh:'P1《魔境之门》 · 无法获得魔力',
    stacks:1,tone:'debuff',visibility:'public',cleanup:'while_source_active',iconKey:'mana'};
  const snapshot = (revision:number, blocked:boolean, restored=false) => {
    const state = match(restored ? [action,entry('restore','replay_restored',{})] : [action],revision);
    return {...state,view:{...state.view,players:[{id:'p2',tokens:blocked?[token]:[]}]}} as MatchClientState;
  };
  const props={players:ctx.playerLabelById,locations:ctx.locationLabelById,rows:read(action),inline:true};
  for (const viewerPlayerId of ['p2','p1',undefined]) {
    const show=(state:MatchClientState)=><JournalTicker {...props} match={state} viewerPlayerId={viewerPlayerId}/>;
    const page=render(show(snapshot(1,false)));
    page.rerender(show(snapshot(2,true)));
    expect(page.container.textContent?.includes('魔境之门')).toBe(viewerPlayerId==='p2');
    page.rerender(show(snapshot(3,true)));
    page.rerender(show(snapshot(4,false)));
    expect(page.container.textContent).not.toContain('魔境之门');
    page.rerender(show(snapshot(5,true,true)));
    expect(page.container.textContent).not.toContain('魔境之门');
    page.unmount();
  }
});

it('focuses a group receipt on the affected seat without dropping public history or flows',()=>{
 const log=entry('group','dispatch_ok',{tableJournal:[{kind:'resolution',actor:'p1',players:['p1','p2'],
   publicSourceName:'公开技能',deltas:[{player:'p1',resource:'vp',amount:2},{player:'p2',resource:'mana',amount:-1},
     {player:'p2',resource:'command_seals',amount:-1},{player:'p2',resource:'power',amount:-3}],
   moves:[{player:'p2',from:'shinto',to:'recon',pawn:'phantom'}],defeatedPlayers:['p2']}]});
 const rows=read(log);
 const beat=(viewerPlayerId?:string)=>readBeats(match([log],2),[log],
   {players:ctx.playerLabelById,locations:ctx.locationLabelById,viewerPlayerId},rows)[0];
 expect(beat('p2').text).toContain('甲 · 《公开技能》 · 魔力 -1 · 令咒 -1 · 合计威力 -3');
 expect(beat('p2').text).toContain('你的分身从新都移至侦察');
 expect(beat('p2').text).toContain('受到效果败北');
 expect(beat('p2').text).not.toContain('战果 +2');
 expect(beat('p2').flows).toHaveLength(2);
 expect(beat().text).toContain('甲 战果 +2');
 expect(rows[0].message).toContain('乙 魔力 -1');
});

it('only narrates authorized private results to the actor',()=>{
 const log=entry('private','dispatch_ok',{tableJournal:[
   {kind:'resolution',actor:'p1',players:['p2'],privateAbility:'caren_cloth',deltas:[{player:'p2',resource:'power',amount:-3}]},
   {kind:'resolution',actor:'p1',players:['p2'],privateAbility:'amor_love',rulerTransferCount:2},
   {kind:'resolution',actor:'p1',players:['p2'],privateAbility:'alice_tesla_mana',deltas:[{player:'p2',resource:'mana',amount:1}]},
 ]});
 const beats=(viewerPlayerId?:string)=>readBeats(match([log],2),[log],
   {players:ctx.playerLabelById,locations:ctx.locationLabelById,viewerPlayerId},read(log));
 expect(beats('p1').map(b=>b.text).join()).toMatch(/乙 合计威力 -3.*2 枚裁决者令咒.*乙 魔力 \+1/);
 expect(beats('p2')).toEqual([]);
 expect(beats()).toEqual([]);
});

it('keeps the occurrence round in restriction history without inferring an expiry for old receipts',()=>{
 const ban=(expiresAtRound?:number)=>read({...entry('ban','dispatch_ok',{tableJournal:[{
   kind:'resolution',actor:'p1',privateAbility:'opponent_category_banned',players:['p2'],
   publicSourceName:'仁王立姿',bannedCategory:'seal',expiresAtRound}]}),round:3})[0];
 expect(ban(4).message).toContain('第 3 回合');
 expect(ban(4).message).not.toContain('本回合');
 expect(ban().message).not.toMatch(/本回合|到期|持续至/);
});

it('retains partial resistance and distinguishes the acting seat from the original owner',()=>{
 const log=entry('passive','dispatch_ok',{tableJournal:[{kind:'passive',actor:'p1',
   sourceOwnerPlayerId:'p2',publicSourceName:'公开技能',outcome:'partial',
   deltas:[{player:'p2',resource:'mana',amount:-1}]}]});
 const rows=read(log);
 const [beat]=readBeats(match([log],1),[log],{players:ctx.playerLabelById,locations:ctx.locationLabelById,viewerPlayerId:'p2'},rows);
 expect(beat.text).toContain('甲触发乙的《公开技能》');
 expect(beat.text).toContain('部分效果被抵抗');
 expect(beat.text).toContain('魔力 -1');
 expect(beat.text).not.toContain('转移');
});

it('identifies a distinct automatic controller and includes that seat in related history',()=>{
 const [row]=read(entry('auto','automatic_settlement',{automaticFacts:[{id:'a',audience:'public',
   playerId:'p2',source:{kind:'ability'},sourceCardName:'公开技能',sourceOwnerPlayerId:'p2',
   sourceControllerPlayerId:'p1',change:{kind:'resource',resource:'mana',before:3,after:1,delta:-2}}]}));
 expect(row.message).toContain('甲控制 · 乙的《公开技能》');
 expect(row.participantIds).toContain('p1');
});

it('announces a confirmed public block even for a single unnumbered ability, without exposing a hidden source',()=>{
 const e={kind:'chain_node_updated' as const,seq:2,eventId:'e',chainId:'c',nodeId:'n',actorPlayerId:'p1',
   cardInstanceId:'s',effectOutcome:'blocked' as const,resolutionStatus:'negated' as const,targetPlayerIds:['p2']};
 const [row]=recentJournalEffects([e],ctx);
 expect(row.visualSpeech).toContain('效果被抵抗');
 expect(recentJournalEffects([{...e,visibility:'owner_only'}],ctx)[0]?.visualSpeech).toBeUndefined();
 expect(recentJournalEffects([{...e,cardInstanceId:'hidden'}],ctx)[0]?.visualSpeech).toBeUndefined();
 expect(recentJournalEffects([e],ctx,new Set(['n']))).toHaveLength(0);
});

it('inspects only public player-bound residuals and keeps control separate from ownership',()=>{
 const card={...face('live','公开残留'),residual:{isResidual:true,ownerPlayerId:'p1',controllerPlayerId:'p2',
   bindingTarget:{kind:'player',playerId:'p2'},cleanupPolicy:'close_at_round_end',hasActivePhaseAbility:false}} as InspectableCard;
 const inspected:InspectableCard[]=[];
 const {container}=render(<V3ActionLogTrace logs={[]} viewerPlayerId="p1"
   impactPlayers={[{id:'p1',label:'甲'},{id:'p2',label:'乙'}]}
   residualCards={[card,{...card,instanceId:'secret',visibility:'获准查看',name:'秘密残留'},
     {...card,instanceId:'other',name:'地点牌',residual:{...card.residual!,bindingTarget:{kind:'location',locationId:'shinto'}}}]}
   passiveLogs={[]} battleRecords={[]} roundSummaries={[]} freshLogIds={new Set()}
   onInspectCard={c=>inspected.push(c)} onTraceLocate={()=>{}}/>);
 const picker=within(container).getByLabelText('查看玩家受到的影响');
 fireEvent.change(picker,{target:{value:'p1'}});
 expect(container.textContent).not.toContain('公开残留');
 fireEvent.change(picker,{target:{value:'p2'}});
 expect(container.textContent).toContain('乙控制 · 甲持有 · 回合末关闭');
 expect(container.textContent).not.toMatch(/秘密残留|地点牌/);
 fireEvent.click(within(container).getByRole('button',{name:'查看公开残留'}));
 expect(inspected).toEqual([card]);
});
