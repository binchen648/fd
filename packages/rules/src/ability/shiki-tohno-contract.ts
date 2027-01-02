import type {AuthoringAbility} from './types';
export const TOHNO_MASTER='master.shiki-tohno';
export const TOHNO_SOURCE=TOHNO_MASTER+'.skill.s1';
export const TOHNO_INVASION=TOHNO_MASTER+'.skill.invasion';
export const TOHNO_DEMON=TOHNO_MASTER+'.skill.demon';
export const TOHNO_SERPENT=TOHNO_MASTER+'.skill.serpent';
export const TOHNO_ASCENSION=TOHNO_MASTER+'.skill.ascension';
export const TOHNO_COMMUNION='shiki-tohno.communion';
export const TOHNO_CONTROL='shiki-tohno.ascend-devour';
export const TOHNO_SURGE='shiki-tohno.blood-surge';
export const TOHNO_REGRET='shiki-tohno.bitter-regret';
export const TOHNO_EFFECT='shiki_tohno_native';
const contracts:Record<string,{definition:string;kind:string;activation:unknown;targets:unknown[];effect:unknown}>=
{
  "shiki-tohno.ascend-devour": {
    "definition": "master.shiki-tohno.skill.s1",
    "kind": "passive",
    "activation": {
      "trigger": "while_active"
    },
    "targets": [],
    "effect": {
      "type": "shiki_tohno_native",
      "operation": "ascend_devour"
    }
  },
  "shiki-tohno.blood-surge": {
    "definition": "master.shiki-tohno.skill.invasion",
    "kind": "passive",
    "activation": {
      "trigger": "while_active"
    },
    "targets": [],
    "effect": {
      "type": "shiki_tohno_native",
      "operation": "blood_surge"
    }
  },
  "shiki-tohno.communion": {
    "definition": "master.shiki-tohno.skill.invasion",
    "kind": "phase_action",
    "activation": {
      "phase": "combat",
      "opens": "controller_combat_action_window",
      "requiresSourceState": "active"
    },
    "targets": [
      {
        "id": "tohno_opponent",
        "type": "player",
        "selector": "all_opponents",
        "count": {
          "min": 1,
          "max": 1
        }
      },
      {
        "id": "tohno_discard",
        "type": "card_instance",
        "scope": {
          "zone": "discard",
          "owner": "any"
        },
        "count": {
          "min": 0,
          "max": 1
        }
      },
      {
        "id": "tohno_exchange",
        "type": "card_instance",
        "scope": {
          "zone": "hand",
          "owner": "any"
        },
        "count": {
          "min": 1,
          "max": 1
        }
      }
    ],
    "effect": {
      "type": "shiki_tohno_native",
      "operation": "communion"
    }
  },
  "shiki-tohno.spirit-of-vengeance": {
    "definition": "master.shiki-tohno.skill.demon",
    "kind": "passive",
    "activation": {
      "trigger": "while_active"
    },
    "targets": [],
    "effect": {
      "type": "shiki_tohno_native",
      "operation": "spirit_of_vengeance"
    }
  },
  "shiki-tohno.serpent": {
    "definition": "master.shiki-tohno.skill.serpent",
    "kind": "passive",
    "activation": {
      "trigger": "while_active"
    },
    "targets": [],
    "effect": {
      "type": "shiki_tohno_native",
      "operation": "serpent"
    }
  },
  "shiki-tohno.bitter-regret": {
    "definition": "master.shiki-tohno.skill.ascension",
    "kind": "forced_trigger",
    "activation": {
      "trigger": "after_master_ascension_unlocked"
    },
    "targets": [],
    "effect": {
      "type": "shiki_tohno_native",
      "operation": "bitter_regret"
    }
  }
};
function equal(a:unknown,b:unknown):boolean{
 if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equal(v,b[i]));
 const x=a as Record<string,unknown>,y=b as Record<string,unknown>;
 return Object.keys(x).length===Object.keys(y).length&&Object.keys(x).every(k=>Object.prototype.hasOwnProperty.call(y,k)&&equal(x[k],y[k]));
}
export function isTohnoCandidate(a:AuthoringAbility):boolean{return Object.prototype.hasOwnProperty.call(contracts,a.id)||a.effects.some(e=>e.type===TOHNO_EFFECT);}
export function isTohnoAbility(a:AuthoringAbility,definition:string):boolean{
 const c=contracts[a.id];
 return !!c&&c.definition===definition&&a.kind===c.kind&&equal(a.activation,c.activation)&&equal(a.targets,c.targets)&&a.effects.length===1&&equal(a.effects[0],c.effect)&&
 !a.conditions.length&&!a.cost.length&&!a.creates.length&&!a.ruleModifiers.length&&!a.bindings?.length&&[a.limit,a.lifecycle,a.visibility].every(x=>equal(x,{}))&&
 Object.keys(a.responseWindow).every(k=>['order','passBehavior'].includes(k))&&a.execution.mode==='automatic'&&!a.execution.allowedOperations.length;
}
