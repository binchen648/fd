import type {AuthoringAbility} from './types';
export const KARIYA_MASTER='master.kariya';
export const KARIYA_WORM='master.kariya.skill.s1';
export const KARIYA_DREAM='master.kariya.skill.s2';
export const KARIYA_NEMESIS='master.kariya.skill.s3';
export const KARIYA_COLLAPSE='master.kariya.skill.s4';
export const KARIYA_ASCENSION='master.kariya.skill.ascension';
export const KARIYA_EFFECTS=['kariya_worm','kariya_assign','kariya_nemesis','kariya_collapse','kariya_reactor','kariya_join','kariya_move'] as const;
const contracts:Record<string,{definition:string;kind:string;activation:Record<string,unknown>;targets:unknown[];cost:unknown[];effect:Record<string,unknown>}>=
{
 "kariya.worm": {
  "definition": "master.kariya.skill.s1",
  "kind": "passive",
  "activation": {
   "trigger": "while_active"
  },
  "targets": [],
  "cost": [],
  "effect": {
   "type": "kariya_worm"
  }
 },
 "kariya.assign": {
  "definition": "master.kariya.skill.s2",
  "kind": "forced_trigger",
  "activation": {
   "trigger": "game_start"
  },
  "targets": [],
  "cost": [],
  "effect": {
   "type": "kariya_assign"
  }
 },
 "kariya.nemesis": {
  "definition": "master.kariya.skill.s3",
  "kind": "passive",
  "activation": {
   "trigger": "while_active"
  },
  "targets": [],
  "cost": [],
  "effect": {
   "type": "kariya_nemesis"
  }
 },
 "kariya.collapse": {
  "definition": "master.kariya.skill.s4",
  "kind": "forced_trigger",
  "activation": {
   "trigger": "phase_changed",
   "phase": "preparation"
  },
  "targets": [],
  "cost": [],
  "effect": {
   "type": "kariya_collapse"
  }
 },
 "kariya.reactor": {
  "definition": "master.kariya.skill.ascension",
  "kind": "passive",
  "activation": {
   "trigger": "while_active"
  },
  "targets": [],
  "cost": [],
  "effect": {
   "type": "kariya_reactor"
  }
 },
 "kariya.reactor-join": {
  "definition": "master.kariya.skill.ascension",
  "kind": "phase_action",
  "activation": {
   "phase": "action",
   "opens": "controller_action_window"
  },
  "targets": [],
  "cost": [
   {
    "type": "pay_mana",
    "amount": 4
   }
  ],
  "effect": {
   "type": "kariya_join"
  }
 },
 "kariya.reactor-move": {
  "definition": "master.kariya.skill.ascension",
  "kind": "phase_action",
  "activation": {
   "phase": "combat",
   "opens": "controller_combat_action_window"
  },
  "targets": [],
  "cost": [],
  "effect": {
   "type": "kariya_move"
  }
 }
};
function equal(a:unknown,b:unknown):boolean {
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const x=a as Record<string,unknown>,y=b as Record<string,unknown>;
 return Object.keys(x).length===Object.keys(y).length&&Object.keys(x).every(k=>Object.prototype.hasOwnProperty.call(y,k)&&equal(x[k],y[k]));
}
export function isKariyaCandidate(a:AuthoringAbility):boolean {
 return a.id.startsWith('kariya.')||a.effects.some(e=>KARIYA_EFFECTS.includes(e.type as never));
}
export function isKariyaAbility(a:AuthoringAbility,def:string):boolean {
 const x=contracts[a.id];
 return !!x&&x.definition===def&&a.kind===x.kind&&equal(a.activation,x.activation)&&equal(a.targets,x.targets)&&equal(a.cost,x.cost)&&equal(a.effects,[x.effect])&&
 ![a.conditions,a.creates,a.ruleModifiers,a.bindings??[]].some(v=>v.length)&&
 ![a.lifecycle,a.limit,a.visibility].some(v=>Object.keys(v).length)&&(!Object.keys(a.responseWindow).length||equal(a.responseWindow,{order:'turn_order',passBehavior:'decline_this_window'}))&&a.execution.mode==='automatic'&&!a.execution.allowedOperations.length;
}
