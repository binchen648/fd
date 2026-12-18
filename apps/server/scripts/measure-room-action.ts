// Run from repo root: node node_modules/tsx/dist/cli.mjs apps/server/scripts/measure-room-action.ts
// Uses fresh seven-seat rooms, an OS-assigned port, and a private temporary state file.
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { createMatchRoomHub, type ClientRoomMessage, type ServerRoomMessage } from '@fd/rules';
import { chooseFullMatchDecision } from '../../../e2e/support/full-seven-player-driver';
import { createMatchServer, type RoomActionProfile } from '../src/match-server';

async function main() {
  const dir = mkdtempSync(join(tmpdir(), 'fd-perf-room-'));
  const file = join(dir, 'rooms.json');
  const hub = createMatchRoomHub();
  const samples: Array<RoomActionProfile & { step: number; checkpoints: number; logs: number; recipientBytes: number;
    logBytes: number; cardViewBytes: number; battleBytes: number; replayBytes: number; storedBytes: number }> = [];
  let profile: RoomActionProfile | undefined;
  const server = createMatchServer({ hub, stateFile: file, onActionProfile: row => { profile = row; } });
  const sockets = new Map<string, WebSocket>();
  const roomId = 'seven-perf';
  const roster = ['master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'];
  const servants = ['servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki'];
  const ids = Array.from({ length: 7 }, (_, i) => 'seat-' + (i + 1));
  const target = Number(process.argv[2] ?? '3');
  try {
    hub.createRoom({ roomId, seed: 20260907, hostClientId: ids[0]!, startingMasterIds: roster, startingServantIds: servants });
    for (const [i, id] of ids.entries()) {
      if (i > 0) hub.joinRoom(roomId, { clientId: id, displayName: id, role: 'player' });
      hub.selectSeat(roomId, id, i + 1);
    }
    hub.startMatch(roomId, ids[0]!);
    const room = hub.getRoom(roomId);
    const port = await server.listen(0);
    for (const id of ids) {
      const ws = new WebSocket('ws://127.0.0.1:' + port + '/rooms/' + roomId + '?clientId=' + id +
        '&reconnectToken=' + room.getIssuedCredential(id));
      sockets.set(id, ws);
      await new Promise<void>((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
    }
    const counts = new Map<number, number>();
    for (let step = 0; step < 500; step++) {
      const projections = ids.map(id => hub.project(roomId, id));
      const { projection, command } = chooseFullMatchDecision(projections);
      const revision = projection.match!.view.revision;
      const { round, phase } = projection.match!;
      const id = projection.viewer.clientId;
      const sample = (round === 1 || round === target) && phase === 'preparation' && !command && (counts.get(round) ?? 0) < 4;
      if (!sample) {
        if (round > target) break;
        const { result } = command ? hub.dispatchCommand(roomId, id, command, revision) : hub.endTurn(roomId, id, revision);
        if (!result.ok) throw new Error('Benchmark driver rejected at step ' + step + ': ' + result.rejection?.code);
        continue;
      }
      const ws = sockets.get(id)!;
      const version = hub.version(roomId);
      const message: ClientRoomMessage = { type: 'client:end_turn', expectedRevision: revision };
      profile = undefined;
      const response = await new Promise<{ payload: Extract<ServerRoomMessage, { type: 'server:projection' }>; bytes: number }>((resolve, reject) => {
        const rejectAfter = setTimeout(() => reject(new Error('Benchmark websocket response timeout')), 30_000);
        const listener = (raw: Buffer) => {
          const payload = JSON.parse(raw.toString('utf8')) as ServerRoomMessage;
          if (payload.type === 'server:error') { clearTimeout(rejectAfter); ws.off('message', listener); return reject(new Error(payload.message)); }
          if (payload.type !== 'server:projection' || payload.version <= version) return;
          clearTimeout(rejectAfter); ws.off('message', listener); resolve({ payload, bytes: raw.length });
        };
        ws.on('message', listener);
        ws.send(JSON.stringify(message));
      });
      const measured = profile as RoomActionProfile | undefined;
      if (!measured) throw new Error('Missing action timings');
      const match = response.payload.projection.match!;
      const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
      const result = { ...measured, round, step, checkpoints: room.session!.replay.length, logs: match.logs.length,
        recipientBytes: response.bytes, logBytes: bytes(match.logs), cardViewBytes: bytes(match.view.cards),
        battleBytes: bytes(match.battleBreakdowns), replayBytes: bytes(match.replay), storedBytes: statSync(file).size };
      samples.push(result);
      console.log(JSON.stringify(result));
      counts.set(round, (counts.get(round) ?? 0) + 1);
      if (counts.get(target) === 4) break;
    }
    if (counts.get(1) !== 4 || counts.get(target) !== 4) throw new Error('Expected four real preparation samples in each round');
  } finally {
    for (const socket of sockets.values()) socket.terminate();
    await server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
