import {it,expect} from 'vitest';
import {render,fireEvent,screen} from '@testing-library/react';
import {locationAwards,workshopAwards, terrainValue, BoardSlots} from './BoardSlots';
import {TablePower} from './TableFeedback';
it('ties workshop benefits to receipts, including zero, not seat order',()=>{
 const receipt={type:'workshop_deployment_mana_awarded',round:1,payload:{playerId:'p1',slotIndex:1,appliedManaReward:0}};
 expect(workshopAwards([receipt],1,['p1']).get(1)).toEqual({id:'p1',actual:0});
 expect(workshopAwards([receipt],2,['p1']).size).toBe(0);
 expect(workshopAwards([receipt],1,[]).size).toBe(0);
});
it('separates actual terrain from nominal and unknown',()=>{
 expect(terrainValue(undefined,'shinto',0)).toBeUndefined();
 expect(terrainValue([],'shinto',0)).toBe(0);
 expect(terrainValue([{source:'location',label:'shinto.terrain_1',value:1}],'shinto',0)).toBe(1);
});
it('shows printed +3/+1 without inventing ownership',()=>{
 render(<BoardSlots id="shinto" residents={[]} name="新都"/>);
 expect(screen.getByText(/地利 \+3/)).toBeTruthy();
 expect(screen.getAllByText('待确认')).toHaveLength(2);
 fireEvent.click(screen.getByRole('button',{name:/查看新都位置/}));
 expect(screen.getByText(/通常将地利计入合计威力/)).toBeTruthy();
 fireEvent.keyDown(document,{key:'Escape'});
 expect(screen.queryByRole('dialog')).toBeNull();
});
it('pins a power breakdown without opening the hand',()=>{
 render(<TablePower value={6} detail="基础 3 · 地利 +3"/>);
 fireEvent.click(screen.getByLabelText('合计威力 6'));
 expect(screen.getByText('地利 +3')).toBeTruthy();
});


it('shows the projected holder and excludes a suppressed slot without freeing it',()=>{
 const player={id:'p1',seat:1,name:'甲',isSelf:true,masterName:'甲',servantName:'乙',location:'新都',mana:1,vp:0,commandSpells:0};
 render(<BoardSlots id="shinto" name="新都" residents={[player]} board={{closed:false,effects:[],terrain:[
   {slotIndex:0,printed:3,occupantId:'p1',phantom:false,baseDisabled:false,omitPower:true,adjustedBase:3,contribution:0},
   {slotIndex:1,printed:1,occupantId:null,phantom:false,baseDisabled:false,omitPower:true,adjustedBase:1},
 ]}}/>);
 expect(screen.getByText('未计入')).toBeTruthy();
 expect(screen.getByText('甲').closest('button')?.dataset.self).toBe('true');
 expect(screen.getAllByText('空位')).toHaveLength(1);
});

it('only animates attributed location scoring, excluding skill and other battlefield points',()=>{
 const reasons=[{source:'competition_vp',label:'shinto.competition',value:3},{source:'competition_vp',label:'miyama_town.competition',value:2}];
 const payload={battlefieldId:'shinto',scoringBreakdown:[{playerId:'p1',reasons}]};
 expect(locationAwards({type:'battle_scored',round:1,payload})).toEqual([{place:'shinto',id:'p1',amount:3}]);
 expect(locationAwards({type:'vp_source_label',round:1,payload})).toEqual([]);
});
it('shows the master name instead of a receipt badge and groups unknown slots',()=>{
 const player={id:'p3',seat:3,name:'甲',isSelf:false,masterName:'卫宫切嗣',servantName:'乙',location:'魔术工房',mana:1,vp:0,commandSpells:0};
 const props={id:'magic_workshop',name:'魔术工房',round:1,residents:[player]};
 const {container,rerender}=render(<BoardSlots {...props}/>);
 expect(container.textContent).not.toContain('待确认');
 expect(container.textContent).toContain('部署位未确认');
 rerender(<BoardSlots {...props} board={{closed:false,effects:[],workshop:{printed:[2,1,1,1],residents:[{playerId:'p3',status:'awarded',slotIndex:1,appliedManaReward:0}]}}}/>);
 expect(container.querySelectorAll('.slot-token')[1]?.textContent).toBe('+1卫宫切嗣');
 expect(container.textContent).not.toMatch(/✓|已领取|P3/);
 expect(container.querySelectorAll<HTMLElement>('.slot-token')[1]?.dataset.mana).toBe('0');
 rerender(<BoardSlots {...props} board={{closed:false,effects:[],workshop:{printed:[2,1,1,1],
   residents:[{playerId:'p3',status:'moved_without_reward'}]}}}/>);
 expect(container.querySelectorAll('.slot-token[data-filled="true"]')).toHaveLength(0);
 fireEvent.click(screen.getByRole('button',{name:/查看魔术工房位置/}));
 expect(screen.getByText(/卫宫切嗣 · 移动进入，未领取/)).toBeTruthy();
});

it('uses real moon terrain and only a supplied viewer quote',()=>{
 const board={closed:false,effects:[{kind:'blocks_exit' as const,sourceId:'event.public'}],terrain:[4,2,1].map((printed,slotIndex)=>({
   slotIndex,printed,occupantId:null,phantom:false,baseDisabled:false,omitPower:false,adjustedBase:printed,
 }))};
 const {container,rerender}=render(<BoardSlots id="moon_holy_grail" name="月之圣杯" residents={[]} board={board}
   move={{allowed:false,reason:'insufficient_mana'}} sourceNames={new Map([['event.public','公开牌']])}/>);
 expect([...container.querySelectorAll('.slot-token span')].map(node=>node.textContent)).toEqual(['地利 +4','地利 +2','地利 +1']);
 fireEvent.click(screen.getByRole('button',{name:/查看月之圣杯位置/}));
 expect(screen.getByText('禁止移动离开 · 公开牌')).toBeTruthy();
 expect(screen.getByText('魔力不足')).toBeTruthy();
 rerender(<BoardSlots id="moon_holy_grail" name="月之圣杯" residents={[]} board={board}/>);
 expect(screen.queryByText('魔力不足')).toBeNull();
});

it('shows both Alice tokens but marks the unused terrain slot without implying a second contribution', () => {
  const player = {id:'p1',seat:1,name:'爱丽丝',isSelf:true,masterName:'爱丽丝',servantName:'童谣',location:'新都',mana:1,vp:0,commandSpells:0};
  const {container} = render(<BoardSlots id="shinto" name="新都" residents={[player]} board={{closed:false,effects:[],terrain:[
    {slotIndex:0,printed:3,occupantId:'p1',phantom:true,baseDisabled:false,omitPower:false,adjustedBase:3,contribution:3},
    {slotIndex:1,printed:1,occupantId:'p1',phantom:false,baseDisabled:false,omitPower:false,adjustedBase:1,supersededBySlotIndex:0},
  ]}}/>);
  const slots = container.querySelectorAll<HTMLButtonElement>('button[data-seat-link="p1"]');
  expect(slots).toHaveLength(2);
  expect(slots[0]).toHaveTextContent('地利 +3');
  expect(slots[1]).toHaveTextContent('地利不叠加');
  expect(slots[1]).toHaveAttribute('data-muted','true');
  expect(slots[1]?.title).toContain('本场只计第 1 位的地利');
});
