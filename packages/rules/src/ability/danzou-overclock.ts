import type { AuthoringAbility, RuleNode } from './types';

export const DANZOU = 'servant.danzou';
export const DANZOU_OVERCLOCK_SOURCE = 'servant.danzou.skill.sc-danzou-2';
export const DANZOU_OVERCLOCK = 'sc-danzou-2.overclock';
export const DANZOU_NATIVE_SKILLS: readonly string[] = ["servant.danzou.skill.sc-danzou-1","servant.danzou.skill.sc-danzou-2","servant.danzou.skill.sc-danzou-3"];

const contract = {
  "id": "sc-danzou-2.overclock",
  "kind": "phase_action",
  "activation": {
    "phase": "action",
    "opens": "controller_action_window",
    "requiresSourceState": "active"
  },
  "conditions": [
    {
      "type": "source_owned"
    },
    {
      "type": "source_card_in_zone",
      "zone": "attack_area"
    },
    {
      "type": "not",
      "condition": {
        "type": "controller_servant_revealed"
      }
    }
  ],
  "targets": [
    {
      "id": "danzou-skills",
      "type": "card_instance",
      "scope": {
        "zone": [
          "hand",
          "skill"
        ],
        "owner": "controller",
        "controller": "self"
      },
      "count": {
        "min": 0,
        "max": 3
      },
      "constraints": [
        {
          "type": "or",
          "conditions": [
            {
              "type": "has_card_id",
              "cardId": "servant.danzou.skill.sc-danzou-1"
            },
            {
              "type": "has_card_id",
              "cardId": "servant.danzou.skill.sc-danzou-2"
            },
            {
              "type": "has_card_id",
              "cardId": "servant.danzou.skill.sc-danzou-3"
            }
          ]
        }
      ]
    }
  ],
  "effects": [
    {
      "type": "reveal_information",
      "subject": "controller.servant",
      "scope": "servant_package"
    },
    {
      "type": "play_selected_cards",
      "target": "danzou-skills"
    }
  ],
  "limit": {
    "type": "per_round",
    "uses": 1,
    "scope": "this_card"
  }
};

// Exact envelope so the threshold waiver cannot be granted by arbitrary card data.
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, canonical(v)]));
}
export function isDanzouOverclock(cardId: string | undefined, a: AuthoringAbility | RuleNode): boolean {
  const raw = a as RuleNode;
  if (cardId !== DANZOU_OVERCLOCK_SOURCE || raw.id !== DANZOU_OVERCLOCK ||
      (raw.execution as RuleNode | undefined)?.mode !== 'automatic' ||
      ['cost','creates','ruleModifiers','bindings'].some(k => Array.isArray(raw[k]) && (raw[k] as unknown[]).length !== 0) ||
      ['lifecycle','visibility'].some(k => raw[k] && Object.keys(raw[k] as object).length !== 0) ||
      Object.entries((raw.responseWindow ?? {}) as RuleNode).some(([k, v]) =>
        !(k === 'order' && v === 'turn_order') && !(k === 'passBehavior' && v === 'decline_this_window'))) return false;
  return Object.entries(contract).every(([k, v]) => JSON.stringify(canonical(raw[k])) === JSON.stringify(canonical(v)));
}
