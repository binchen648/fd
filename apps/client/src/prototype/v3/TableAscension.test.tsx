import { fireEvent, render, screen } from '@testing-library/react';
import { expect,it,vi } from 'vitest';
import { AscensionEffectsCursor, TableAscensionSlot } from './TableAscension';
import type { ClientAvailableAction, InspectableCard } from '../../state/playtest-fixture-loader';

const c:InspectableCard = {instanceId:'asc',definitionId:'master.test.skill.ascension',name:'璀璨空想',
  visibility:'仅本人',ownerLabel:'你',cardType:'升华技',rulesSummaryZh:'印刷原文',masterSkillKind:'ascension',zone:'skill'};
const a:ClientAvailableAction={actionId:'a',ownerPlayerId:'p1',kind:'play_card',label:'合法升华能力',
  backendCommand:{type:'activate_ability',cardInstanceId:c.instanceId,abilityId:'asc-ability'}};
it('omits the locked slot, renders granted states, and does not dispatch on inspect',()=>{
  const inspect=vi.fn();
  const {rerender}=render(<TableAscensionSlot cards={[]} actions={[]} inspect={inspect}/>);
  expect(screen.queryByLabelText('御主升华')).toBeNull();
  expect(screen.queryByText('未解锁')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
  rerender(<TableAscensionSlot cards={[c]} actions={[]} inspect={inspect}/>);
  expect(screen.getByRole('button',{name:/已解锁/})).toBeTruthy();
  rerender(<TableAscensionSlot cards={[c]} actions={[a]} inspect={inspect}/>);
  fireEvent.click(screen.getByRole('button',{name:/可发动/}));
  expect(inspect).toHaveBeenCalledWith(c);
  rerender(<TableAscensionSlot cards={[{...c,abilityUsageStates:[{abilityId:'asc-ability',state:'exhausted_for_match'}]}]} actions={[]} inspect={inspect}/>);
  expect(screen.getByRole('button',{name:/已使用/})).toBeTruthy();
});
it('does not animate an unlock, initial snapshot, redacted event, unrelated delta, or repeated receipt',()=>{
  const tracker=new AscensionEffectsCursor();
  expect(tracker.ingest([],[],5).card).toBeUndefined();
  expect(tracker.ingest([c],[{eventId:'e6',seq:6,kind:'card_played'}],6).card).toBeUndefined();
  expect(tracker.ingest([c],[{eventId:'e7',seq:7,kind:'resource_delta',cardInstanceId:c.instanceId}],7).card).toBeUndefined();
  const used={...c,zone:'attack_area'};
  expect(tracker.ingest([used],[],8).card).toBeUndefined();
  const receipt={eventId:'e9',seq:9,kind:'master_ascension_used' as const,cardInstanceId:c.instanceId};
  expect(tracker.ingest([used],[receipt],9).card).toBe(used);
  expect(tracker.ingest([used],[receipt],9).card).toBeUndefined();
  const repeat={...receipt,eventId:'e10',seq:10};
  expect(tracker.ingest([used],[repeat],10).card).toBe(used);
  expect(tracker.ingest([c],[],3)).toEqual({reset:true,card:undefined});
  const event={...receipt,eventId:'e4',seq:4};
  expect(tracker.ingest([c],[event],4).card).toBe(c);
  expect(tracker.ingest([c],[event],4).card).toBeUndefined();
});
