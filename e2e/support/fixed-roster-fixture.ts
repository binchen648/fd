import type { MatchSessionConfig, MatchSession } from '../../packages/rules/src/match-session';
import type { MatchRoom } from '../../packages/rules/src/match-room';

// Recorded seat assignments from 7006baa9 (before the next master entered the pool).
// Only explicit snapshots are accepted here; adding a character to production cannot change these arrays.
const historicalMasters: Record<number, readonly string[]> = {
  20260904: ['master.waver','master.shirou-emiya','master.sieg','master.celenike','master.amakusa','master.maiya','master.peperoncino'],
  20260905: ['master.chaos','master.taiga','master.caules-yggdmillennia','master.goredolf','master.bazett','master.iliya','master.kiritsugu'],
  20260907: ['master.sakura','master.kiritsugu','master.fiore','master.maiya','master.iliya','master.shirou-emiya','master.goredolf'],
  20260912: ['master.caren','master.alice','master.fujino','master.peperoncino','master.rin','master.chaos','master.kayneth'],
  20261130: ['master.amakusa','master.araya','master.dan','master.fujino','master.fiore','master.zouken','master.shirou-emiya'],
  20261207: ['master.goredolf','master.kiritsugu','master.caules','master.araya','master.olga-marie','master.amakusa','master.iliya'],
  6737: ['master.bazett','master.goredolf','master.akiha','master.shirou-emiya','master.kiritsugu','master.chaos','master.peperoncino'],
  111: ['master.irisviel','master.fujino','master.peperoncino','master.amakusa','master.fiore','master.taiga','master.rin'],
  222: ['master.ryuunosuke','master.taiga','master.amakusa','master.chaos','master.akasha','master.sakura','master.sieg'],
};
const historicalServants: Record<number, readonly string[]> = {
  20260904: ['servant.sitonai','servant.saber','servant.drake','servant.diarmuid','servant.amakusa','servant.shuten','servant.kagetora'],
  20260905: ['servant.jaguarman','servant.shuten','servant.sigurd','servant.molay','servant.achilles','servant.baobhan','servant.amakusa'],
  20260907: ['servant.billy','servant.stheno','servant.corday','servant.danzou','servant.edison','servant.medusa','servant.hokusai'],
  20260912: ['servant.euryale','servant.edison','servant.hokusai','servant.benkei','servant.ryouma','servant.kama','servant.musashi'],
  20261130: ['servant.danzou','servant.ereshkigal','servant.atalanta','servant.mechaeli','servant.stheno','servant.jeanne','servant.arthur'],
  20261207: ['servant.bedivere','servant.nero','servant.kama','servant.orion','servant.cu','servant.ishtar','servant.carmilla'],
  6737: ['servant.avicebron','servant.hassanser','servant.molay','servant.jeanne','servant.passionlip','servant.napoleon','servant.leonidas'],
  111: ['servant.spartacus','servant.kintoki','servant.siegfried','servant.artoria-alt','servant.barghest','servant.euryale','servant.shakespeare'],
  222: ['servant.billy','servant.kagetora','servant.mordred','servant.atalanta','servant.orion','servant.chiron','servant.ishtar'],
};
type RosterOptions = Pick<MatchSessionConfig, 'seed'|'startingMasterIds'|'startingServantIds'|'preserveRosterOrder'>;
function oldExplicitOrder(ids: readonly string[], seed: number): string[] {
  const result = [...ids];
  let state = seed >>> 0 || 1;
  for (let i=result.length-1;i>0;i--) {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    const j = Math.floor((state >>> 0) / 0x100000000 * (i+1));
    [result[i],result[j]] = [result[j]!,result[i]!];
  }
  return result;
}
/** Reproduce the original historical fixtures, not today's implicit pool. */
export function historicalFixtureRoster<T extends RosterOptions>(options: T): T & { startingMasterIds: readonly string[]; startingServantIds: readonly string[]; preserveRosterOrder: true } {
  const seed=options.seed??20260904;
  const masters=options.startingMasterIds ? (options.preserveRosterOrder ? options.startingMasterIds : oldExplicitOrder(options.startingMasterIds,seed)) : historicalMasters[seed];
  const servants=options.startingServantIds ? (options.preserveRosterOrder ? options.startingServantIds : oldExplicitOrder(options.startingServantIds,seed^0x9e3779b9)) : historicalServants[seed];
  if (!masters||!servants||masters.length!==7||servants.length!==7) throw Error('Explicit seven-seat historical fixture required for seed '+seed);
  return {...options, startingMasterIds:masters, startingServantIds:servants, preserveRosterOrder:true};
}

function openingChoice(session: MatchSession) {
  const r=session.state.abilityRuntime!;
  const actor=r.pendingDecision?.controllerId??r.responseWindows[0]?.controllerId??session.projectToClientState('p1').priorityPlayerId;
  if(!actor) throw Error('Opening is waiting without a legal acting seat');
  const actions=session.getPlayerView(actor).legalActions;
  const target=actions.find(a=>a.type==='choose_target');
  const action=target?{type:'choose_target' as const,decisionId:target.decisionId,selectedIds:target.candidates.slice(0,target.min)}:actions.find(a=>a.type==='decline_this_window');
  if(!action) throw Error('Opening must have a real selectable/declinable window: '+actor);
  return {actor,action};
}
/** Complete actual mandatory/optional opening interactions, never mutate phase or clear windows. */
export function finishOpeningSession(session:MatchSession):void {
  for(let count=0;session.state.round.activePhase==='round_start'&&count<64;count++){
    const {actor,action}=openingChoice(session);
    if(!session.dispatchPlayerAction(actor,action).ok) throw Error('Opening command rejected: '+actor);
  }
  if(session.state.round.activePhase==='round_start') throw Error('Opening did not complete within 64 legal choices');
}
export function finishOpeningMatchRoom(room:MatchRoom):void {
  const session=room.session!;
  for(let count=0;session.state.round.activePhase==='round_start'&&count<64;count++){
    const {actor,action}=openingChoice(session);
    const client=room.getProjection(room.hostClientId).seats.find(s=>s.playerId===actor)?.clientId;
    if(!client||!room.dispatchClientCommand(client,action).ok) throw Error('Opening room choice rejected: '+actor);
  }
  if(session.state.round.activePhase==='round_start') throw Error('Room opening did not complete');
}
