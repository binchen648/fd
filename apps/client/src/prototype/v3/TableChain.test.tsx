import {fireEvent,render,screen} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import {TableChain} from './TableChain';

const card = {instanceId:'c',definitionId:'x',name:'黄金鹿与暴风夜',visibility:'公开' as const,
  cardType:'技能',keywords:['宝具'],ownerLabel:'玩家',rulesSummaryZh:'',imageUrl:'/card.png'};
const props={speed:1,inspect:vi.fn(),response:false,selected:[]};

it('distinguishes adjudication from response and hides private choices',()=>{
  const {container,rerender}=render(<TableChain {...props} waiting="等待主持人裁决" source={card}/>);
  expect(container.textContent).not.toMatch(/响应|黄金鹿/);
  expect(container.querySelector('img')).toBeNull();
  rerender(<TableChain {...props}/>);
  expect(screen.getByText(/裁决窗口已关闭/)).toBeTruthy();
});
it('labels target completion separately from a response',()=>{
  const {rerender}=render(<TableChain {...props} source={card} windowInfo={{id:'w',kind:'target',title:'选择目标',controllerId:'p2',actions:[]}}/>);
  fireEvent.click(screen.getByRole('button',{name:/查看来源牌/}));
  expect(props.inspect).toHaveBeenCalledWith(card);
  rerender(<TableChain {...props}/>);
  expect(screen.getByText(/选择窗口已关闭/)).toBeTruthy();
});
it('does not infer a source from available responses',()=>{
  const {container}=render(<TableChain {...props} response/>);
  expect(container.textContent).toContain('等待你响应');
  expect(container.querySelector('button')).toBeNull();
});

it('keeps confirmed response history separate from current private choices',()=>{
  const {container}=render(<TableChain {...props} waiting="等待响应结算" source={card}
    records={['你 · 发动响应','你 · 魔力 −2']}/>);
  expect(container.textContent).toContain('发动响应');
  expect(container.textContent).not.toContain(card.name);
});

it('displays real sibling responses in creation order with distinct trigger and reply faces',()=>{
  const {container,rerender}=render(<TableChain {...props} response
    cards={new Map([['trigger',card],['reply',{...card,name:'反击',instanceId:'r'}]])}
    chain={{chainId:'opaque-chain',resolvingNodeId:'sibling-b',nodes:[
      {nodeId:'root',kind:'action',status:'resolving',sourceCardInstanceId:'trigger'},
      {nodeId:'sibling-a',parentNodeId:'root',kind:'response',status:'resolved',sourceCardInstanceId:'trigger',responseCardInstanceId:'reply'},
      {nodeId:'sibling-b',parentNodeId:'root',kind:'response',status:'waiting',sourceCardInstanceId:'trigger'},
    ]}} />);
  expect([...container.querySelectorAll('[data-chain-node-id]')].map(n=>[n.getAttribute('data-chain-node-id'),n.getAttribute('data-parent-node-id')]))
    .toEqual([['root',null],['sibling-a','root'],['sibling-b','root']]);
  expect(container.querySelector('[aria-current=step]')?.getAttribute('data-chain-node-id')).toBe('sibling-b');
  expect(container.textContent).toContain('反击');
  expect(container.textContent).not.toMatch(/root|sibling|待结算/);
  rerender(<TableChain {...props} waiting="等待响应结算" chain={{chainId:'chain',nodes:[{kind:'decision',nodeId:'secret',status:'waiting',sourceCardInstanceId:'unknown'}]}}/>);
  expect(container.textContent).toContain('对手正在抉择');
  expect(container.textContent).not.toMatch(/secret|unknown|反击|黄金鹿|结算/);
});

it('leaves the pending prompt to the decision ribbon and does not animate an unsubmitted target', () => {
  const trail={chainId:'test-chain',resolvingNodeId:'step',nodes:[{
    nodeId:'step',kind:'action' as const,status:'resolving' as const,sourceCardInstanceId:'c'
  }]};
  const windowInfo={id:'w',kind:'target' as const,title:'请选一处地点',controllerId:'p1',actions:[],
    candidates:[{ id:'shinto',kind:'location' as const,label:'新都' }]};
  const {container,rerender}=render(<TableChain {...props} selected={['shinto']} speed={1}
    cards={new Map([['c',card]])} windowInfo={windowInfo} chain={trail} decisionRibbon/>);
  expect(container.querySelector('[aria-current=step]')).toBeTruthy();
  expect(screen.queryByText('确认选择')).toBeNull();
  expect(document.querySelector('.chain-route')).toBeNull();
  rerender(<TableChain {...props} response decisionRibbon/>);
  expect(screen.queryByText('等待你响应')).toBeNull();
});
