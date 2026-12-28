import type { Context } from '../context';

// Public identities of the printed Presence Concealment family in the current pack.
const concealment = new Set([
  'master.sion.skill.new-chaldea.concealment',
  ...['corday-1','danzou-3','hassan-1','hassanhf-3','hassanser-1','izou-3','kama-3','kotarou-1','stheno-1']
    .map(key=>'servant.'+key.split('-')[0]+'.skill.sc-'+key),
]);

export function teamHumans(ctx:Context) {
  return ctx.advanced ? ctx.opponents.filter(p=>!p.eliminated && ctx.input.humanOpponentIds?.includes(p.id)) : [];
}

// Recompute coverage after each public move. No sharing of hands or future commands.
export function coverageValue(ctx:Context, location:string, ceiling:number) {
  const humans=teamHumans(ctx);
  if (!humans.length || ctx.input.view.round>8 || ctx.self.effectDefeated) return 0;
  const caster=humans.some(p=>p.servantPackage?.class==='Caster');
  const crowd=ctx.opponents.filter(p=>!p.eliminated && p.locationId===location);
  if (location==='recon') return caster && !crowd.length ? 10 : 0;
  if (location!=='shinto' && location!=='miyama_town') return 0;
  const rivals=humans.filter(p=>p.locationId===location);
  const allies=crowd.filter(p=>!humans.includes(p));
  if (crowd.length===2 && rivals.some(p=>ctx.input.view.cards.some(c=>
      (c.controllerPlayerId??c.ownerPlayerId)===p.id && c.zone==='attack_area' && c.publiclyVisible===true &&
      !c.faceDown && concealment.has(c.definitionId??'')))) return -32;
  const strongest=Math.max(0,...rivals.map(p=>p.totalPower??0));
  if (rivals.length && !allies.length && strongest>ceiling) return -18;
  if (caster && !allies.length && ceiling>=6 && ceiling>=strongest) return 18;
  return 0;
}
