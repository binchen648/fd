import type { Context } from '../context';
import type { Tactic } from '../tactical-profile';

// Public identities of the printed Presence Concealment family in the current pack.
const concealment = new Set([
  'master.sion.skill.new-chaldea.concealment',
  ...['corday-1','danzou-3','hassan-1','hassanhf-3','hassanser-1','izou-3','kama-3','kotarou-1','stheno-1']
    .map(key=>'servant.'+key.split('-')[0]+'.skill.sc-'+key),
]);

export function teamHumans(ctx:Context) {
  return ctx.advanced ? ctx.opponents.filter(p=>!p.eliminated && ctx.input.humanOpponentIds?.includes(p.id)) : [];
}

function ownHasTag(ctx: Context, tag: Tactic): boolean {
  return Boolean(ctx.input.ownMaster?.tags.includes(tag) || ctx.input.ownServant?.tags.includes(tag));
}

function ownHasAbilityTag(ctx: Context, abilityId: string, tags: readonly Tactic[]): boolean {
  return tags.some(tag =>
    Boolean(ctx.input.ownMaster?.sources[tag]?.includes(abilityId) || ctx.input.ownServant?.sources[tag]?.includes(abilityId)),
  );
}

export function isLeadingHuman(ctx: Context, player: Context['self']): boolean {
  if (!ctx.advanced || player.eliminated || !ctx.input.humanOpponentIds?.includes(player.id)) return false;
  const active = ctx.input.view.players.filter(p => !p.eliminated);
  const sortedVp = active.map(p => p.vp).sort((a, b) => b - a);
  const topTwoFloor = sortedVp[1] ?? sortedVp[0] ?? 0;
  const maxAiVp = Math.max(0, ...active.filter(p => !ctx.input.humanOpponentIds?.includes(p.id)).map(p => p.vp));
  return player.vp >= topTwoFloor || player.vp >= ctx.self.vp + 2 || (ctx.input.view.round >= 9 && player.vp >= maxAiVp);
}

// Recompute coverage after each public move. No sharing of hands or future commands.
export function coverageValue(ctx:Context, location:string, ceiling:number) {
  const humans=teamHumans(ctx);
  if (!humans.length || ctx.input.view.round>8 || ctx.self.effectDefeated) return 0;
  const caster=humans.some(p=>p.servantPackage?.class==='Caster');
  const leadingHumanPresent=humans.some(p=>isLeadingHuman(ctx,p));
  const crowd=ctx.opponents.filter(p=>!p.eliminated && p.locationId===location);
  if (location==='recon') {
    const lowCombatProfile = ctx.input.view.round < 8 && leadingHumanPresent && ctx.self.mana < 4 &&
      !ownHasTag(ctx, 'burst') && !ownHasTag(ctx, 'defeat') && !ownHasTag(ctx, 'ambush');
    return !crowd.length && (caster || lowCombatProfile) ? 10 : 0;
  }
  if (location!=='shinto' && location!=='miyama_town') return 0;
  const rivals=humans.filter(p=>p.locationId===location);
  const allies=crowd.filter(p=>!humans.includes(p));
  if (crowd.length===2 && rivals.some(p=>ctx.input.view.cards.some(c=>
      (c.controllerPlayerId??c.ownerPlayerId)===p.id && c.zone==='attack_area' && c.publiclyVisible===true &&
      !c.faceDown && concealment.has(c.definitionId??'')))) return -32;
  const strongest=Math.max(0,...rivals.map(p=>p.totalPower??0));
  const hasSnipe = ownHasTag(ctx, 'defeat') || ownHasTag(ctx, 'ambush');
  if (rivals.length && !allies.length && strongest>ceiling) {
    if (ctx.input.view.round < 8 && hasSnipe && ctx.self.mana >= 3 && strongest <= ceiling + 6 &&
        rivals.some(p => isLeadingHuman(ctx, p))) {
      return 14;
    }
    return -18;
  }
  if (caster && !allies.length && ceiling>=6 && ceiling>=strongest) return 18;
  if (ctx.input.view.round < 8 && rivals.length===1 && !allies.length && ceiling>=strongest) {
    let bonus = isLeadingHuman(ctx, rivals[0]!) ? 14 : 10;
    const burstReady = ownHasTag(ctx, 'waiver') || ctx.self.mana >= 8 ||
      (ownHasTag(ctx, 'attackDiscount') && ctx.self.mana >= 6) || !ownHasTag(ctx, 'eightManaAttack');
    if (burstReady && (ownHasTag(ctx, 'burst') || ownHasTag(ctx, 'extraAttack') || ownHasTag(ctx, 'copy'))) {
      bonus += 4;
    }
    if (ownHasTag(ctx, 'control') || ownHasTag(ctx, 'protection')) {
      bonus += 3;
    }
    return bonus;
  }
  if (ctx.input.view.round < 8 && !allies.length && leadingHumanPresent && ownHasTag(ctx, 'terrain')) {
    const slots = ctx.input.view.terrainSlots?.[location];
    if (slots && slots.occupants[0] === null && (slots.bonuses[0] ?? 0) >= 3) return 4;
  }
  return 0;
}

/** Adjust own Master/Servant ability activation priority against public human threats. */
export function ownAbilityHumanBonus(ctx: Context, abilityId: string): number {
  const humans = teamHumans(ctx);
  if (!humans.length || ctx.self.effectDefeated) return 0;
  const humanRivals = ctx.rivals.filter(p => humans.some(h => h.id === p.id));
  const leadingHere = humanRivals.some(p => isLeadingHuman(ctx, p));

  if (ownHasAbilityTag(ctx, abilityId, ['defeat', 'ambush', 'control', 'burst', 'copy', 'power', 'extraAttack'])) {
    if (humanRivals.length > 0) return leadingHere ? 2.5 : 1.5;
    if (!ctx.climax && ctx.rivals.length > 0 && ctx.gap < 0 &&
        ownHasAbilityTag(ctx, abilityId, ['defeat', 'ambush', 'control'])) {
      return -1.2;
    }
  }
  if (ownHasAbilityTag(ctx, abilityId, ['mobility']) && !humanRivals.length) {
    const otherField = ctx.self.locationId === 'miyama_town' ? 'shinto'
      : ctx.self.locationId === 'shinto' ? 'miyama_town' : undefined;
    const targets = otherField ? [otherField] : ['miyama_town', 'shinto'];
    const soloHuman = humans.find(h => h.locationId && targets.includes(h.locationId) &&
      ctx.opponents.filter(p => !p.eliminated && p.locationId === h.locationId).length === 1);
    if (soloHuman) return isLeadingHuman(ctx, soloHuman) ? 2 : 1;
  }
  return 0;
}
