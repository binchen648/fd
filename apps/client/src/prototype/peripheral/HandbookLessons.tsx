import { useLayoutEffect, useRef, useState } from 'react';
import { definitions, phases, questions } from './handbook-data';
import { resolvePublicAssetUrl } from './peripheral-store';

function Choices({labels, value, choose}: {labels: readonly string[]; value: number; choose: (i:number)=>void}) {
  return <div className="hb-options">{labels.map((label,i)=>
    <button type="button" key={label} aria-pressed={value===i} onClick={()=>choose(i)}>{label}</button>)}</div>;
}

export function Timeline() {
  const [phase,setPhase] = useState(0);
  return <div className="hb-box">
    <Choices labels={phases.map(([title],i)=>`0${i+1}  ${title}`)} value={phase} choose={setPhase}/>
    <p aria-live="polite">{phases[phase][1]}</p>
  </div>;
}

export function Standings() {
  const [round,setRound] = useState(0);
  const [score,setScore] = useState(12);
  // Each round is an independent teaching example, including protected ties.
  const players = [22,18,15,12,score,8,6].map((points,i)=>({points,name:i===4?'你':'席位 '+(i+1)}))
    .sort((a,b)=>b.points-a.points);
  const cutoff = players[3-round].points;
  return <div className="hb-box">
    <h3>淘汰线演练 · 假设七人仍在场，且没有特殊修正</h3>
    <Choices labels={['第 8 回合','第 9 回合','第 10 回合']} value={round} choose={setRound}/>
    <label>你的战果　<input type="range" min="0" max="24" value={score} onChange={e=>setScore(+e.target.value)}/>　{score}</label>
    <p aria-live="polite">第 {4-round} 名为 {cutoff} 战果 · {players.filter(p=>p.points>=cutoff).length} 人存活 · 你{score>=cutoff?'存活':'淘汰'}</p>
    <div className="hb-scores">{players.map(p=><span key={p.name} className={p.points<cutoff?'out':''}>{p.name}<b>{p.points}</b>{p.points>=cutoff?'存活':'淘汰'}</span>)}</div>
  </div>;
}

function PrintedCard({name,path}: {name:string;path:string}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const art = <img alt={name+'卡面'} src={resolvePublicAssetUrl('assets/fd/real/'+path+'.png')}/>;
  return <>
    <button className="hb-art" type="button" onClick={()=>dialog.current?.showModal()} aria-label={`查看「${name}」`}>{art}{name}</button>
    <dialog ref={dialog} aria-label={name+'原图'}>{art}<button type="button" onClick={()=>dialog.current?.close()}>关闭卡面</button></dialog>
  </>;
}

export function VictoryExamples() {
  return <details className="hb-victories">
    <summary>特殊胜利 · 三张卡面实例</summary>
    <div>
      <article>
        <PrintedCard name="理想乡" path="production-servants/servant.morgan.skill.sc-morgan-1"/>
        <h3>摩根 · 累计移除</h3>
        <p>「业已无法抵达的理想乡」在赢得战斗时移除摩根所有已激活的宝具牌。以此法移除第七张后获胜。统计的是牌数，不是获胜场次。</p>
      </article>
      <article>
        <PrintedCard name="誓约胜利之剑" path="production-servants/servant.saber.skill.sc-saber-np"/>
        <h3>第 11 回合 · 战斗胜利</h3>
        <p>此牌的胜利条件要求赢得第 11 回合的战斗。在更早回合赢得战斗不会触发这条胜利条件。</p>
      </article>
      <article>
        <PrintedCard name="第三法" path="chm-used/masters/master-iliya/03"/>
        <h3>伊莉雅 · 共同胜利</h3>
        <p>解锁「第三法」后，当局势牌为「天之杯」时，未被淘汰的玩家全部获胜。</p>
      </article>
    </div>
  </details>;
}

function Power() {
  const [mode,setMode] = useState(0);
  const terrain = mode===1 || mode===2 ? 0 : 3;
  const penalty = mode===3 ? -1 : 0;
  return <>
    <p>先计算每张激活攻击的当前威力，再加上有效地利。接着处理合计威力加减，最后处理指定数值的设置效果。</p>
    <div className="hb-power hb-box">
      <div>
        <h3>深山町 · 教学算例</h3>
        <Choices labels={['通常结算','归家之路','离开原地利位','独立减益 −1']} value={mode} choose={setMode}/>
        <div className="hb-scores" aria-live="polite">
          {['力量攻击','迅捷攻击','迅捷强化','有效地利','令咒强化','其他修正','合计威力'].map((label,i)=>
            <span key={label}>{label}<b>{[5,3,1,terrain,2,penalty,11+terrain+penalty][i]}</b></span>)}
        </div>
        <p>{['两张攻击共 8 点，迅捷强化加 1，地利加 3，令咒战斗强化再加 2。','事件使该战场的地利不计入，包括效果额外提供的地利。这里没有另外扣除 3 点。','结算时已离开原位，原位置不再提供地利。本例没有其他地利来源。','假设另有合计威力 −1 的效果。地利仍然有效，减益单独计算。'][mode]}</p>
      </div>
      <PrintedCard name="归家之路" path="events-original/event.witch_on_the_holy_night.road_home"/>
    </div>
    <h3>同一张攻击，为什么会有两个数值？</h3>
    <p>基本威力先受修改，再计算当前威力。例中迅捷攻击基本威力为 3，强化后当前威力为 4。令咒加在玩家合计上，不会给每张牌各加 2。</p>
    <details><summary>展开计算顺序与来源关闭规则 · §12.2</summary>
      <p>基本威力、当前威力、合计加减和最终设置各自按局势、事件、自己、其他玩家顺位处理。地利单独按增加、乘法、设置处理。不能把不同层的翻倍合并到最后。</p>
      <p>依赖来源的威力效果通常要持续到结算。若此前来源已关闭，按失去该效果后的数值计算，另有持续规定时依其文字。</p>
    </details>
    <p>合计为 0 仍可能胜出。带有【败北】的玩家即使数值最高也不能获胜。</p>
  </>;
}

export function Lesson({id,entry}:{id:string;entry:string}) {
  const selected = useRef<HTMLDetailsElement>(null);
  useLayoutEffect(()=>{
    if (entry) selected.current?.scrollIntoView?.({block:'center'});
  },[entry,id]);
  switch(id) {
    case 'setup': return <>
      <h2>开局与资源 · §3–7</h2>
      <div className="hb-scores">{['起始魔力','魔力上限','通常补至','普通令咒'].map((label,i)=><span key={label}>{label}<b>{[4,12,3,3][i]}</b></span>)}</div>
      <p>以上为基础值，具体御主的开局文字优先。先决定起始玩家，通常顺时针行动。每回合结束后由原第二顺位先行动，跳过已淘汰者。</p>
      <h3>选择御主，召唤从者</h3>
      <p>通常自选御主，或经全员同意随机决定。公开御主和公开能力，处理游戏开始时效果。涉及从者的开局效果延后到召唤后。</p>
      <p>按本局方案确定从者并隐藏身份。概览和 3 张技能牌暗置，12 张攻击牌洗混成为牌库。准备阶段从牌库补手牌，已有 3 张或更多通常不抽。用过的普通攻击按规则进弃牌堆，技能攻击关闭后通常回技能区。个人牌库或事件牌库耗尽后还要抽牌时，洗混对应弃牌堆再抽。</p>
      <details><summary>房间选角 · 圣晶石 3X 与经典</summary>
        <p>当前房间的圣晶石模式不禁用御主。三名御主选一，按卡上标注获得圣晶石，先抽一名从者。经典模式按房间设置抽取 3 至 5 名从者，不购点。</p>
        <p>购点可再抽一名从者、增加一点开局魔力或增加一点伪战果。三项各从一枚起价，重复购买同项每次多花一枚。确认从者后余石清零。</p>
        <p>房间采用第 8、9、10 回合淘汰时比较战果与伪战果之和的规则。括号内的加值不改变实际战果，也不参与第 11 回合终局排名。</p>
      </details>
      <h3>局势影响全局，事件分战场放置</h3>
      <p>翻开局势时全员获得印刷魔力。通常深山町明置、新都暗置各一张事件，另按效果追加。行动阶段开始时揭示新都应展示的事件。</p>
    </>;
    case 'play': return <>
      <h2>出牌与能力 · §8–11、§13</h2>
      <Timeline/>
      <h3>常规出牌怎么选？</h3>
      <div className="hb-scores"><span>手牌 ＋ 手牌<b>常规组合</b></span><span>手牌 ＋ 技能攻击<b>通常需 8 魔力</b></span><span>两张技能攻击<b>通常需 8 魔力</b></span></div>
      <p>整批合法即可，不用先打手牌。八点看开始该次出牌前的持有量，费用另付。明置牌同时支付，不能中途补魔。</p>
      <p>不选择技能攻击时，尽可能用合法手牌出满两张。只有一张可出就出一张，没有可出的手牌攻击可以空过，即使还有可用技能攻击。</p>
      <p>战场通常至少一张明置，工房或侦查可全暗置。技能牌通常不能暗置。暗置仍算使用，但不付费、不激活、不计威力。</p>
      <p>若效果导致任何手牌都无法打出，或任何手牌都无法明置打出，先向所有玩家展示手牌，再尽可能暗置完成常规出牌。仍无法完成才按合法手牌数量处理。</p>
      <details><summary>追加打出与效果打出 · §9.6</summary>
        <p>需或可追加打出的牌与常规牌同时打出并支付，但不占常规两张的数量。效果额外打出的牌也不属于常规出牌。</p>
        <p>「打出一张攻击」可暗置。要求某属性或某基本威力时，必须明置以验证信息。</p>
      </details>
      <h3>发动、支付与响应</h3>
      <p>先核对来源、时机、目标、次数和代价。合法发动并支付后，效果仍可能被免疫。遇到明确响应窗口时按提示选择，放弃只处理当前机会。</p>
      <p>纯被动满足条件即适用。「被动／某阶段」可在对应时机使用，无需先激活该牌。每张牌的阶段能力通常每回合只能使用一次。</p>
      <details><summary>多个效果同时触发怎么办？ · §13</summary>
        <p>冲突时从低到高依次为普通效果、强制效果、无法使用某阶段能力、指定时点不会失效、无法被阻止。能并存的同级效果全部适用。</p>
        <p>同时发生的即时效果先处理局势，再处理事件，最后按顺位处理玩家的牌。同类局势或事件按进入游戏的顺序，同一玩家的多个效果由该玩家决定顺序。每处理完一个，重新检查后续目标和条件。</p>
      </details>
    </>;
    case 'power': return <><h2>威力与结算 · §12</h2><Power/></>;
    case 'terms': case 'faq': return <>
      <h2>{id==='terms'?'关键词百科 · §9–13':'常见问题'}</h2>
      {(id==='terms'?definitions:questions).map(([title,body])=>
        <details key={title} open={entry===title} ref={title===entry ? selected : undefined}>
          <summary>{title}</summary><p>{body}</p>
        </details>)}
    </>;
    default:return null;
  }
}
