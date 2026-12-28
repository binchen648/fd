import {
  KNOWN_CARD_VISIBILITIES,
  type ClientAvailableAction,
  type ClientInteractionWindow,
  type InspectableCard,
  type InspectableCardVisibility,
} from '../../state/playtest-fixture-loader';
import { isHiddenSecretCard } from './f05d/f05d-card-meta';

type Candidate = NonNullable<ClientInteractionWindow['candidates']>[number];
type Cards = ReadonlyMap<string, InspectableCard>;

/** Match board display locations without interpreting or rewriting the submission id. */
export function isLocationCandidateFor(candidate: Candidate, locationId: string): boolean {
  if (candidate.kind !== 'location') return false;
  if (candidate.locationId !== undefined) return candidate.locationId === locationId;
  // Compatibility for ordinary and Carmilla location candidates in old projections.
  return candidate.id === locationId || candidate.id === `carmilla-deployment:${locationId}`;
}

function isKnownCardVisibility(value: string): value is InspectableCardVisibility {
  return (KNOWN_CARD_VISIBILITIES as readonly string[]).includes(value);
}

function isVisibilityAllowedForViewer(visibility: InspectableCardVisibility, viewer?: string): boolean {
  switch (visibility) {
    case '公开':
    case 'public':
      return true;
    case '仅本人':
    case 'owner_only':
    case '获准查看':
      return Boolean(viewer);
    case '暗置':
    case '背面暗置':
    case 'hidden':
      return false;
    default: {
      const exhaustive: never = visibility;
      return exhaustive;
    }
  }
}

// "仅本人" / "获准查看" are emitted by the current viewer's projection, never a
// client-side guess or a spectator face.
export function interactionFace(card?: InspectableCard, viewer?: string) {
  if (!card || isHiddenSecretCard(card) || !isKnownCardVisibility(card.visibility)) return undefined;
  return isVisibilityAllowedForViewer(card.visibility, viewer) ? card : undefined;
}

function isContestSealWindow(win: Pick<ClientInteractionWindow,'id'|'controllerId'>|undefined, viewer?:string) {
  return !!viewer && win?.controllerId===viewer && /^chaos-beast-scramble-[1-9][0-9]*$/.test(win.id);
}

// Only candidates from the server's exact, public event-placement projection carry this marker.
export function isControllerPublicEventResponse(win: ClientInteractionWindow, viewer?: string) {
  return win.kind === 'response' && !!viewer && viewer === win.controllerId && !!win.candidates?.length &&
    win.candidates.every(c => c.kind === 'option' && 'publicEventResponse' in c && c.publicEventResponse === true);
}

export function interactionTitle(win: ClientInteractionWindow, cards?: Cards, viewer?: string) {
  if (viewer && win.controllerId !== viewer) return '等待其他玩家';
  if (isControllerPublicEventResponse(win, viewer)) return win.title;
  if (win.sourceCardInstanceId && !interactionFace(cards?.get(win.sourceCardInstanceId), viewer)) {
    return { target: '选择目标', response: '响应窗口', mode: '选择模式', payment: '确认支付', variable: '选择数值' }[win.kind];
  }
  return isContestSealWindow(win,viewer) ? '争夺令咒：选择一项效果' : win.title;
}

const CONTEST_MOVES: Readonly<Record<string,string>> = {
  magic_workshop:'魔术工房', miyama_town:'深山町', shinto:'新都', recon:'侦察',
  moon_holy_grail:'月之圣杯',
};

type WindowSource = Pick<ClientInteractionWindow,'id'|'controllerId'|'abilityId'|'sourceCardInstanceId'|'publicSeats'>;
export function authorizedChoiceAbility(win?: WindowSource, cards?: Cards, viewer?:string) {
  if (!viewer || !win?.sourceCardInstanceId || win.controllerId !== viewer) return undefined;
  const face=interactionFace(cards?.get(win.sourceCardInstanceId),viewer);
  return face?.instanceId===win.sourceCardInstanceId ? win.abilityId : undefined;
}
const BASE_ATTRIBUTES = ['力量','迅捷','魔术'];
const LABELS: Readonly<Record<string,Readonly<Record<string,string>>>> = {
  'sc-lishuwen-2.release-jin': {discard:'弃置劲', 'reveal-remove':'展示并移除劲'},
  'sc-izou-2.leave': {defeat:'令离开的对手败北',decline:'不令其败北'},
  'sc-gilles-np.anchor': {place:'放置在所在战场',close:'关闭此牌'},
  'sc-kagetora-2.after-move': {'明置':'明置打出','暗置':'暗置打出'},
  'celenike.ascension.pain-stake': {pay_mana:'支付2点魔力',discard_all:'弃置全部手牌'},
  'sc-melusine-2.peri-dancer': {normal:'打出至多2张基础攻击',moved:'抽1张牌，再打出至多3张基础攻击'},
};
function semanticOption(ability:string|undefined,id:string,seats?:WindowSource['publicSeats']) {
  if (!ability) return;
  if (Object.prototype.hasOwnProperty.call(LABELS,ability) && Object.prototype.hasOwnProperty.call(LABELS[ability]!,id)) return LABELS[ability]![id];
  if (ability==='sc-lishuwen-2.release-jin' && /^-?(0|[1-9][0-9]*)$/.test(id)) {
    if (id==='0') return '不改变合计威力';
    return '合计威力 ' + (id.startsWith('-') ? '−'+id.slice(1) : '+'+id);
  }
  if (ability.endsWith('.alter-ego-transform') && BASE_ATTRIBUTES.includes(id)) return id;
  if (ability==='sc-skadi-3.castle-power' && [...BASE_ATTRIBUTES,'特殊'].includes(id)) return id;
  if (ability==='sc-emiya-alt-2.recycle-discard' && [...BASE_ATTRIBUTES,'特殊','宝具'].includes(id)) return id;
  if (ability==='servant.hokusai.skill.sc-hokusai-2.color-tokens') {
    if ([...BASE_ATTRIBUTES,'特殊','宝具'].includes(id)) return id;
    if (id==='done') return '结束放置';
  }
  if (ability==='caren.s3.bind-opponent') {
    const match=/^(.+)::penalty:([1-5])$/.exec(id);
    const seat = match && seats && Object.prototype.hasOwnProperty.call(seats,match[1]!) ? seats[match[1]!] : undefined;
    if (match && Number.isSafeInteger(seat)) return seat+'号位：自己的回合不能移动，合计威力 −'+match[2];
  }
}
export function targetChoiceLabel(candidate: Candidate, index: number, cards?: Cards, viewer?: string,
  win?: WindowSource) {
  // Only label options already offered in this player's authorized window.
  if(candidate.kind==='option' && isContestSealWindow(win,viewer)){
    if(candidate.id==='mana')return '获得 2 魔力，并抽 1 张兽';
    if(candidate.id==='victory')return '本回合获胜后 +2 战果';
    if(candidate.id==='beast')return '额外打出一张兽';
    if(candidate.id.startsWith('move:')){
      const destination=candidate.id.slice(5);
      const location=Object.prototype.hasOwnProperty.call(CONTEST_MOVES,destination) ? CONTEST_MOVES[destination] : undefined;
      return location ? '移至'+location : '移动至相邻地点';
    }
  }
  const card = cards?.get(candidate.id);
  // A hidden card may still be a legal target. Keep the ordinal and the
  // authoritative payload, but never the label, ID, image or private metadata.
  const face = interactionFace(card, viewer);
  if (candidate.kind === 'card') {
    const rawLabel = candidate.label?.trim();
    const isAuthorizedController = !!viewer && win?.controllerId === viewer;
    const isSafeChineseLabel = !!rawLabel && rawLabel !== candidate.id && /\p{Script=Han}/u.test(rawLabel) &&
      rawLabel !== '暗置卡' && rawLabel !== '暗置牌';
    // Opening exposes only these unordered deck candidates to their chooser,
    // even when a hidden placeholder exists in table cards.
    if (candidate.zone === 'deck' && isSafeChineseLabel &&
        authorizedChoiceAbility(win, cards, viewer) === 'goredolf.opening' &&
        cards?.get(win?.sourceCardInstanceId ?? '')?.definitionId === 'master.goredolf.skill.s1') return rawLabel;
    // Non-table zones (independent_deck auction / definition_side_deck)
    // are omitted from general table view.cards; trust server label only when the card is absent
    // from table cards and the current viewer is the authorized decision controller.
    if (!card && isAuthorizedController && isSafeChineseLabel &&
        (candidate.zone === 'independent_deck' || candidate.zone === 'definition_side_deck')) return rawLabel;
    // The option label may have been built from an unredacted physical ID.
    // The current viewer's face, never that label, authorizes showing a name.
    return face && face.instanceId === candidate.id && face.name !== face.instanceId &&
      face.name !== face.definitionId && face.name.trim() ? face.name : '暗置牌 ' + (index + 1);
  }
  if (card && !face) return '暗置牌 ' + (index + 1);
  if (candidate.kind==='option') {
    const ability=authorizedChoiceAbility(win,cards,viewer);
    if (ability && /^hassan-paid-value-[1-9][0-9]*$/.test(win!.id) && /^(0|[1-9][0-9]*)$/.test(candidate.id))
      return '设定 X 为 '+candidate.id;
    const specific=semanticOption(ability,candidate.id,win?.publicSeats);
    if (specific) return specific;
  }
  const label = candidate.label?.trim();
  if (!label) return '选项 ' + (index + 1);
  if (label === candidate.id) {
    const canShowChineseOption =
      (!win?.controllerId || (!!viewer && win.controllerId === viewer)) &&
      (!win?.sourceCardInstanceId || Boolean(interactionFace(cards?.get(win.sourceCardInstanceId), viewer)));
    return canShowChineseOption && /^[\p{Script=Han}]+(?:[·、/\s-][\p{Script=Han}]+)*$/u.test(label)
      ? label
      : '选项 ' + (index + 1);
  }
  return label;
}

// A receipt may retain private presentation strings after its physical source
// was redacted. Require the same visible card before displaying either string.
export function feedbackFace(event: { responseCardInstanceId?: string; cardInstanceId?: string },
  cards?: Cards, viewer?: string) {
  const source = event.responseCardInstanceId ?? event.cardInstanceId;
  const face = source ? interactionFace(cards?.get(source), viewer) : undefined;
  return face && face.instanceId === source ? face : undefined;
}

/**
 * Shared single-source-of-truth action button label & concealment resolver for
 * both desktop V3PhaseAbilityPanel and mobile MobileOverlayRoot action bar.
 */
export function resolveWindowActionDisplay(params: {
  win: ClientInteractionWindow;
  action: ClientAvailableAction;
  allActions: readonly ClientAvailableAction[];
  cardsById: Cards;
  sourceId?: string;
  selectedCount?: number;
  alterEgo?: boolean;
}): { label: string; protectSource: boolean; concealed: boolean; ordinal: number } {
  const { win, action, allActions, cardsById, sourceId, selectedCount = 0, alterEgo = false } = params;
  const cmd = action.backendCommand;
  const isChooseTarget = cmd?.type === 'choose_target';
  const minTargets = win.min ?? action.minTargets ?? 1;
  const effectiveSourceId = sourceId ?? win.sourceCardInstanceId;
  const sourceCard = effectiveSourceId ? interactionFace(cardsById.get(effectiveSourceId), win.controllerId) : undefined;
  const isPublicEvent = isControllerPublicEventResponse(win, win.controllerId);
  const candidateLabels = (win.candidates ?? []).map((cand, index) =>
    targetChoiceLabel(cand, index, cardsById, win.controllerId, win),
  );
  const responses = allActions.filter((a) => a.backendCommand?.type === 'resolve_response');
  const actingId = cmd && 'cardInstanceId' in cmd ? cmd.cardInstanceId : action.sourceCardInstanceId;
  const actingCard =
    actingId && (!action.sourceCardInstanceId || actingId === action.sourceCardInstanceId)
      ? interactionFace(cardsById.get(actingId), win.controllerId)
      : undefined;
  const concealed = Boolean(actingId && !actingCard);
  const protectSource = !actingCard || actingCard.visibility !== '公开';
  const responseIndex =
    cmd?.type === 'resolve_response'
      ? (win.candidates?.findIndex((c) => c.id === cmd.cardInstanceId + ':' + cmd.abilityId) ?? -1)
      : -1;
  const responseLabel = responseIndex >= 0 ? candidateLabels[responseIndex] : undefined;
  const ordinal = responses.indexOf(action) + 1;
  const hidden = concealed || Boolean(effectiveSourceId && !sourceCard && !actingId);
  const label =
    isPublicEvent && responseIndex >= 0 && responseLabel
      ? responseLabel
      : isChooseTarget && alterEgo
        ? selectedCount
          ? '确认属性组合'
          : '确认移除三项属性'
        : isChooseTarget && minTargets === 0 && !selectedCount
          ? '确认空选'
          : hidden
            ? isChooseTarget
              ? '确认选择'
              : cmd?.type === 'decline_this_window'
                ? '放弃响应'
                : ordinal
                  ? '响应 · 选项 ' + ordinal
                  : '发动'
            : responseLabel
              ? action.label + ' · ' + responseLabel
              : action.label;
  return { label, protectSource, concealed: hidden, ordinal };
}
