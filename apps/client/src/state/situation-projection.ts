import type {CurrentSituationView} from '@fd/rules/match-session';
import type {InspectableCard,PlaytestClientFixture} from './playtest-fixture-loader';
import {resolveCardImageUrl} from './fd-asset-registry';

/** Presentation only: names, text and effects come from the public Runtime DTO. */
export function inspectableSituation(situation:CurrentSituationView):InspectableCard {
 return {instanceId:`situation-${situation.id}`,definitionId:situation.id,name:situation.name,
  cardType:'局势牌',cardRole:'public_state',ownerLabel:'公共区域',visibility:'公开',
  rulesSummaryZh:situation.rulesText,imageUrl:resolveCardImageUrl({definitionId:situation.id,cardType:'situation'}),
  revealPolicy:'回合开始公开',effectTiming:'本回合',sourceLabel:'当前局势',
  ...(situation.colorTokenAttribute ? {colorTokenAttribute:situation.colorTokenAttribute} : {})};
}
export function situationFixture(situation:CurrentSituationView):NonNullable<PlaytestClientFixture['situation']> {
 return {cardId:`situation-${situation.id}`,effectText:situation.rulesText,manaRecovery:situation.manaRecovery,
  effects:situation.effects.map(effect=>({...effect}))};
}
