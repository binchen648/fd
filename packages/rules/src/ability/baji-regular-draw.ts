import type {AuthoringAbility} from './types';

export const bajiRegularDrawKey=(owner:string)=>'baji-regular-draw:'+owner;
export const bajiActivationKey=(source:string,owner:string)=>'li-baji:'+source+':'+owner;

/** Native persistent Baji is a committed pre-regular-play draw, not a new phase activation. */
export function isBajiRegularDrawAbility(a:AuthoringAbility):boolean {
 return a.kind==='phase_action'&&a.execution.mode==='automatic'&&a.activation.phase==='action'&&a.effects.length===1&&
  a.effects[0]?.type==='activate_baji_until_defeat'&&Object.keys(a.effects[0]).length===1&&a.targets.length===0;
}
