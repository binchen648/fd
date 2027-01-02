import type { AuthoringAbility } from './types';
export const REINES_MASTER='master.reines';
export const REINES_MAIN='master.reines.skill.s1';
export const REINES_STOCK=["master.reines.skill.trimmau-slash","master.reines.skill.trimmau-confession","master.reines.skill.trimmau-wings"] as const;
export const REINES_ASCENSION='master.reines.skill.ascension';
export const REINES_EFFECTS=["reines_alchemist","reines_devil_steal","reines_devil_loss","reines_slash","reines_hand_power","reines_confession","reines_hand_mana","reines_reverse_step","reines_hand_step","reines_boiling_blood"] as const;
const contracts:Record<string,{definition:string;kind:string;activation:Record<string,unknown>;targets:unknown[];effect:Record<string,unknown>}>={
  "reines.alchemist": {
    "definition": "master.reines.skill.s1",
    "kind": "phase_action",
    "activation": {
      "phase": "action",
      "opens": "controller_action_window"
    },
    "targets": [
      {
        "id": "reines_stock",
        "type": "card_instance",
        "scope": {
          "zone": "outside_game",
          "owner": "controller",
          "controller": "self"
        },
        "count": {
          "min": 1,
          "max": 1
        }
      }
    ],
    "effect": {
      "type": "reines_alchemist", "target": "reines_stock"
    }
  },
  "reines.devil-steal": {
    "definition": "master.reines.skill.s1",
    "kind": "forced_trigger",
    "activation": {
      "trigger": "after_controller_wins_battle"
    },
    "targets": [
      {
        "id": "reines_loser",
        "type": "player",
        "selector": "all_opponents",
        "count": {
          "min": 1,
          "max": 1
        }
      }
    ],
    "effect": {
      "type": "reines_devil_steal", "target": "reines_loser"
    }
  },
  "reines.devil-loss": {
    "definition": "master.reines.skill.s1",
    "kind": "forced_trigger",
    "activation": {
      "trigger": "after_controller_loses_battle"
    },
    "targets": [],
    "effect": {
      "type": "reines_devil_loss"
    }
  },
  "reines.slash": {
    "definition": "master.reines.skill.trimmau-slash",
    "kind": "phase_action",
    "activation": {
      "phase": "action",
      "opens": "controller_action_window",
      "requiresSourceState": "active"
    },
    "targets": [
      {
        "id": "reines_extra",
        "type": "card_instance",
        "scope": {
          "zone": [
            "hand",
            "skill"
          ],
          "owner": "controller",
          "controller": "self"
        },
        "constraints": [
          {
            "type": "is_attack"
          }
        ],
        "count": {
          "min": 1,
          "max": 1
        }
      }
    ],
    "effect": {
      "type": "reines_slash", "target": "reines_extra"
    }
  },
  "reines.hand-power": {
    "definition": "master.reines.skill.trimmau-slash",
    "kind": "phase_action",
    "activation": {
      "phase": "combat",
      "opens": "controller_combat_action_window"
    },
    "targets": [],
    "effect": {
      "type": "reines_hand_power"
    }
  },
  "reines.confession": {
    "definition": "master.reines.skill.trimmau-confession",
    "kind": "phase_action",
    "activation": {
      "phase": "action",
      "opens": "controller_action_window",
      "requiresSourceState": "active"
    },
    "targets": [
      {
        "id": "reines_opponent",
        "type": "player",
        "selector": "all_opponents",
        "count": {
          "min": 1,
          "max": 1
        }
      }
    ],
    "effect": {
      "type": "reines_confession", "target": "reines_opponent"
    }
  },
  "reines.hand-mana": {
    "definition": "master.reines.skill.trimmau-confession",
    "kind": "phase_action",
    "activation": {
      "phase": "combat",
      "opens": "controller_combat_action_window"
    },
    "targets": [],
    "effect": {
      "type": "reines_hand_mana"
    }
  },
  "reines.reverse-step": {
    "definition": "master.reines.skill.trimmau-wings",
    "kind": "phase_action",
    "activation": {
      "phase": "action",
      "opens": "controller_action_window",
      "requiresSourceState": "active"
    },
    "targets": [
      {
        "id": "reines_destination",
        "type": "location",
        "constraints": [
          {
            "type": "reachable_along_arrows",
            "maxSteps": 1
          }
        ],
        "count": {
          "min": 1,
          "max": 1
        }
      }
    ],
    "effect": {
      "type": "reines_reverse_step", "target": "reines_destination"
    }
  },
  "reines.hand-step": {
    "definition": "master.reines.skill.trimmau-wings",
    "kind": "phase_action",
    "activation": {
      "phase": "combat",
      "opens": "controller_combat_action_window"
    },
    "targets": [
      {
        "id": "reines_destination",
        "type": "location",
        "constraints": [
          {
            "type": "reachable_along_arrows",
            "maxSteps": 1
          }
        ],
        "count": {
          "min": 1,
          "max": 1
        }
      }
    ],
    "effect": {
      "type": "reines_hand_step", "target": "reines_destination"
    }
  },
  "reines.boiling-blood": {
    "definition": "master.reines.skill.ascension",
    "kind": "passive",
    "activation": {},
    "targets": [],
    "effect": {
      "type": "reines_boiling_blood"
    }
  }
};
function equal(a:unknown,b:unknown):boolean {
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const x=a as Record<string,unknown>,y=b as Record<string,unknown>;
 const keys=Object.keys(x);return keys.length===Object.keys(y).length&&keys.every(k=>Object.prototype.hasOwnProperty.call(y,k)&&equal(x[k],y[k]));
}
export function isReinesCandidate(a:AuthoringAbility):boolean {
 return a.id.startsWith('reines.')||a.effects.some(e=>REINES_EFFECTS.includes(e.type as never));
}
export function isReinesAbility(a:AuthoringAbility,def:string):boolean {
 const x=contracts[a.id];return !!x&&x.definition===def&&a.kind===x.kind&&equal(a.activation,x.activation)&&equal(a.targets,x.targets)&&equal(a.effects,[x.effect])&&
 ![a.conditions,a.cost,a.creates,a.ruleModifiers,a.bindings??[]].some(x=>x.length)&&
 ![a.lifecycle,a.limit,a.visibility].some(x=>Object.keys(x).length)&&a.execution.mode==='automatic'&&!a.execution.allowedOperations.length;
}
export function isReinesHandAbility(a:AuthoringAbility,def:string):boolean {
 return ['reines.hand-power','reines.hand-mana','reines.hand-step'].includes(a.id)&&isReinesAbility(a,def);
}
