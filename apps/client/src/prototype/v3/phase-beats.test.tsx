import {act,cleanup,fireEvent,render} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import type {MatchClientState,MatchSessionLogEntry} from '@fd/rules/match-session';
import {JournalTicker} from './f06a/JournalTicker';
import {readBeats} from './phase-beats';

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
  act(()=>vi.advanceTimersByTime(700));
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
