import type { MatchClientState } from '@fd/rules/match-session';
import { resolveCardImageUrl } from './fd-asset-registry';
import type { InspectableCard, PlaytestClientFixture } from './playtest-fixture-loader';

export function projectCurrentBoardEvents(placements: MatchClientState['currentEventPlacements']) {
  const cards: InspectableCard[] = [];
  const battleEvents: NonNullable<PlaytestClientFixture['battleEvents']> = [];
  for(const row of placements ?? []) {
    const cardId='board-placement:'+row.key;
    if(row.visibility==='hidden'){
      cards.push({instanceId:cardId,definitionId:'hidden-event',name:'暗置事件',cardType:'事件牌',
        cardRole:'public_state',ownerLabel:'牌桌',visibility:'暗置',rulesSummaryZh:'暗置事件尚未展示。'});
      battleEvents.push({id:row.key,locationId:row.locationId,cardId,label:'暗置事件'});
    }else{
      cards.push({instanceId:cardId,definitionId:row.definitionId,name:row.name,
        cardType:'事件牌',cardRole:'public_state',ownerLabel:'牌桌',visibility:'公开',
        rulesSummaryZh:row.rulesText??'此版本未提供事件说明。',
        imageUrl:resolveCardImageUrl({definitionId:row.definitionId,cardType:'event'}),
        ...(row.colorTokenAttribute ? {colorTokenAttribute:row.colorTokenAttribute} : {})});
      battleEvents.push({id:row.key,locationId:row.locationId,cardId,label:row.poolVp===undefined?'公开事件':`事件奖池 +${row.poolVp} 战果`});
    }
  }
  return {cards,battleEvents};
}
