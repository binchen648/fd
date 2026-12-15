import { confirmedEffect, visibleEffectFace } from './TableEffectCues';
import { useEffect, useRef, useState } from 'react';
import type { PlaytestClientFixture } from '../../state/playtest-fixture-loader';
import { FdImage } from '../../components/FdImage';
import type { InspectableCard, ClientInteractionWindow } from '../../state/playtest-fixture-loader';

export function TableChain({ windowInfo, source, waiting, selected, speed, inspect, response, records=[], chain, cards }: {
  chain?: PlaytestClientFixture['activeChain'];
  cards?: ReadonlyMap<string, InspectableCard>;
  records?: string[];
  windowInfo?: ClientInteractionWindow;
  source?: InspectableCard;
  waiting?: string;
  selected: string[];
  speed: number;
  inspect: (card:InspectableCard)=>void;
  response: boolean;
}) {
  const visibleCard = (value?: InspectableCard) => value && value.visibility !== '暗置'
    && value.name !== '暗置卡' && value.name !== value.definitionId && value.name !== value.instanceId ? value : undefined;
  const face = (id?: string) => id ? visibleCard(cards?.get(id)) : undefined;
  const nodes = chain?.nodes ?? [];
  const focused = nodes.find(n => n.nodeId === chain?.resolvingNodeId);
  const current = focused ?? nodes.find(n => n.nodeId === windowInfo?.nodeId);
  const card = !waiting ? (current?.sourceCardInstanceId ? face(current.sourceCardInstanceId) : visibleCard(source)) : undefined;
  const currentRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const item = currentRef.current;
    if (item?.parentElement) item.parentElement.scrollLeft = item.offsetLeft - (item.parentElement.clientWidth - item.clientWidth) / 2;
  }, [chain?.resolvingNodeId, nodes.length]);
  const target = windowInfo?.candidates?.filter(c=>selected.includes(c.id)).map(c=>c.label).join('、');
  const id = chain?.chainId || waiting || windowInfo?.id || (response ? 'response' : '');
  const label = waiting ? (waiting.includes('裁决') ? '等待主持人裁决' : '对手正在抉择') : response ? '等待你响应' : target ? '确认选择' : windowInfo?.title ?? '行动中';
  const kind = waiting?.includes('裁决') ? '裁决' : waiting || response ? '响应' : '选择';
  const title = card?.name ?? (waiting ? '静候' : response ? '应对' : '抉择');
  const previous = useRef('');
  const origin = useRef<HTMLDivElement>(null);
  const destination = windowInfo?.candidates?.find(c=>selected.includes(c.id));
  useEffect(()=>{
    if (!destination || waiting || !speed || !origin.current || !window.matchMedia ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const attr = destination.kind === 'location' ? 'data-location-id' : destination.kind === 'player' ? 'data-vfx-anchor' : 'data-card-id';
    const key = destination.kind === 'player' ? 'player:' + destination.id : destination.id;
    const node = Array.from(document.querySelectorAll<HTMLElement>('[' + attr + ']')).find(el=>el.getAttribute(attr)===key);
    if (!node) return;
    const start = origin.current.getBoundingClientRect();
    const end = node.getBoundingClientRect();
    const x = start.left + start.width / 2, y = start.bottom;
    const dx = end.left + end.width / 2 - x, dy = end.top + end.height / 2 - y;
    const line = document.createElement('span');
    line.className='chain-route';
    Object.assign(line.style,{left:x+'px',top:y+'px',width:Math.hypot(dx,dy)+'px',rotate:Math.atan2(dy,dx)+'rad'});
    document.body.append(line);
    const anim=line.animate?.([{transform:'scaleX(0)',opacity:0},{transform:'scaleX(1)',opacity:1,offset:.55},{transform:'scaleX(1)',opacity:0}],
      {duration:750/speed,easing:'ease-out'});
    if(anim) anim.onfinish=()=>line.remove(); else line.remove();
    const pulse = node.animate?.([{boxShadow:'0 0 0 0 #a5eeff00'}, {boxShadow:'0 0 0 2px #a5eeff,0 0 16px #62d0ee88'}, {boxShadow:'0 0 0 5px #a5eeff00'}], {delay:340/speed,duration:420/speed});
    return ()=>{pulse?.cancel();anim?.cancel();line.remove()};
  },[destination?.id,destination?.kind,waiting,speed]);
  const [finished,setFinished] = useState('');
  useEffect(() => {
    const ended = previous.current;
    previous.current = id ? kind : '';
    if (id || !ended || !speed) {
      setFinished('');
      return;
    }
    setFinished(ended);
    const timer = window.setTimeout(() => setFinished(''), 850);
    return () => window.clearTimeout(timer);
  }, [id, kind, speed]);
  if (!id) return finished && speed ? <div className="chain-vanish" role="status"><span className="chain-sr">{finished}窗口已关闭</span></div> : null;
  const noble = card?.keywords?.includes('宝具') || card?.cardType.includes('宝具');
  return <section key={id} className={`table-chain ${noble ? 'is-noble' : ''}`} role="status" aria-label={kind + '进度'}>
    {card?.imageUrl && <button type="button" onClick={()=>inspect(card)} aria-label={`查看来源牌 ${title}`}>
      <FdImage src={card.imageUrl} alt=""/>
    </button>}
    <div className="chain-name"><small>{noble ? '宝 具' : card ? '技 能' : '对 局'}</small><strong>{title}</strong></div>
    <span className="chain-link" />
    <div className="chain-step" ref={origin}><b>{label}</b>{!waiting && target && <span>{target}</span>}</div>
    <span className="chain-link" />
    {records.length > 0 && <details className="chain-recent">
      <summary>本轮近期操作</summary>
      <ol>{records.map((r,i)=><li key={i}>{r}</li>)}</ol>
    </details>}
    {nodes.length ? <ol className="chain-path" aria-label="行动顺序" tabIndex={0}>
      {nodes.map((node,index) => {
        const parent = nodes.findIndex(n => n.nodeId === node.parentNodeId);
        const active = node === focused;
        const trigger = !waiting ? face(node.sourceCardInstanceId) : undefined;
        const reply = !waiting ? face(node.responseCardInstanceId) : undefined;
        const label = node.kind === 'response' ? '响应' : node.kind === 'decision' ? '选择' : '起手';
        const title = node.kind === 'response' ? reply?.name : trigger?.name;
        return <li key={node.nodeId} ref={active ? currentRef : undefined} data-chain-node-id={node.nodeId}
          data-parent-node-id={node.parentNodeId} data-chain-status={node.status} data-chain-effect={node.effectOutcome} aria-current={active ? 'step' : undefined}>
          <span>{parent >= 0 ? '↳ ' + (parent + 1) : '◆'} {label} {index + 1}</span>
          <b>{node.status === 'declined' ? '略过' : title ?? (active ? '行动中' : '◇')}</b>
        </li>;
      })}
    </ol> : <span className="chain-glint" aria-hidden="true" />}
  </section>;
}


// Terminal events can outlive the chain. They never imply that a whole ability
// was blocked, nor that declining an optional response defeated the source.
export function TableOutcomes({outcomes, cards}: {
  outcomes: readonly import('./table-visual-stream').Terminal[];
  cards: ReadonlyMap<string, InspectableCard>;
}) {
  if (!outcomes.length) return null;
  // Do not treat a declined sibling or a partial result as a whole-chain block.
  const action = outcomes.filter(event=>event.resolutionStatus !== 'declined');
  const primary = action.find(event=>event.responseCardInstanceId && confirmedEffect(event)==='applied')
    ?? action.find(event=>!event.parentNodeId)
    ?? action.find(event=>event.responseCardInstanceId)
    ?? action[0];
  const face = primary ? visibleEffectFace(cards.get((primary.responseCardInstanceId ?? primary.cardInstanceId) ?? '')) : undefined;
  const publicFace = face?.visibility === '公开' ? face : undefined;
  const outcome = primary && confirmedEffect(primary);
  const cancelled = primary?.resolutionStatus === 'cancelled';
  const title = outcome === 'blocked' ? '抵抗' : outcome === 'partial' ? '部分抵抗'
    : cancelled ? '中止' : outcome === 'applied' ? publicFace?.name : undefined;
  const noble = outcome === 'applied' && !!publicFace &&
    (primary?.abilityCategory === 'noble_phantasm' || publicFace.keywords?.includes('宝具'));
  return <aside role="status" className={'chain-outcomes' + (noble ? ' is-noble' : '')} key={outcomes[0].eventId}>
    {outcomes.map(event => <span key={event.eventId} data-chain-outcome={event.resolutionStatus} data-chain-effect={confirmedEffect(event)} />)}
    {noble && publicFace?.imageUrl && <FdImage src={publicFace.imageUrl} alt="" />}
    {title ? <strong>{title}</strong> : <i aria-hidden="true" className="chain-afterglow" />}
  </aside>;
}
