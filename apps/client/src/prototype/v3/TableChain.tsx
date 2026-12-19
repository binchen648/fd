import { interactionTitle, targetChoiceLabel } from './target-choice-display';
import { confirmedEffect, visibleEffectFace } from './TableEffectCues';
import { useEffect, useRef, useState } from 'react';
import type { PlaytestClientFixture } from '../../state/playtest-fixture-loader';
import { FdImage } from '../../components/FdImage';
import type { InspectableCard, ClientInteractionWindow } from '../../state/playtest-fixture-loader';

// A private wait never identifies a controller, even when the priority seat is known.
export function tableWaitLabel(waiting?: string) {
  return waiting === '等待主持人裁决' ? waiting : waiting ? '对手正在抉择' : undefined;
}

export function TableChain({ windowInfo, source, waiting, selected, speed, inspect, response, records=[], chain, cards, viewerPlayerId, decisionRibbon = false }: {
  viewerPlayerId?: string;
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
  decisionRibbon?: boolean;
}) {
  const visibleCard = (card?: InspectableCard) => visibleEffectFace(card, viewerPlayerId);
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
  const target = windowInfo?.candidates?.flatMap((c,i)=>selected.includes(c.id) ? [targetChoiceLabel(c,i,cards,viewerPlayerId,windowInfo)] : []).join('、');
  const id = chain?.chainId || waiting || windowInfo?.id || (response ? 'response' : '');
  const label = tableWaitLabel(waiting) ?? (response ? '等待你响应' : target ? '确认选择' : windowInfo ? interactionTitle(windowInfo, cards, viewerPlayerId) : '行动中');
  const kind = waiting === '等待主持人裁决' ? '裁决' : waiting ? '等待' : response ? '响应' : '选择';
  const title = card?.name ?? (waiting ? '静候' : response ? '应对' : '抉择');
  const previous = useRef('');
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
  // The decision ribbon owns current instructions when mounted. A real chain
  // still shows its steps; no second generic decision strip sits above it.
  if (decisionRibbon && !nodes.length) return null;
  const noble = card?.keywords?.includes('宝具') || card?.cardType.includes('宝具');
  return <section key={id} className={`table-chain ${noble ? 'is-noble' : ''} ${decisionRibbon ? 'is-companion' : ''}`} role="status" aria-label={kind + '进度'}>
    {card?.imageUrl && <button type="button" onClick={()=>inspect(card)} aria-label={`查看来源牌 ${title}`}>
      <FdImage src={card.imageUrl} alt=""/>
    </button>}
    <div className="chain-name"><small>{noble ? '宝 具' : card ? '技 能' : '对 局'}</small><strong>{title}</strong></div>
    <span className="chain-link" />
    {!decisionRibbon && <>
      <div className="chain-step"><b>{label}</b>{!waiting && target && <span>{target}</span>}</div>
      <span className="chain-link" />
    </>}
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
export function TableOutcomes({outcomes, cards, players, locations, viewerPlayerId}: {
  viewerPlayerId?: string;
  outcomes: readonly import('./table-visual-stream').Terminal[];
  cards: ReadonlyMap<string, InspectableCard>;
  players?: ReadonlyMap<string, string>;
  locations?: ReadonlyMap<string, string>;
}) {
  if (!outcomes.length) return null;
  const action = outcomes.filter(event => event.resolutionStatus !== 'declined');
  const root = action.find(event => !event.parentNodeId);
  // Surface the whole action's partial/blocked receipt before an applied
  // sibling. A root with no authoritative effect is not evidence of a hit.
  const primary = root && ['blocked', 'partial'].includes(confirmedEffect(root) ?? '') ? root
    : action.find(event => event.responseCardInstanceId && confirmedEffect(event) === 'applied')
      ?? root ?? action.find(event => event.responseCardInstanceId) ?? action[0];
  const outcome = primary && confirmedEffect(primary);
  const face = primary ? visibleEffectFace(cards.get((primary.responseCardInstanceId ?? primary.cardInstanceId) ?? ''),viewerPlayerId) : undefined;
  const actor = primary?.actorPlayerId ? players?.get(primary.actorPlayerId) : undefined;
  const target = outcome && outcome !== 'no_change' ? Array.from(new Set([
    ...(primary?.targetCardInstanceIds ?? []).map(id => visibleEffectFace(cards.get(id),viewerPlayerId)?.name),
    ...(primary?.targetPlayerIds ?? []).map(id => players?.get(id)),
    ...(primary?.affectedLocationIds ?? []).map(id => locations?.get(id)),
  ].filter((name): name is string => Boolean(name)))) : [];
  const heading = outcome === 'blocked' ? '抵抗' : outcome === 'partial' ? '部分抵抗'
    : outcome === 'applied' ? '效果生效' : primary?.resolutionStatus === 'cancelled' ? '行动中止'
      : outcome === 'no_change' ? '未产生变化' : primary ? '本次处理完毕' : '本次未响应';
  const category = face ? primary?.abilityCategory : undefined;
  const noble = outcome === 'applied' && face?.visibility === '公开' &&
    (category === 'noble_phantasm' || face.keywords?.includes('宝具'));
  return <aside role="status" aria-label="行动结果" className={'chain-outcomes' + (noble ? ' is-noble' : '')}
    data-outcome-tone={outcome ?? 'neutral'} key={outcomes[0].eventId}>
    {outcomes.map(event => <span key={event.eventId} data-chain-outcome={event.resolutionStatus} data-chain-effect={confirmedEffect(event)} />)}
    {noble && face?.imageUrl && <FdImage src={face.imageUrl} alt="" />}
    <div className="chain-receipt">
      <strong>{heading}</strong>
      {(actor || face) && <span>{[actor, face?.name].filter(Boolean).join(' · ')}</span>}
      {!!target.length && <span className="chain-receipt__hit">{outcome === 'blocked' ? '抵抗对象：' : outcome === 'partial' || (primary?.affectedLocationIds?.length ?? 0) > 1 ? '涉及：' : '落点：'}{target.join('、')}</span>}
    </div>
  </aside>;
}
