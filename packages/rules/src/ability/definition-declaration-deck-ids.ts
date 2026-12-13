// Loader IDs must initialize independently of runtime/interpreter imports.
export const SET_OWNED_DEFINITION_SKILL_ACTIVE_EFFECT = 'set_owned_definition_skill_active' as const;
export const DEPLOYMENT_BATTERY_CHOICE_EFFECT = 'deployment_battery_choice' as const;
export const DECLARED_ATTRIBUTE_PLAY_RULE_EFFECT = 'declared_attribute_required_additional_play_rule' as const;
export const ZERO_MATCHING_OPPONENT_BASIC_ATTACKS_EFFECT = 'zero_matching_same_battlefield_opponent_basic_attacks' as const;
export const DECLARATION_SECRET_REWRITE_EFFECT = 'rewrite_definition_declaration_secret_until_combat' as const;
export const SCHEDULE_DECK_REBUILD_AFTER_UNLOCK_EFFECT = 'schedule_exact_deck_rebuild_after_unlock_round' as const;
export const REVEAL_SECRET_DECLARATIONS_EFFECT = 'reveal_secret_definition_declarations' as const;
