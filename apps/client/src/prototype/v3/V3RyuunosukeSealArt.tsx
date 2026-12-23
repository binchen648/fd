import { FdImage } from '../../components/FdImage';
import type { InspectableCard } from '../../state/playtest-fixture-loader';
import { interactionFace } from './target-choice-display';

export function V3RyuunosukeSealArt({ card, viewerId, ownSeal }: {
  card: InspectableCard;
  viewerId: string | undefined;
  ownSeal: boolean;
}) {
  if (!viewerId || !ownSeal || card.ownerLabel!=='你' || card.definitionId!=='master.ryuunosuke.command-spell' ||
      !interactionFace(card,viewerId) || !card.imageUrl) return null;
  return <FdImage src={card.imageUrl} alt="雨生龙之介令咒原图"
    className="v3-inspector-card__art v3-f05d-contain-art"
    style={{maxWidth:136,height:'auto',alignSelf:'flex-start'}} />;
}
