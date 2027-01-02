import type {AuthoringAbility} from './types';
export const KADOC='master.kadoc',KADOC_SOURCE=KADOC+'.skill.s1',KADOC_RULE=KADOC+'.skill.s2',KADOC_ASCENSION=KADOC+'.skill.ascension';
export const KADOC_EFFECT='kadoc_native',KADOC_OPEN='kadoc.opening',KADOC_WIN='kadoc.victory',KADOC_QUICK='kadoc.quick-expansion';
export const KADOC_FROZEN='event.russia.frozen_land',KADOC_SURVIVAL='event.russia.survival_of_fittest',KADOC_EDICT='event.russia.imperial_edict';
export const KADOC_STOCK:Readonly<Record<string,number>>={[KADOC_FROZEN]:4,[KADOC_SURVIVAL]:2,[KADOC_EDICT]:2};
export function isKadocRussia(id:string):boolean{return Object.prototype.hasOwnProperty.call(KADOC_STOCK,id);}
const contracts:Record<string,{definition:string;kind:string;activation:unknown;targets:unknown[];effect:unknown;limit:unknown}>={
  "kadoc.opening": {
    "definition": "master.kadoc.skill.s1",
    "kind": "forced_trigger",
    "activation": {
      "trigger": "game_start"
    },
    "targets": [],
    "effect": {
      "type": "kadoc_native",
      "operation": "opening"
    },
    "limit": {
      "type": "per_game",
      "uses": 1,
      "scope": "this_card"
    }
  },
  "kadoc.victory": {
    "definition": "master.kadoc.skill.s1",
    "kind": "forced_trigger",
    "activation": {
      "trigger": "after_controller_wins_battle"
    },
    "targets": [],
    "effect": {
      "type": "kadoc_native",
      "operation": "victory"
    },
    "limit": {}
  },
  "kadoc.russia-immunity": {
    "definition": "master.kadoc.skill.s1",
    "kind": "passive",
    "activation": {
      "trigger": "while_active"
    },
    "targets": [],
    "effect": {
      "type": "kadoc_native",
      "operation": "immunity"
    },
    "limit": {}
  },
  "kadoc.insecurity": {
    "definition": "master.kadoc.skill.s1",
    "kind": "forced_trigger",
    "activation": {
      "trigger": "round_end"
    },
    "targets": [],
    "effect": {
      "type": "kadoc_native",
      "operation": "insecurity"
    },
    "limit": {}
  },
  "kadoc.expansion": {
    "definition": "master.kadoc.skill.s2",
    "kind": "passive",
    "activation": {
      "trigger": "while_active"
    },
    "targets": [],
    "effect": {
      "type": "kadoc_native",
      "operation": "expansion"
    },
    "limit": {}
  },
  "kadoc.quick-power": {
    "definition": "master.kadoc.skill.ascension",
    "kind": "passive",
    "activation": {
      "trigger": "while_active"
    },
    "targets": [],
    "effect": {
      "type": "kadoc_native",
      "operation": "quick_power"
    },
    "limit": {}
  },
  "kadoc.quick-expansion": {
    "definition": "master.kadoc.skill.ascension",
    "kind": "phase_action",
    "activation": {
      "phase": "action",
      "opens": "controller_action_window",
      "requiresSourceState": "active"
    },
    "targets": [],
    "effect": {
      "type": "kadoc_native",
      "operation": "quick_expansion"
    },
    "limit": {}
  }
};
function equal(a:unknown,b:unknown):boolean{
 if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equal(v,b[i]));
 const x=a as Record<string,unknown>,y=b as Record<string,unknown>;
 return Object.keys(x).length===Object.keys(y).length&&Object.keys(x).every(k=>Object.prototype.hasOwnProperty.call(y,k)&&equal(x[k],y[k]));
}
export function isKadocCandidate(a:AuthoringAbility):boolean{return Object.prototype.hasOwnProperty.call(contracts,a.id)||a.effects.some(e=>e.type===KADOC_EFFECT);}
export function isKadocAbility(a:AuthoringAbility,definition:string):boolean{
 const c=contracts[a.id];
 return !!c&&c.definition===definition&&a.kind===c.kind&&equal(a.activation,c.activation)&&equal(a.targets,c.targets)&&a.effects.length===1&&equal(a.effects[0],c.effect)&&
 !a.conditions.length&&!a.cost.length&&!a.creates.length&&!a.ruleModifiers.length&&!a.bindings?.length&&equal(a.limit,c.limit)&&[a.lifecycle,a.visibility].every(x=>equal(x,{}))&&
 Object.keys(a.responseWindow).every(k=>['order','passBehavior'].includes(k))&&a.execution.mode==='automatic'&&!a.execution.allowedOperations.length;
}
