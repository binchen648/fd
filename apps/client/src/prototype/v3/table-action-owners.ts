import type { ClientAvailableAction as Action, ClientInteractionWindow as Window } from '../../state/playtest-fixture-loader';

// Projection-local identity. The two adapters assign unrelated actionIds to the
// same command. Include the complete wire payload (face, bid, event source,
// binding, variables, etc.); object key order is not part of its semantics.
export function commandKey(action: Action): string {
  const cmd = action.backendCommand;
  // A local preview may prefill the first candidate. The confirmation owner
  // edits a selection; the decision, not that preview, identifies its route.
  const route = cmd?.type === 'choose_target' ? { type: cmd.type, decisionId: cmd.decisionId } : cmd;
  return JSON.stringify([action.ownerPlayerId, route], (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
      : value);
}

const attributes: Record<string, string> = {
  strength: '力量', agility: '敏捷', magic: '魔术', magecraft: '魔术', special: '特殊', noble_phantasm: '宝具',
};

export function playChoiceLabel(action: Action) {
  const cmd = action.backendCommand;
  if (cmd?.type !== 'stage_attack_card' && cmd?.type !== 'play_card') return action.label;
  const face = cmd.faceDown ? '暗置' : '明置';
  const verb = cmd.type === 'stage_attack_card' ? '暂存' : '直接打出';
  if(cmd.cremationMode==='additional')return "\u8ffd\u52a0 "+verb;
  const attribute = cmd.declaredAttribute;
  const conversion = cmd.basicAttackConversion;
  if(conversion)return face+verb+' · 转换为'+({'basic.luck':'幸运','basic.surveil':'急行','basic.preparation':'远隔操作'} as const)[conversion];
  return face + verb + (attribute ? ' · ' + (attributes[attribute] ?? attribute) : '');
}

export function submitAttrs(action?: Action, protectSource = false) {
  const cmd = action?.backendCommand;
  return {
    'data-table-submit': cmd?.type,
    'data-table-face': !protectSource && (cmd?.type === 'stage_attack_card' || cmd?.type === 'play_card')
      ? cmd.faceDown ? 'down' : 'up' : undefined,
    'data-table-attribute': !protectSource && cmd && 'declaredAttribute' in cmd ? cmd.declaredAttribute : undefined,
    'data-table-submit-card': !protectSource && cmd && 'cardInstanceId' in cmd ? cmd.cardInstanceId : undefined,
  };
}

export function paymentMirror(w: Window) {
  return w.kind === 'payment' && w.actions.length > 0 &&
    w.actions.every(a => a.backendCommand?.type === 'activate_ability' && a.backendCommand.variableCosts?.length);
}

// Rebuild, never cache across revisions. Only a projected controller may own a
// window. Variable payment is an editor for an optional activation, not a gate.
export function routeTableActions(input: {
  viewer?: string;
  actions: readonly Action[];
  windows: readonly Window[];
  decisionId?: string;
  responseId?: string;
  skillCards: ReadonlySet<string>;
  residualCards: ReadonlySet<string>;
  specialCards: ReadonlySet<string>;
  hiddenSources?: ReadonlySet<string>;
}) {
  const { viewer, actions, windows, decisionId, responseId } = input;
  const owned = { windows: [] as Window[], phase: [] as Action[], skills: [] as Action[],
    special: [] as Action[], residual: [] as Action[], standard: [] as Action[] };
  if (!viewer) return owned;
  const seen = new Set<string>();
  const claim = (a: Action) => {
    if (!a.backendCommand || a.ownerPlayerId !== viewer) return false;
    const key = commandKey(a);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };
  const optional: Action[] = [];
  for (const win of windows) {
    if (win.controllerId !== viewer) continue;
    if (paymentMirror(win)) {
      optional.push(...win.actions);
      continue;
    }
    const response = win.kind === 'response';
    if (win.id !== (response ? responseId : decisionId)) continue;
    const matches = (a: Action) => {
      const cmd = a.backendCommand;
      if (cmd?.type === 'choose_target') return !response && cmd.decisionId === win.id;
      if (cmd?.type === 'resolve_response' || cmd?.type === 'decline_this_window')
        return response && cmd.windowId === win.id;
      return false;
    };
    const choices = [...win.actions.filter(a => matches(a) || a.backendCommand?.type === 'activate_ability'),
      ...actions.filter(matches)].filter(claim);
    if (choices.length) owned.windows.push({ ...win, actions: choices });
  }
  for (const action of [...actions, ...optional]) {
    const cmd = action.backendCommand;
    if (!cmd || !claim(action)) continue;
    // A dangling private command is never a free-standing phase ability.
    if (cmd.type === 'choose_target' || cmd.type === 'resolve_response' || cmd.type === 'decline_this_window') continue;
    if (cmd.type === 'activate_ability') {
      const id = cmd.cardInstanceId;
      if (cmd.variableCosts?.length || input.hiddenSources?.has(id)) owned.phase.push(action);
      else if (input.skillCards.has(id)) owned.skills.push(action);
      else if (input.specialCards.has(id)) owned.special.push(action);
      else if (input.residualCards.has(id) && !owned.residual.some(a => a.sourceCardInstanceId === id))
        owned.residual.push({ ...action, sourceCardInstanceId: id, abilityId: cmd.abilityId });
      else owned.phase.push(action); // hand, attack area, borrowed source, or extra residual options
    } else if (cmd.type === 'use_ruler_seal_binding') owned.phase.push(action);
    else if ('cardInstanceId' in cmd && input.skillCards.has(cmd.cardInstanceId)) owned.skills.push(action);
    else if ('cardInstanceId' in cmd && input.specialCards.has(cmd.cardInstanceId)) owned.special.push(action);
    else owned.standard.push(action);
  }
  return owned;
}
