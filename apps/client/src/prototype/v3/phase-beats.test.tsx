import {act,cleanup,fireEvent,render} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import type {MatchClientState,MatchSessionLogEntry} from '@fd/rules/match-session';
import {JournalTicker} from './f06a/JournalTicker';
import {readBeats} from './phase-beats';
import {automaticJournalRows, automaticLocationAwards} from './f06a/journal-receipts';
import {composePresentation,type PresentationFrame} from './presentation-queue';

const players=new Map([['p1','甲'],['p2','乙']]);
const locations=new Map([['recon','侦察'],['shinto','新都'],['miyama_town','深山町']]);
const ctx={players,locations};
const log=(n:number,type:string,payload:Record<string,unknown>={},phase='advance')=>({
  id:'log:'+n,round:1,phase,type,message:'保密',payload,
} as MatchSessionLogEntry);
const snap=(logs:MatchSessionLogEntry[],revision:number)=>({logs,round:1,phase:'advance',matchId:'1',view:{revision}} as MatchClientState);
const bas=log(1,'session_start');
const a=log(2,'player_deployed',{playerId:'p1',locationId:'shinto'});
const b=log(3,'player_deployed',{playerId:'p2',locationId:'miyama_town'});
const show=(match:MatchClientState,speed=1,key='p1')=><JournalTicker key={key} match={match} rows={[]} {...ctx} speed={speed} reduceMotion/>;
const beat=()=>document.querySelector('[data-table-beat]');
afterEach(()=>{cleanup();vi.useRealTimers()});
it('queues a burst in order, keeps reduced-motion text, respects speed and skip without stealing focus',()=>{
  vi.useFakeTimers();
  const screen=render(show(snap([bas],1)));
  expect(beat()).toBeNull();
  const next=snap([bas,a,b],2);
  screen.rerender(show(next));
  expect(beat()?.textContent).toContain('甲');
  expect(beat()?.getAttribute('data-static')).toBe('true');
  expect(document.querySelectorAll('[aria-live=polite]')).toHaveLength(1);
  screen.rerender(show({...next},2));
  act(()=>vi.advanceTimersByTime(1500));
  expect(beat()?.textContent).toContain('乙');
  fireEvent.click(screen.getByRole('button',{name:'跳过结算演出'}));
  screen.rerender(show({...next}));
  expect(beat()).toBeNull();
});
it('does not silently truncate the first beat when more than 80 gameplay facts arrive together',()=>{
  const screen=render(show(snap([bas],1)));
  const burst=Array.from({length:85},(_,n)=>log(n+2,'player_deployed',{
    playerId:n===0?'p1':'p2',locationId:n===0?'shinto':'miyama_town',
  }));
  screen.rerender(show(snap([bas,...burst],2)));
  expect(beat()?.textContent).toContain('甲');
  expect(screen.getByRole('button',{name:'跳过结算演出'}).textContent).toContain('85');
});
it('baselines reconnect, new viewer, missing receipt, rewind and a same-revision restore',()=>{
  for(const next of [snap([bas,a],0),snap([b],3),snap([bas,a,log(3,'replay_restored'),log(4,'player_deployed',a.payload)],2)]){
    const screen=render(show(snap([bas],1)));
    screen.rerender(show(snap([bas,a],2)));expect(beat()).not.toBeNull();
    screen.rerender(show(next));expect(beat()).toBeNull();
    screen.rerender(show(snap([bas,a,b],4),1,'p2'));expect(beat()).toBeNull();screen.unmount();
  }
});
it('requires public placement, location and known reward; does not mistake a privileged peek for a reveal',()=>{
 const card={key:'public',locationId:'miyama_town' as const,visibility:'public' as const,definitionId:'event.test',name:'入夜',poolVp:3};
 const match={...snap([bas],2),currentEventPlacements:[card]};
 const place=(scope:string)=>log(3,'event_placed',{placement:{locationId:card.locationId,eventCardId:card.definitionId,visibility:{scope}}},'round_start');
 expect(readBeats(match,[place('hidden_until_trigger')],ctx)).toEqual([]);
 expect(readBeats({...match,currentEventPlacements:[]},[place('public')],ctx)).toEqual([]);
 expect(readBeats(match,[place('public')],ctx)).toMatchObject([{kind:'event',text:'《入夜》 · 奖池 3 战果'}]);
 expect(readBeats({...match,currentEventPlacements:[{...card,poolVp:undefined}]},[place('public')],ctx)[0].text).toBe('《入夜》');
});
it('opens Shinto only on actual action-time public reveal, never on phase change or opening placement',()=>{
 const card={key:'public',locationId:'shinto' as const,visibility:'public' as const,definitionId:'event.test',name:'入夜'};
 const match={...snap([bas],2),currentEventPlacements:[card]};
 const reveal=log(3,'event_revealed',{locationId:'shinto' as const,placement:{locationId:'shinto' as const,eventCardId:'event.test',
   visibility:{scope:'public',revealReason:'action_start'}}},'action');
 expect(readBeats(match,[log(2,'phase_started',{},'action')],ctx).some(b=>b.kind==='flip')).toBe(false);
 expect(readBeats(match,[{...reveal,type:'event_placed'}],ctx).some(b=>b.kind==='flip')).toBe(false);
 expect(readBeats(match,[reveal],ctx)).toMatchObject([{kind:'flip',title:'新都 · 暗置事件翻开',text:'《入夜》'}]);
});

it('closes action only on battle entry and battle only on committed end of decisions, before scoring',()=>{
 const start=log(3,'phase_started',{},'battle');
 const end=log(4,'battle_decisions_completed',{},'battle');
 const m=snap([bas,start,end],4);
 expect(readBeats(m,[bas],ctx)).toEqual([]);
 expect(readBeats(m,[start,end],ctx).map(x=>[x.kind,x.title])).toEqual([['phase','行动阶段结束'],['phase','战斗阶段结束']]);
});
it('plays actual power, result and credited rewards without treating pool or a stale total as an award',()=>{
 const result=log(5,'battle_resolved',{battlefieldId:'shinto',winnerPlayerIds:['p2'],vpReward:20,
   participantBreakdowns:[{playerId:'p1',basePower:20,totalModifier:5,effectivePower:25},
   {playerId:'p2',basePower:8,totalModifier:1,effectivePower:9}]},'battle');
 const pay=log(6,'battle_scored',{battlefieldId:'shinto',winAwards:[{playerId:'p2',amount:1}],scoringBreakdown:[
   {playerId:'p2',vpDelta:99,reasons:[{source:'competition_vp',label:'shinto.competition',value:3}]}]},'battle');
 const m=snap([bas,result,pay],12);
 const beats=readBeats(m,[result,pay],ctx);
 expect(beats.map(b=>b.kind)).toEqual(['power','winner','award']);
 expect(beats[0].text).toContain('25');expect(beats[1].text).toContain('乙');
 expect(beats[2].text).toContain('竞争 +3');expect(beats[2].text).toContain('胜利 +1');
 expect(beats[2].text).not.toMatch(/99|20/);
 expect(readBeats(m,[result],ctx).some(b=>b.kind==='award')).toBe(false);
});
it('reveals a situation and applies its public effects; labels only explicitly attributed bonus placements',()=>{
 const s={id:'situation.turning_point',name:'转机',rulesText:'',manaRecovery:2,effects:[{id:'a',sourceId:'situation.turning_point',
   label:'恢复魔力 +2',detail:'本回合',status:'resolved' as const,kind:'resource' as const},
   {id:'b',sourceId:'situation.turning_point',label:'新都明置事件 +1',detail:'本回合',status:'resolved' as const,kind:'event' as const}]};
 const m={...snap([bas],2),currentSituation:s,currentEventPlacements:[{key:'ev1',visibility:'public' as const,
   locationId:'miyama_town' as const,definitionId:'e1',name:'入夜'}]};
 const placement={locationId:'miyama_town' as const,eventCardId:'e1',visibility:{scope:'public'}};
 const facts=[{...log(2,'situation_applied',{name:s.name}),message:s.id},log(3,'event_placed',{placement}),
   log(4,'event_placed',{placement,extraSituationId:s.id})];
 const beats=readBeats(m,facts,ctx);
 expect(beats.map(b=>b.kind)).toEqual(['situation','effects','event','event']);
 expect(beats[1].text).toBe('新都明置事件 +1');
 expect(beats[2].title).not.toContain('转机');expect(beats[3].title).toContain('转机');
});
it('pairs two fields with actual credit only within a contiguous settlement batch',()=>{
 const result=(n:number,field:string)=>log(n,'battle_resolved',{battlefieldId:field,winnerPlayerIds:['p1'],participantBreakdowns:[{playerId:'p1',effectivePower:12}]},'battle');
 const pay=(n:number,field:string)=>log(n,'battle_scored',{battlefieldId:field,winAwards:[{playerId:'p1',amount:1}]},'battle');
 const logs=[result(2,'miyama_town'),result(3,'shinto'),pay(4,'miyama_town'),pay(5,'shinto')];
 expect(readBeats(snap(logs,2),logs,ctx).map(b=>b.place+':'+b.kind)).toEqual(['miyama_town:power','miyama_town:winner','miyama_town:award','shinto:power','shinto:winner','shinto:award']);
 const separated=[logs[0],logs[1],a,logs[2]];
 expect(readBeats(snap(separated,3),separated,ctx).map(b=>b.kind)).toEqual(['power','winner','power','winner','deploy','award']);
});

it('普通发动过后依序播真实战果和共同胜者',()=>{
 vi.useFakeTimers();
 const activate=log(2,'dispatch_ok',{});
 const award=log(3,'battle_scored',{battlefieldId:'shinto',winAwards:[{playerId:'p1',amount:2}]});
 const result=log(4,'battle_resolved',{battlefieldId:'shinto',winnerPlayerIds:['p1','p2']});
 const rows=[{id:'act',receiptId:activate.id,type:'ability_activation',category:'ability' as const,actorPlayerId:'p2',actorLabel:'乙',message:'发动《星光》'}];
 const ticker=(m:MatchClientState)=><JournalTicker {...ctx} aiPlayers={['p2']} rows={rows} match={m}/>;
 const ui=render(ticker(snap([bas],1))); ui.rerender(ticker(snap([bas,activate,award,result],2)));
 expect(beat()?.textContent).toContain('发动《星光》');
 act(()=>vi.advanceTimersByTime(1499));
 expect(beat()?.textContent).toContain('发动《星光》');
 act(()=>vi.advanceTimersByTime(1));
 expect(beat()?.textContent).toContain('+2 战果');
 act(()=>vi.advanceTimersByTime(2500));
 expect(beat()?.textContent).toContain('甲、乙 共同获胜');
});

it('权威计分替代旧战果后仍只演出一次实际到账，不用旧积分补算',()=>{
  const old=log(2,'battle_scored',{battlefieldId:'shinto',winAwards:[{playerId:'p1',amount:9}]});
  const paid=log(3,'automatic_settlement',{replacesLogIds:[old.id],automaticFacts:[{
    id:'payment',stage:'scoring',audience:'public',playerId:'p1',source:{kind:'score',id:'shinto.vp'},
    change:{kind:'resource',resource:'vp',before:4,after:6,delta:2}}]});
  const rows=automaticJournalRows(paid,{cardsById:new Map(),playerLabelById:players,locationLabelById:locations});
  const beats=readBeats(snap([old,paid],2),[old,paid],ctx,rows);
  expect(beats.map(b=>b.kind)).toEqual(['award']);expect(beats[0]?.text).toContain('甲 战果 +2');
});

it('AI 与真人均可跳过表现，不改变权威事件',()=>{
  const action=log(2,'dispatch_ok',{}), next=snap([bas,action],2);
  const row={id:'event',receiptId:action.id,type:'ability_event',actorPlayerId:'p1',message:'发动事件《魔弹》'};
  for(const ai of [true,false]){
    const ticker=(m:MatchClientState)=><JournalTicker {...ctx} aiPlayers={ai?['p1']:[]} rows={[row]} match={m}/>;
    const ui=render(ticker(snap([bas],1)));ui.rerender(ticker(next));
    fireEvent.click(ui.getByRole('button',{name:'跳过结算演出'}));
    expect(beat()).toBeNull();
    ui.unmount();
  }
});

it('自动计分按显式替代关联战场，逐人净到账，不串场也不引用旧金额',()=>{
  const winner=log(2,'battle_resolved',{battlefieldId:'shinto',winnerPlayerIds:['p1']});
  const old=log(3,'battle_scored',{battlefieldId:'shinto',winAwards:[{playerId:'p1',amount:99}]});
  const other=log(4,'battle_scored',{battlefieldId:'miyama_town',winAwards:[{playerId:'p2',amount:9}]});
  const scoring=(id:string,playerId:string,before:number,after:number)=>({
    id,stage:'scoring',audience:'public',playerId,source:{kind:'score',id:'scoring.vp'},
    change:{kind:'resource',resource:'vp',before,after,delta:after-before},
  });
  const paid=log(5,'automatic_settlement',{replacesLogIds:[old.id],automaticFacts:[
    scoring('award','p1',4,8),scoring('adjustment','p1',8,7),scoring('other','p2',3,5),
  ]});
  const rows=automaticJournalRows(paid,{cardsById:new Map(),playerLabelById:players,locationLabelById:locations});
  const all=[bas,winner,old,other,paid];
  const beats=readBeats(snap(all,2),[winner,old,other,paid],ctx,rows);
  const awardFor=(viewerPlayerId:string)=>readBeats(snap(all,2),[winner,old,other,paid],
    {...ctx,viewerPlayerId},rows).find(b=>b.kind==='award' && b.place==='shinto');
  expect(awardFor('p1')).toMatchObject({personalImpact:true,text:'甲 战果 +3　/　乙 战果 +2'});
  expect(awardFor('p3')?.personalImpact).toBeFalsy();
  expect(beats.filter(b=>b.kind==='award' && b.place==='shinto')).toEqual([
    expect.objectContaining({title:'新都 · 战果结算',text:'甲 战果 +3　/　乙 战果 +2'}),
  ]);
  expect(beats.map(b=>b.text).join()).not.toContain('+99');
  expect(readBeats(snap(all,2),[paid],ctx,rows)[0]?.place).toBe('shinto');
});

it('跨投影 AI 排队不改当前拍，待播合并且胜者不丢失',()=>{
  vi.useFakeTimers();
  const activations=Array.from({length:20},(_,i)=>log(2+i,'dispatch_ok',{}));
  const award=log(22,'battle_scored',{battlefieldId:'shinto',winAwards:[{playerId:'p1',amount:2}]});
  const winner=log(23,'battle_resolved',{battlefieldId:'shinto',winnerPlayerIds:['p1']});
  const rows=activations.map((log,i)=>({type:'ability_event',id:'cue'+i,receiptId:log.id,
    actorPlayerId:'p2',actorLabel:'乙',presentationOnly:true,message:'发动《事件'+(i+1)+'》'}));
  const ticker=(match:MatchClientState)=><JournalTicker {...ctx} match={match} rows={rows} aiPlayers={['p2']}/>;
  const ui=render(ticker(snap([bas],1)));
  ui.rerender(ticker(snap([bas,...activations.slice(0,8)],2)));
  act(()=>vi.advanceTimersByTime(1000));
  ui.rerender(ticker(snap([bas,...activations,award,winner],3)));
  expect(beat()?.textContent).toContain('事件8');
  act(()=>vi.advanceTimersByTime(500));
  expect(beat()?.textContent).toContain('事件20');
  act(()=>vi.advanceTimersByTime(1500));
  expect(beat()?.textContent).toContain('+2 战果');
  act(()=>vi.advanceTimersByTime(2500));
  expect(beat()?.textContent).toContain('甲 获胜');
});

it('starts each authorized effect with its own text, then releases the latest turn; skip flushes playback',()=>{
  vi.useFakeTimers();
  const play=vi.fn(), stop=vi.fn(), priority=vi.fn();
  const before={...snap([bas],1),priorityPlayerId:'p1'};
  const after={...snap([bas,a,b],2),priorityPlayerId:'p2'};
  const renderFrame=(match:MatchClientState,frame?:PresentationFrame)=><JournalTicker {...ctx} rows={[]} match={match}
    turn={match.priorityPlayerId==='p1'?'甲行动':'乙行动'} frame={frame} onPlay={play} onStop={stop} onPriorityPresented={priority}/>;
  const ui=render(renderFrame(before,{match:before,effects:[]}));
  ui.rerender(renderFrame(after,{match:after,effects:[
    {event:{kind:'moon_cell_state',eventId:'fx-a',active:true,side:'FRONT'},receiptId:a.id},
    {event:{kind:'moon_cell_state',eventId:'fx-b',active:false,side:'BACK'},receiptId:b.id},
    {receiptId:b.id,notice:{slot:'vp',text:'乙 战果 +2'}},
  ]}));
  expect(beat()?.textContent).toContain('甲');
  expect(priority).toHaveBeenLastCalledWith('p1');
  expect(play).toHaveBeenCalledTimes(1);
  expect(play.mock.calls[0]?.[0][0]).toMatchObject({eventId:'fx-a'});
  expect(play.mock.calls[0]?.[1]).not.toContainEqual(expect.objectContaining({notice:expect.anything()}));
  expect(ui.getByRole('status').textContent).toContain('甲行动');
  act(()=>vi.advanceTimersByTime(1550));
  expect(beat()?.textContent).toContain('乙');
  expect(play.mock.calls[1]?.[0][0]).toMatchObject({eventId:'fx-b'});
  expect(play.mock.calls[1]?.[1]).toContainEqual(expect.objectContaining({notice:{slot:'vp',text:'乙 战果 +2'}}));
  fireEvent.click(ui.getByRole('button',{name:'跳过结算演出'}));
  expect(beat()).toBeNull();
  expect(stop).toHaveBeenCalled();
  expect(priority).toHaveBeenLastCalledWith('p2');
  expect(ui.getByRole('status').textContent).toContain('乙行动');
});

it('coalesces ordinary AI/action backlog, while leaving each committed winner visible',()=>{
  const before=snap([bas],1);
  const busy=Array.from({length:14},(_,i)=>log(i+2,'dispatch_ok',{},'action'));
  const result=log(16,'battle_resolved',{battlefieldId:'shinto',winnerPlayerIds:['p2']},'battle');
  const rows=busy.flatMap(receipt=>[
    {id:receipt.id+'-play',receiptId:receipt.id,type:'play_public',message:'确认出牌',actorPlayerId:'p2'},
    ...(receipt===busy[0]?[{id:receipt.id+'-mana',receiptId:receipt.id,type:'resource',message:'魔力 +1',actorPlayerId:'p2'}]:[]),
  ]);
  const after=snap([bas,...busy,result],2);
  vi.useFakeTimers();
  const play=vi.fn();
  const view=(match:MatchClientState)=><JournalTicker {...ctx} rows={rows} match={match} aiPlayers={['p2']} onPlay={play}
    frame={{match,effects:match===after?[{receiptId:busy[0]!.id,event:{kind:'resource_delta',eventId:'mana-1',
      resource:'MANA',playerId:'p2',prevValue:3,nextValue:4,targetRect:{left:0,top:0,width:10,height:10}}}]:[]}}/>;
  const ui=render(view(before)); ui.rerender(view(after));
  expect(beat()?.textContent).toContain('魔力 +1');
  expect(beat()?.textContent).toContain('确认出牌');
  expect(play.mock.calls[0]?.[0][0]).toMatchObject({eventId:'mana-1'});
  act(()=>vi.advanceTimersByTime(1500));
  expect(beat()?.textContent).toContain('AI');
  act(()=>vi.advanceTimersByTime(1500));
  expect(beat()?.textContent).toContain('乙 获胜');
});


it('lands confirmed play before its result within one beat, and skips an unplayed result',()=>{
  vi.useFakeTimers();
  const before=snap([bas],1);
  const action=log(2,'dispatch_ok',{},'action');
  const after=snap([bas,action],2);
  const next=snap([bas,action,log(3,'dispatch_ok',{},'action')],3);
  const play=vi.fn(), stop=vi.fn();
  const r={left:0,top:0,width:10,height:10};
  const view=(match:MatchClientState)=><JournalTicker {...ctx} rows={match===before?[]:[
    {id:'play',receiptId:match===next?'log:3':action.id,type:'play_public',message:'打出攻击',actorPlayerId:'p2'},
    {id:'mana',receiptId:match===next?'log:3':action.id,type:'resource',message:'魔力 +4',actorPlayerId:'p2'},
  ]} match={match} onPlay={play} onStop={stop} frame={{match,effects:match===before?[]:[
    {receiptId:match===next?'log:3':action.id,event:{kind:'card_play_confirm',eventId:'flight',fromRect:r,toRect:r,isFaceDown:false}},
    {receiptId:match===next?'log:3':action.id,event:{kind:'resource_delta',eventId:'result',resource:'MANA',playerId:'p2',prevValue:3,nextValue:7,targetRect:r}},
  ]}}/>;
  const ui=render(view(before)); ui.rerender(view(after));
  expect(play.mock.calls[0]?.[0].map((event:{eventId:string})=>event.eventId)).toEqual(['flight']);
  expect(beat()?.textContent).not.toContain('魔力 +4');
  act(()=>vi.advanceTimersByTime(599));
  expect(play).toHaveBeenCalledTimes(1);
  act(()=>vi.advanceTimersByTime(1));
  expect(play.mock.calls[1]?.[0].map((event:{eventId:string})=>event.eventId)).toEqual(['result']);
  expect(beat()?.textContent).toContain('魔力 +4');
  act(()=>vi.advanceTimersByTime(900));
  expect(beat()).toBeNull();
  ui.rerender(view(next));
  fireEvent.click(ui.getByRole('button',{name:'跳过结算演出'}));
  act(()=>vi.advanceTimersByTime(1500));
  expect(stop).toHaveBeenCalled();
  expect(play).toHaveBeenCalledTimes(3);
});

it('does not collapse actual ability and resource receipts when an ordinary backlog is full',()=>{
  vi.useFakeTimers();
  const before=snap([bas],1);
  const burst=Array.from({length:7},(_,i)=>log(i+2,'dispatch_ok',{},'action'));
  const after=snap([bas,...burst],2);
  const rows=burst.map((receipt,i)=>({id:receipt.id,receiptId:receipt.id,type:'ability_resolution',
    message:'实际到账 '+(i+1),actorPlayerId:'p2'}));
  const view=(match:MatchClientState)=><JournalTicker {...ctx} rows={rows} match={match} aiPlayers={['p2']} frame={{match,effects:[]}}/>;
  const ui=render(view(before));ui.rerender(view(after));
  for(let i=1;i<=7;i++){
    expect(beat()?.textContent).toContain('实际到账 '+i);
    act(()=>vi.advanceTimersByTime(1500));
  }
  expect(beat()).toBeNull();
});

it('binds the location flight to the new receipt, excluding stale, private and unrelated amounts', () => {
  const old = log(2, 'battle_scored', {battlefieldId:'shinto', scoringBreakdown:[
    {playerId:'p1',reasons:[{source:'competition_vp',label:'shinto.competition',value:99}]},
  ]});
  const payment = (id:string, source:string, delta:number, audience='public') => ({
    id, stage:'scoring', audience, playerId:'p1', source:{kind:'score',id:source},
    change:{kind:'resource',resource:'vp',before:0,after:delta,delta},
  });
  const paid = log(3,'automatic_settlement',{replacesLogIds:[old.id],automaticFacts:[
    payment('win','shinto.vp',1), payment('public','shinto.competition',3),
    payment('public','shinto.competition',3), payment('private','shinto.location',5,'owner'),
    payment('wrong','miyama_town.competition',4),
  ]});
  const rows=automaticJournalRows(paid,{cardsById:new Map(),playerLabelById:players,locationLabelById:locations});
  expect(automaticLocationAwards(paid,'shinto',rows)).toEqual([{place:'shinto',id:'p1',amount:3}]);
  expect(automaticLocationAwards(paid,'shinto',[])).toEqual([]);
  const play=vi.fn();
  const view=(match:MatchClientState)=><JournalTicker {...ctx} rows={rows} match={match} onPlay={play}/>;
  const ui=render(view(snap([bas],1)));
  ui.rerender(view(snap([bas,old,paid],2)));
  expect(play).toHaveBeenCalledWith([], [{receiptId:paid.id,reward:{place:'shinto',id:'p1',amount:3}}], expect.anything());
});

it('plays unlabeled effects without a placeholder banner and keeps the next receipt skippable',()=>{
  vi.useFakeTimers();
  const play=vi.fn(), stop=vi.fn();
  const before=snap([bas],1), after=snap([bas],2);
  const view=(match:MatchClientState)=><JournalTicker {...ctx} rows={[]} match={match} onPlay={play} onStop={stop}
    frame={{match,effects:match===after?[
      {event:{kind:'moon_cell_state',eventId:'unlabeled',active:true,side:'FRONT'}},
      {event:{kind:'resource_delta',eventId:'mana',resource:'MANA',playerId:'p1',prevValue:3,nextValue:4,targetRect:{left:0,top:0,width:10,height:10}}},
    ]:[]}}/>;
  const ui=render(view(before));
  ui.rerender(view(after));
  expect(play.mock.calls[0]?.[0][0]).toMatchObject({eventId:'unlabeled'});
  expect(beat()).toBeNull();
  act(()=>vi.advanceTimersByTime(1500));
  expect(beat()?.textContent).toContain('魔力 +1');
  expect(beat()?.textContent).not.toContain('对局演出');
  fireEvent.click(ui.getByRole('button',{name:'跳过结算演出'}));
  expect(stop).toHaveBeenCalled();
  expect(beat()).toBeNull();
});

it('keeps separate public payments, hides private and invalid rows, and never infers a winner',()=>{
  const battle=log(10,'battle_resolved',{battlefieldId:'shinto',winnerPlayerIds:[],
    participantBreakdowns:[{playerId:'p1',effectivePower:18}]},'battle');
  const old=log(11,'battle_scored',{battlefieldId:'shinto',winAwards:[{playerId:'p1',amount:99}]});
  const pay=(id:string,source:string,delta:number,audience='public')=>({
    id,playerId:'p2',stage:'scoring',audience,source:{kind:'score',id:source},
    change:{kind:'resource',resource:'vp',delta,before:4,after:4+delta},
  });
  const paid=log(12,'automatic_settlement',{replacesLogIds:[old.id],automaticFacts:[
    pay('a','shinto.competition',3),pay('a','shinto.competition',3),pay('b','shinto.vp',2),
    pay('c','shinto.adjustment',-1),pay('d','shinto.location',7,'owner'),pay('e','shinto.location',0),
  ]});
  const rows=automaticJournalRows(paid,{cardsById:new Map(),playerLabelById:players,locationLabelById:locations});
  const logs=[battle,old,paid];
  const beats=readBeats(snap(logs,2),logs,ctx,rows);
  expect(beats.find(b=>b.kind==='winner')).toMatchObject({winnerPlayers:[],text:'无人获胜'});
  expect(beats.find(b=>b.kind==='award')?.flows?.map(f=>[f.player,f.label,f.amount])).toEqual([
    ['p2','竞争',3],['p2','胜利',2],['p2','战果修正',-1],
  ]);
});

it('replaces only a fully explained snapshot, preserving independent visual events and gaps',()=>{
  const fixture=log(7,'automatic_settlement',{automaticFacts:[{
    id:'paid',playerId:'p1',stage:'deployment',audience:'public',source:{kind:'location',id:'shinto'},
    change:{kind:'resource',resource:'mana',before:2,after:4,delta:2},
  }]});
  const rows=automaticJournalRows(fixture,{cardsById:new Map(),playerLabelById:players,locationLabelById:locations});
  const beats=readBeats(snap([fixture],1),[fixture],ctx,rows);
  const event={kind:'resource_delta',eventId:'scope:mana-diff:p1',resource:'MANA',playerId:'p1',prevValue:2,nextValue:4,
    targetRect:{left:0,top:0,width:10,height:10}} as const;
  expect(composePresentation(beats,[{event}],ctx)).toHaveLength(1);
  expect(beats[0].flows?.[0]).toMatchObject({place:'shinto',amount:2});
  expect(composePresentation(beats,[{event:{...event,nextValue:5}}],ctx)).toHaveLength(2);
  expect(composePresentation(beats,[{event:{...event,eventId:'real'}}],ctx)).toHaveLength(2);
  const ability=beats.map(b=>({...b,flows:[1,1].map(amount=>({player:'p1',resource:'mana' as const,amount,label:'能力'}))}));
  expect(composePresentation(ability,[{event}],ctx)[0].flows).toHaveLength(2);
  expect(composePresentation(ability,[{event}],ctx)).toHaveLength(1);
  expect(composePresentation(ability,[{event:{...event,nextValue:5}}],ctx)).toHaveLength(2);
});

it('retains comparison narration without a map anchor and clears the scene on skip',()=>{
  vi.useFakeTimers();
  const result=log(19,'battle_resolved',{battlefieldId:'shinto',winnerPlayerIds:['p1'],
    participantBreakdowns:[{playerId:'p1',effectivePower:7}]},'battle');
  const view=(match:MatchClientState)=><JournalTicker inline {...ctx} rows={[]} match={match}/>;
  const ui=render(view(snap([bas],1)));
  ui.rerender(view(snap([bas,result],2)));
  expect(document.querySelector('.fd-comparison-copy')?.textContent).toContain('甲 7');
  expect(document.querySelector('.fd-settlement__banner')).toBeNull();
  fireEvent.click(ui.getByRole('button',{name:'跳过结算演出'}));
  expect(document.querySelector('.fd-settlement')).toBeNull();
});

it('does not truncate the second payment of a split action in a busy live queue',()=>{
  vi.useFakeTimers();
  const actions=Array.from({length:7},(_,i)=>log(i+2,'dispatch_ok',{},'action'));
  const rows=actions.map(({id})=>({id,receiptId:id,type:'play_public',message:'出牌',actorPlayerId:'p2'}));
  const r={left:0,top:0,width:10,height:10};
  const after=snap([bas,...actions],2);
  const view=(match:MatchClientState)=><JournalTicker inline {...ctx} rows={rows} match={match}
    frame={{match,effects:match===after?[
      {receiptId:actions[0].id,event:{kind:'card_play_confirm',eventId:'flight',fromRect:r,toRect:r,isFaceDown:false}},
      ...['p1','p2'].map(playerId=>({receiptId:actions[0].id,event:{kind:'resource_delta' as const,
        eventId:playerId,resource:'MANA' as const,playerId,prevValue:2,nextValue:3,targetRect:r}})),
    ]:[]}}/>;
  const ui=render(view(snap([bas],1)));
  ui.rerender(view(after));
  act(()=>vi.advanceTimersByTime(600));
  act(()=>vi.advanceTimersByTime(650));
  expect(document.querySelector('.fd-settlement')).not.toBeNull();
});
