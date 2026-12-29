import { useEffect, useRef, useState } from 'react';
import { nextSaintQuartzOptionCost, SAINT_QUARTZ_PURCHASE_OPTIONS as options,
  type SaintQuartzPurchaseOption as Option } from '@fd/rules/core/saint-quartz';
import type { RoomDraftProjection } from '@fd/rules/match-room';
import './saint-quartz.css';

const labels = {
  extra_servant: ['再抽 1 名从者', '增加一名候选', 'M3 8h12v15H3z M7 5h12v14 M11 2h11v13'],
  extra_mana: ['开局魔力 +1', '开局时获得', 'M12 2C9 8 5 11 5 15a7 7 0 0 0 14 0c0-4-4-7-7-13z M9 16q0 2 3 3'],
  pseudo_vp: ['伪战果 +1', '仅用于淘汰判定', 'M12 2 3 6v6q0 6 9 10 9-4 9-10V6z M8 12h8 M12 8v8'],
} as const;

export function QuartzGem() {
  return <svg className="sq-gem" aria-hidden="true" viewBox="0 0 40 46">
    <path fill="#83dfff" d="M20 1 38 14 35 32 20 45 4 32 1 14Z"/>
    <path fill="#bf96ff" d="M20 1 28 16 20 45 38 14Z"/>
    <path fill="#4778d4" d="M1 14 20 45 12 16Z"/>
    <path fill="#62efdd" d="M12 16 20 1 28 16 20 45Z"/>
    <path fill="#ffdc92" d="M4 32 12 16 20 45Z"/>
    <path fill="#f094c6" d="M35 32 28 16 20 45Z"/>
    <path fill="#fff" d="M20 1 23 15 38 14 23 19 20 35 17 19 1 14 17 15Z"/>
  </svg>;
}

interface Props {
  draft: RoomDraftProjection;
  pending: boolean;
  buy?: (option:Option)=>void;
}

export function SaintQuartzShop({draft,pending,buy}:Props) {
  const seat = draft.myDraft;
  const balance = seat?.saintQuartz;
  const counts = seat?.purchased;
  const last = useRef({balance,counts});
  const [receipt,setReceipt] = useState<{item:Option;spent:number}|null>(null);
  // Only acknowledge an actual decrease with a corresponding purchase in this seat's projection.
  useEffect(()=>{
    const prev=last.current;
    last.current={balance,counts};
    if (balance===undefined || prev.balance===undefined || !counts || !prev.counts || balance>=prev.balance) return;
    const changed=options.filter(key=>counts[key]>prev.counts![key]);
    if (changed.length===1) setReceipt({item:changed[0],spent:prev.balance-balance});
  },[balance,counts]);
  useEffect(()=>{
    if (!receipt) return;
    const id=window.setTimeout(()=>setReceipt(null),2400);
    return ()=>window.clearTimeout(id);
  },[receipt]);
  if(!seat || balance===undefined || !counts) return <div role="status">正在同步圣晶石…</div>;
  return <section className="fd-saint-quartz-shop" aria-label="圣晶石消费" aria-busy={pending}>
    <header>
      <div className="sq-wallet" key={balance}><QuartzGem/><strong>✦ 圣晶石：{balance}</strong>
        {receipt && <i aria-hidden="true"/>}
      </div>
      <div role="status" className="sq-feedback">
        {receipt ? <span key={balance}>已购入 · {labels[receipt.item][0]}　−{receipt.spent} 石</span>
          : balance===0 ? '圣晶石已用完，可直接确认从者' : '同项每次涨价 1 石 · 确认从者后余石清零'}
      </div>
    </header>
    <div className="sq-offers">
      {options.map(item=>{
        const cost=nextSaintQuartzOptionCost(counts,item);
        const [name,detail,icon]=labels[item];
        const pool=draft.remainingServantPoolCount;
        const blocked=item==='extra_servant' && !pool;
        const reason=blocked ? pool===0?'从者池已空':'从者池同步中' : balance<cost?'圣晶石不足':undefined;
        const summary=item==='extra_servant' ? '候选 '+seat.servantChoices.length+' 名'
          : item==='extra_mana' ? '开局魔力 +'+counts.extra_mana
          : '伪战果 +'+counts.pseudo_vp+'（仅淘汰生效）';
        return <button key={item} type="button" data-item={item} aria-label={name+'（'+cost+' 石）'}
          aria-describedby={'sq-'+item} title={reason ?? detail} disabled={pending||!!reason||!buy}
          onClick={()=>buy?.(item)}>
          <svg viewBox="0 0 25 25" aria-hidden="true"><path d={icon}/></svg>
          <span><strong>{name}</strong><small id={'sq-'+item}>{reason ?? detail} · 已购 {counts[item]}</small></span>
          <b>{cost} 石</b>
          <span className="sq-owned" key={counts[item]}>{summary}</span>
        </button>;
      })}
    </div>
  </section>;
}
