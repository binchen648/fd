import {fireEvent,render,screen,within} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import {createMatchRoom,type RoomDraftProjection} from '@fd/rules/match-room';
import {projectRemoteRoomFixture} from '../../../state/remote-room-fixture';
import type {InspectableCard} from '../../../state/playtest-fixture-loader';
import {V3CardInspector} from '../V3LiveRuntimeTable';
import {V3UnifiedSkillGrid} from './V3UnifiedSkillGrid';
import {PeripheralDraftPage} from '../../peripheral/PeripheralDraftPage';
import {loadCompiledCandidatePool} from '../sandbox/roster-candidate-pool';

const amor='servant.amor.skill.sc-amor-3';
const armor='无偿无限普遍之爱';
function room() {
 const room=createMatchRoom({seed:20260907,hostClientId:'seat-1',preserveRosterOrder:true,
   startingMasterIds:['master.caren','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],
   startingServantIds:['servant.amor','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 for(let i=1;i<=7;i++){
   const id='seat-'+i;
   if(i>1)room.joinRoom({clientId:id,displayName:id});
   room.selectSeat(id,i);
 }
 room.startMatch('seat-1');
 return room;
}
function assertZero(node:HTMLElement,cost:string,power:string) {
 expect(within(node).getByText(cost)).toBeVisible();
 expect(within(node).getByText(power)).toBeVisible();
}

it('shows the actual printed 9/0 Amor NP in the room skill grid, hover preview, and inspector without adding actions',()=>{
 const fixture=projectRemoteRoomFixture(room().getProjection('seat-1'))!;
 const np=fixture.cards.find(c=>c.definitionId===amor)!;
 const passive=fixture.cards.find(c=>c.definitionId==='master.caren.skill.s1')!;
 expect(np).toMatchObject({name:armor,cost:9,power:0,keywords:expect.arrayContaining(['宝具'])});
 expect(passive).toBeDefined();
 expect(passive.power).toBeUndefined();
 const onInspect=vi.fn(),onDispatch=vi.fn();
 const {container}=render(<V3UnifiedSkillGrid servantSkills={[np]} masterSkills={[passive]} masterAttackCards={[]}
   availableActions={[]} isSpectator={false} onInspectCard={onInspect} onDispatch={onDispatch}/>);
 const get=(card:InspectableCard)=>container.querySelector<HTMLElement>('[data-f05d-skill-card="'+card.instanceId+'"]')!;
 assertZero(get(np),'费 9','威 0');
 expect(within(get(passive)).queryByText('威 0')).toBeNull();
 expect(get(np).getAttribute('data-f05d-action-count')).toBe('0');
 const cardButton=screen.getByRole('button',{name:new RegExp(armor)});
 fireEvent.focus(cardButton);
 expect(screen.getByRole('tooltip')).toHaveTextContent('威 0');
 fireEvent.click(cardButton);
 expect(onInspect).toHaveBeenCalledWith(np);
 expect(onDispatch).not.toHaveBeenCalled();
 const map=new Map([[np.instanceId,np],[passive.instanceId,passive]]);
 const inspector=render(<V3CardInspector cardId={np.instanceId} cardsById={map} onClose={vi.fn()}/>);
 assertZero(screen.getByRole('dialog',{name:'检视卡牌：'+armor}),'费 9','威 0');
 inspector.rerender(<V3CardInspector cardId={passive.instanceId} cardsById={map} onClose={vi.fn()}/>);
 expect(within(screen.getByRole('dialog',{name:'检视卡牌：'+passive.name})).queryByText('威 0')).toBeNull();
});

it('does not invent a number for an absent face, or expose a sealed real zero',()=>{
 const raw=projectRemoteRoomFixture(room().getProjection('seat-1'))!.cards.find(c=>c.definitionId===amor)!;
 for(const card of [{...raw,power:undefined},{...raw,power:null} as unknown as InspectableCard,{...raw,visibility:'背面暗置'}]){
   const view=render(<V3CardInspector cardId={card.instanceId} cardsById={new Map([[card.instanceId,card]])} onClose={vi.fn()}/>);
   expect(within(screen.getByRole('dialog')).queryByText('威 0')).toBeNull();
   view.unmount();
 }
});

it('keeps the same real printed 9/0 in the draft and its full inspector',()=>{
 const pool=loadCompiledCandidatePool();
 const draft={myDraft:{stage:'pick_servant',masterChoice:'master.caren',masterChoices:[],servantChoices:['servant.amor']},
   seats:[],lockedCount:0} as unknown as RoomDraftProjection;
 render(<PeripheralDraftPage masters={pool.masters} servants={pool.servants} draft={draft}
   reduceMotion animationSpeed={0} onPickMaster={vi.fn()} onPickServant={vi.fn()} onBackToPrep={vi.fn()}/>);
 const list=screen.getByRole('list',{name:'角色技能与宝具列表'});
 const card=within(list).getByText(armor).closest<HTMLElement>('[role=listitem]')!;
 assertZero(card,'费 9','威 0');
 fireEvent.click(card);
 assertZero(screen.getByRole('dialog',{name:'检视卡面：'+armor}),'魔力消耗：9','基础威力：0');
});
