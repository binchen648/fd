import type {AuthoringAbility} from './types';
export const ARCUEID_MASTER='master.arcueid', ARCUEID_ANCESTOR=ARCUEID_MASTER+'.skill.s1', ARCUEID_MOON=ARCUEID_MASTER+'.skill.s1a', ARCUEID_FANTASY=ARCUEID_MASTER+'.skill.s2', ARCUEID_BLOOD=ARCUEID_MASTER+'.skill.s3', ARCUEID_CASTLE=ARCUEID_MASTER+'.skill.ascension';
export const ARCUEID_EFFECT='arcueid_native', ARCUEID_REQUIREMENT='arcueid_fantasy_declared_this_attempt';
export const ARCUEID_DECLARE='arcueid.fantasy-declare', ARCUEID_RESPONSE='arcueid.fantasy-response', ARCUEID_CLOSE_TARGET='arcueid_close', ARCUEID_STEAL_TARGET='arcueid_mana_target';
const contracts:Record<string,{definition:string;kind:string;activation:Record<string,unknown>;effect:Record<string,unknown>;targets:unknown[];limit:Record<string,unknown>}>={
  "arcueid.ancestor": {
    "definition": "master.arcueid.skill.s1",
    "kind": "forced_trigger",
    "activation": {
      "trigger": "game_start"
    },
    "effect": {
      "type": "arcueid_native",
      "operation": "ancestor"
    },
    "targets": [],
    "limit": {}
  },
  "arcueid.moon": {
    "definition": "master.arcueid.skill.s1a",
    "kind": "phase_action",
    "activation": {
      "phase": "advance",
      "opens": "controller_action_window"
    },
    "effect": {
      "type": "arcueid_native",
      "operation": "moon"
    },
    "targets": [],
    "limit": {}
  },
  "arcueid.fantasy-declare": {
    "definition": "master.arcueid.skill.s2",
    "kind": "phase_action",
    "activation": {
      "phase": "action",
      "opens": "controller_action_window"
    },
    "effect": {
      "type": "arcueid_native",
      "operation": "declare"
    },
    "targets": [],
    "limit": {
      "type": "per_game",
      "uses": 1,
      "scope": "this_card"
    }
  },
  "arcueid.fantasy-response": {
    "definition": "master.arcueid.skill.s2",
    "kind": "phase_action",
    "activation": {
      "phase": "combat",
      "opens": "controller_combat_action_window"
    },
    "effect": {
      "type": "arcueid_native",
      "operation": "response"
    },
    "targets": [
      {
        "id": "arcueid_close",
        "type": "card_instance",
        "count": {
          "min": 0,
          "max": 1
        },
        "scope": {
          "zone": "attack_area",
          "controller": "any"
        },
        "constraints": [
          {
            "type": "card_active"
          }
        ]
      }
    ],
    "limit": {
      "type": "per_round",
      "uses": 2,
      "scope": "this_card"
    }
  },
  "arcueid.blood-aura": {
    "definition": "master.arcueid.skill.s3",
    "kind": "passive",
    "activation": {
      "trigger": "while_active"
    },
    "effect": {
      "type": "arcueid_native",
      "operation": "blood-aura"
    },
    "targets": [],
    "limit": {}
  },
  "arcueid.blood-loss": {
    "definition": "master.arcueid.skill.s3",
    "kind": "forced_trigger",
    "activation": {
      "trigger": "round_end"
    },
    "effect": {
      "type": "arcueid_native",
      "operation": "blood-loss"
    },
    "targets": [],
    "limit": {}
  },
  "arcueid.blood-win": {
    "definition": "master.arcueid.skill.s3",
    "kind": "forced_trigger",
    "activation": {
      "trigger": "after_controller_wins_battle",
      "opens": "immediate"
    },
    "effect": {
      "type": "arcueid_native",
      "operation": "blood-win"
    },
    "targets": [
      {
        "id": "arcueid_mana_target",
        "type": "player",
        "count": {
          "min": 0,
          "max": 1
        },
        "scope": {
          "subject": "opponents"
        }
      }
    ],
    "limit": {}
  },
  "arcueid.castle": {
    "definition": "master.arcueid.skill.ascension",
    "kind": "passive",
    "activation": {
      "trigger": "while_active"
    },
    "effect": {
      "type": "arcueid_native",
      "operation": "castle"
    },
    "targets": [],
    "limit": {}
  }
};
function exact(a:unknown,b:unknown):boolean {
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const x=a as Record<string,unknown>,y=b as Record<string,unknown>;
 return Object.keys(x).length===Object.keys(y).length&&Object.keys(x).every(k=>Object.prototype.hasOwnProperty.call(y,k)&&exact(x[k],y[k]));
}
export function isArcueidCandidate(a:AuthoringAbility):boolean{return a.id.startsWith('arcueid.')||a.effects.some(e=>e.type===ARCUEID_EFFECT);}
export function isArcueidAbility(a:AuthoringAbility,def:string):boolean{
 const x=contracts[a.id];
 return !!x&&x.definition===def&&a.kind===x.kind&&exact(a.activation,x.activation)&&exact(a.targets,x.targets)&&exact(a.limit,x.limit)&&exact(a.effects,[x.effect])&&
 ![a.cost,a.conditions,a.creates,a.ruleModifiers,a.bindings??[]].some(v=>v.length)&&
 ![a.lifecycle,a.visibility].some(v=>Object.keys(v).length)&&(!Object.keys(a.responseWindow).length||exact(a.responseWindow,{order:'turn_order',passBehavior:'decline_this_window'}))&&a.execution.mode==='automatic'&&!a.execution.allowedOperations.length;
}
