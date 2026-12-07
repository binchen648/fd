import { withBaseAssetUrl } from '../../state/fd-asset-registry';

/** Centralised asset paths for the FX prototype (all existing FD public assets). */
export const FX_ASSETS = {
  strikeArt: withBaseAssetUrl('/assets/fd/cards/strength-2.png'),
  ridingArt: withBaseAssetUrl('/assets/fd/skills/riding.png'),
  commandSpellArt: withBaseAssetUrl('/assets/fd/skills/command-spell.png'),
  coldKillerArt: withBaseAssetUrl('/assets/fd/skills/kiritsugu-cold-blooded-killer.png'),
} as const;
