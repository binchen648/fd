/** Skadi S1 action is one shared usage surface. S2 only supplies the printed rune table. */
export const SKADI_RUNE_ACTION_COST = 3;
export type SkadiRune = 'far-journey'|'hurricane'|'death-thorn'|'freeze'|'mystic'|'enlightenment';
const RULES: readonly [string,string,SkadiRune][] = [
  ['迅捷','迅捷','far-journey'],
  ['迅捷','魔术','hurricane'],
  ['迅捷','特殊','death-thorn'],
  ['魔术','魔术','freeze'],
  ['魔术','特殊','mystic'],
  ['特殊','特殊','enlightenment'],
];

export const skadiRuneUseKey = (round:number,actor:string) => 'phase_action:'+round+':skadi-rune:'+actor;

export function availableSkadiRunes(facts:ReadonlyMap<string,readonly string[]>,ids:readonly string[]):SkadiRune[] {
  if(ids.length!==2 || ids[0]===ids[1])return [];
  const first=facts.get(ids[0]!), second=facts.get(ids[1]!);
  if(!first || !second)return [];
  return RULES.filter(([a,b])=>first.includes(a)&&second.includes(b)||first.includes(b)&&second.includes(a))
    .map(([, ,rune])=>rune);
}

export function skadiRuneUnused(usage:Readonly<Record<string,number>>,round:number,actor:string):boolean {
  return usage[skadiRuneUseKey(round,actor)]===undefined;
}

/** Called at the single authoritative confirmation after route-specific preflight. */
export function claimSkadiRuneUse(usage:Record<string,number>,round:number,actor:string,rune:SkadiRune):boolean {
  if(!skadiRuneUnused(usage,round,actor))return false;
  usage[skadiRuneUseKey(round,actor)]=1+RULES.findIndex(([, ,r])=>r===rune);
  return true;
}

export function hasSkadiRuneUse(usage:Readonly<Record<string,number>>,round:number,actor:string,rune:SkadiRune):boolean {
  return usage[skadiRuneUseKey(round,actor)]===1+RULES.findIndex(([, ,r])=>r===rune);
}
