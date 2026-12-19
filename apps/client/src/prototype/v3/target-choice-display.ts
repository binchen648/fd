import type { ClientInteractionWindow, InspectableCard } from '../../state/playtest-fixture-loader';
import { isHiddenSecretCard } from './f05d/f05d-card-meta';

type Candidate = NonNullable<ClientInteractionWindow['candidates']>[number];
type Cards = ReadonlyMap<string, InspectableCard>;

// "仅本人" is emitted by the current viewer's projection, not a client-side
// guess based on seat or character labels. It is never a spectator face.
export function interactionFace(card?: InspectableCard, viewer?: string) {
  if (!card || isHiddenSecretCard(card)) return undefined;
  if (card.visibility === '公开' || card.visibility === 'public') return card;
  return viewer && (card.visibility === '仅本人' || card.visibility === 'owner_only') ? card : undefined;
}

function isContestSealWindow(win: Pick<ClientInteractionWindow,'id'|'controllerId'>|undefined, viewer?:string) {
  return !!viewer && win?.controllerId===viewer && /^chaos-beast-scramble-[1-9][0-9]*$/.test(win.id);
}

export function interactionTitle(win: ClientInteractionWindow, cards?: Cards, viewer?: string) {
  if (viewer && win.controllerId !== viewer) return '等待其他玩家';
  if (win.sourceCardInstanceId && !interactionFace(cards?.get(win.sourceCardInstanceId), viewer)) {
    return { target: '选择目标', response: '响应窗口', mode: '选择模式', payment: '确认支付', variable: '选择数值' }[win.kind];
  }
  return isContestSealWindow(win,viewer) ? '争夺令咒：选择一项效果' : win.title;
}

const CONTEST_MOVES: Readonly<Record<string,string>> = {
  magic_workshop:'魔术工房', miyama_town:'深山町', shinto:'新都', recon:'侦察',
  moon_holy_grail:'月之圣杯',
};

export function targetChoiceLabel(candidate: Candidate, index: number, cards?: Cards, viewer?: string,
  win?: Pick<ClientInteractionWindow,'id'|'controllerId'>) {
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
    // The option label may have been built from an unredacted physical ID.
    // The current viewer's face, never that label, authorizes showing a name.
    return face && face.instanceId === candidate.id && face.name !== face.instanceId &&
      face.name !== face.definitionId && face.name.trim() ? face.name : '暗置牌 ' + (index + 1);
  }
  if (card && !face) return '暗置牌 ' + (index + 1);
  const label = candidate.label?.trim();
  return !label || label === candidate.id ? '选项 ' + (index + 1) : label;
}

// A receipt may retain private presentation strings after its physical source
// was redacted. Require the same visible card before displaying either string.
export function feedbackFace(event: { responseCardInstanceId?: string; cardInstanceId?: string },
  cards?: Cards, viewer?: string) {
  const source = event.responseCardInstanceId ?? event.cardInstanceId;
  const face = source ? interactionFace(cards?.get(source), viewer) : undefined;
  return face && face.instanceId === source ? face : undefined;
}
