import {sameColorTokenAttribute,isColorTokenReplaceableAttribute} from './color-token';
import { isPrintedBasicAttackId } from './printed-legacy-basic-attacks';
import type { AuthoringCard } from './types';

export type BasicAttackConversionTarget = 'basic.luck' | 'basic.surveil' | 'basic.preparation';
const byPower: Readonly<Record<number,BasicAttackConversionTarget|undefined>> = {4:'basic.luck',3:'basic.surveil',2:'basic.preparation'};

/** Eligibility is based on the immutable native printed definition, never on a modified current power. */
export function basicAttackConversionTarget(original:AuthoringCard|undefined):BasicAttackConversionTarget|undefined {
  if (!original || original.cardType!=='basic_attack' || !isPrintedBasicAttackId(original.id)) return;
  const face=original.cardFace;
  const attrs=face.attributes;
  if (!Array.isArray(attrs) || attrs.length!==1 || typeof attrs[0]!=='string' || !isColorTokenReplaceableAttribute(attrs[0]) || sameColorTokenAttribute(attrs[0],'\u7279\u6b8a') || sameColorTokenAttribute(attrs[0],'\u5b9d\u5177')) return;
  return typeof face.basePower==='number' ? byPower[face.basePower] : undefined;
}

/** Current effective template; original definition and target template are both left intact. */
export function basicAttackConversionDefinition(original:AuthoringCard|undefined,target:AuthoringCard|undefined,retainOriginalAttributes:boolean):AuthoringCard|undefined {
  if (!original || !target || basicAttackConversionTarget(original)!==target.id || target.cardType!=='basic_attack') return;
  if (!retainOriginalAttributes) return target;
  const own=original.cardFace.attributes as string[];
  const converted=target.cardFace.attributes;
  if (!Array.isArray(converted) || !converted.every(a=>typeof a==='string')) return;
  return {...target,cardFace:{...target.cardFace, attributes:[...new Set([...own,...converted])]}};
}
