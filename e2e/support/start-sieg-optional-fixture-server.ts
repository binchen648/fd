import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { createMatchServer } from '../../apps/server/src/match-server';
import { finishOpeningMatchRoom } from './fixed-roster-fixture';

const server = createMatchServer();
const apiPort = await server.listen(0);
const roomId = `sieg-optional-${process.pid}`;
const hub = server.hub;
const hostClientId = 'sieg-browser-1';
hub.createRoom({ roomId, hostClientId, seed: 72, preserveRosterOrder: true,
  startingMasterIds: ['master.sieg','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.waver'],
  startingServantIds: ['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
  // Bounded test starting resource (native Sieg initial mana plus ordinary preparation); no card or allowance mutation.
  startingBonusManaByPlayerId: { p1: 3 },
});
for (let seat = 1; seat <= 7; seat++) {
  const clientId = `sieg-browser-${seat}`;
  if (seat !== 1) hub.joinRoom(roomId, { clientId, displayName: clientId, role: 'player' });
  hub.selectSeat(roomId, clientId, seat);
}
hub.startMatch(roomId, hostClientId);
const room = hub.getRoom(roomId);
finishOpeningMatchRoom(room);
const session = room.session!;
while (session.state.round.activePhase === 'preparation') {
  const player = session.state.players.find(p => p.seat === session.state.round.prioritySeat)!;
  assert.equal(session.passPriority(player.id).ok, true);
}
while (session.state.round.activePhase === 'advance') {
  const player = session.state.players.find(p => p.seat === session.state.round.prioritySeat)!;
  const target = player.seat === 1 ? 'magic_workshop' : player.seat % 2 === 0 ? 'miyama_town' : 'shinto';
  const options = session.getPlayerView(player.id).legalActions.filter(a => a.type === 'deploy_player');
  const action = options.find(a=>a.type==='deploy_player' && a.locationId===target) ?? options[0];
  if(!action && player.locationId) { assert.equal(session.passPriority(player.id).ok,true); continue; }
  assert(action, 'No legal deployment for '+JSON.stringify(player)+' legal='+JSON.stringify(session.getPlayerView(player.id).legalActions));
  const result=session.dispatchPlayerAction(player.id, action);
  assert.equal(result.ok, true, JSON.stringify(result.rejection));
}
assert.equal(session.state.round.activePhase, 'action');
assert.equal(session.state.round.prioritySeat, 1);
assert.equal(session.projectToClientState('p1').priorityPlayerId,'p1',JSON.stringify({pending:session.state.abilityRuntime?.pendingDecision,windows:session.state.abilityRuntime?.responseWindows,phase:session.state.round}));
assert.equal(session.state.players[0]!.masterCardId, 'master.sieg');
assert.equal(session.state.players[0]!.mana, 11);
assert.equal(session.getPlayerView('p1').playSummary?.attackAllowance, 3);
// Real production route requires same-origin room credentials and reconnect. The
// test-only Vite proxy reaches the actual native HTTP/WS server, never a mock.
const api = `http://127.0.0.1:${apiPort}`;
const web = await createServer({ root: resolve('apps/client'), logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, proxy: { '/rooms': { target: api, ws: true }, '/event-pools': { target: api }, '/health': { target: api } } },
});
await web.listen();
const address = web.httpServer!.address();
assert(address && typeof address !== 'string');
const origin = `http://127.0.0.1:${address.port}`;
process.stdout.write(`SIEG_FIXTURE_READY ${JSON.stringify({ origin, roomId, clientId: hostClientId, reconnectToken: room.getIssuedCredential(hostClientId), sourceHead: execFileSync('git', ['rev-parse','HEAD'], { encoding:'utf8' }).trim() })}\n`);
const shutdown = async () => { await web.close(); await server.close(); process.exit(0); };
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
