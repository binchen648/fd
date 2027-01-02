import {originText} from './effect-labels';

export {originText,powerReason} from './effect-labels';

const reasons = new Map([
  ['cannot_win','本回合不能获胜'],
  ['mountain','《星间都市山脉》判定败北'],
  ['defeat','受到【败北】'],
  ['presence','气息遮断赋予【败北】'],
  ['highest_tie','符合资格且合计威力并列最高'],
  ['co_victory','能力使其共同获胜'],
  ['challenge','跨战场争夺成功'],
  ['displaced','被跨战场争夺者超越'],
  ['return_silence','归寂特殊结算'],
]);
const excludedKinds=new Set(['cannot_win','mountain','defeat','presence']);
const defeatedKinds=new Set(['defeat','presence','mountain']);
const list=(x:unknown):unknown[]=>Array.isArray(x)?x:[];
const fields=(x:unknown):Record<string,unknown>=>x && typeof x==='object'?x as Record<string,unknown>:{};
const display=(x:unknown)=>typeof x==='string'&&x.trim()&&x.length<=512?x.trim():'';
/** Use only the frozen receipt. Unknown legacy reasons stay generic. */
export function explainBattle(raw:Record<string,unknown>,id:string){
  const winner=list(raw.winnerPlayerIds).includes(id);
  const presence=!winner && list(raw.presenceConcealmentDefeatedPlayerIds).includes(id);
  const excluded=!winner && (presence || list(raw.excludedPlayerIds).includes(id));
  const lines:string[]=[],notes:string[]=[];
  let defeated=presence;
  for(const item of list(raw.verdicts)){
    const {kind,playerId,sources}=fields(item);
    if(playerId!==id || typeof kind!=='string' || !reasons.has(kind))continue;
    if(excludedKinds.has(kind)?!excluded:kind==='displaced'?winner||excluded:!winner)continue;
    defeated ||= defeatedKinds.has(kind);
    const names=list(sources).map(originText).filter(Boolean);
    const count=defeatedKinds.has(kind)&&names.length>1?'（'+names.length+' 层）':'';
    lines.push(reasons.get(kind)+count+(names.length?' · '+names.join('、'):''));
    for (const s of list(sources)) {
      const clause=display(fields(s).clause);
      if (clause && originText(s)) notes.push(originText(s)+'　'+clause);
    }
  }
  if(!lines.length && excluded) lines.push(presence?'气息遮断赋予【败北】':'失去本场获胜资格');
  const reason=lines.join('；')+(excluded?'，不参与最高威力比较':'');
  const suppressed=list(raw.lossEffectSuppressedPlayerIds).includes(id);
  if (suppressed) notes.push('本场战败后的效果被抑制');
  return {reason,notes:[...new Set(notes)],defeated,excluded};
}
