import type { MatchRoomProjection } from '@fd/rules/match-room';
import contentLibrary from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { resolveCardImageUrl } from './fd-asset-registry';
import type { InspectableCard } from './playtest-fixture-loader';

type CardView = NonNullable<MatchRoomProjection['match']>['view']['cards'][number];
const ruleFaces: Readonly<Record<string, {id:string;cardType:string} | undefined>> = contentLibrary.rules.cards;

/** Artwork identity is server-projected; never infer the original from the copied name. */
export function copiedSkillFace(card:CardView,visible:boolean,matchingCatalog:boolean):Partial<Pick<InspectableCard,'imageUrl'|'name'|'rulesSummaryZh'>> {
  const id=card.copiedSkillArtDefinitionId;
  if(!visible||!matchingCatalog||!['servant.benkei.skill.sc-benkei-3','servant.moriarty.skill.sc-moriarty-3'].includes(card.definitionId??'')||!id)return {};
  const original=ruleFaces[id];
  if(original?.id!==id)return {};
  return {
    imageUrl:resolveCardImageUrl({definitionId:id,cardType:original.cardType}),
    ...(card.effectiveName?{name:card.effectiveName}:{}),
    // The server projects the actual copy semantics: Benkei substitution or Moriarty original + attachment.
    ...(card.grantedRulesText?{rulesSummaryZh:card.grantedRulesText}:{}),
  };
}
