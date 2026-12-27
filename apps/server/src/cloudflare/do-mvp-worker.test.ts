import { describe, expect, it, vi } from 'vitest';
import worker from './do-mvp-worker';

const SECRET = 'a'.repeat(64);

function makeEnv(directoryFetch: (request: Request) => Promise<Response>, roomFetch: (request: Request) => Promise<Response>, assetsFetch: (request: Request) => Promise<Response>) {
  const directoryBinding = { fetch: directoryFetch };
  const roomBinding = { fetch: roomFetch };
  const directoryNamespace = { idFromName: (name: string) => name, get: () => directoryBinding };
  const roomNamespace = { idFromName: (name: string) => name, get: () => roomBinding };
  return {
    FD_MVP_SECRET: SECRET,
    FD_MVP_DIRECTORY: directoryNamespace,
    FD_MVP_ROOMS: roomNamespace,
    ASSETS: { fetch: assetsFetch },
  };
}

async function callWorker(request: Request, env: unknown): Promise<Response> {
  return (worker.fetch as (request: Request, env: unknown) => Promise<Response>)(request, env);
}

describe('FdMvpWorker DO error guard', () => {
  it('wraps non-JSON DO 5xx on /rooms as structured 503 service_unavailable', async () => {
    const assets = vi.fn(async () => new Response('assets', { status: 200 }));
    const env = makeEnv(
      async () => new Response('<html>upstream error</html>', { status: 503, headers: { 'content-type': 'text/html' } }),
      async () => new Response('unused', { status: 500 }),
      assets,
    );
    const response = await callWorker(new Request('https://fd.test/rooms'), env);
    expect(response.status).toBe(503);
    expect(response.headers.get('content-type')).toContain('application/json');
    await expect(response.json()).resolves.toMatchObject({ code: 'service_unavailable' });
    expect(assets).not.toHaveBeenCalled();
  });

  it('maps Exceeded allowed rows written DO 5xx to quota_exceeded', async () => {
    const env = makeEnv(
      async () => new Response('Error: Exceeded allowed rows written', { status: 500, headers: { 'content-type': 'text/plain' } }),
      async () => new Response('unused', { status: 500 }),
      async () => new Response('assets', { status: 200 }),
    );
    const response = await callWorker(new Request('https://fd.test/rooms'), env);
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ code: 'quota_exceeded' });
  });

  it('maps a thrown DO quota error during room creation to structured 503 quota_exceeded', async () => {
    const directory = vi.fn(async (request: Request) => {
      if (new URL(request.url).pathname === '/internal/remove') return new Response(null, { status: 204 });
      return new Response(null, { status: 201 });
    });
    const room = vi.fn(async () => { throw new Error('Exceeded allowed rows written'); });
    const env = makeEnv(directory, room, async () => new Response('assets', { status: 200 }));
    const response = await callWorker(new Request('https://fd.test/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roomId: 'quota-room', seed: 1, emptySeats: true, hostClientId: 'host-1' }),
    }), env);
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ code: 'quota_exceeded' });
    expect(directory.mock.calls.some(([req]) => new URL((req as Request).url).pathname === '/internal/remove')).toBe(true);
  });

  it('leaves ASSETS responses untouched, including non-JSON 5xx', async () => {
    const env = makeEnv(
      async () => new Response('directory unused', { status: 500 }),
      async () => new Response('room unused', { status: 500 }),
      async () => new Response('<html>asset error</html>', { status: 500, headers: { 'content-type': 'text/html' } }),
    );
    const response = await callWorker(new Request('https://fd.test/unknown-page'), env);
    expect(response.status).toBe(500);
    expect(response.headers.get('content-type')).toContain('text/html');
    await expect(response.text()).resolves.toContain('asset error');
  });

  it('returns 503 maintenance HTML before routing, ASSETS, or DO calls when MAINTENANCE_MODE is true', async () => {
    const directory = vi.fn(async () => new Response('directory unused', { status: 200 }));
    const room = vi.fn(async () => new Response('room unused', { status: 200 }));
    const assets = vi.fn(async () => new Response('assets unused', { status: 200 }));
    const env = { ...makeEnv(directory, room, assets), MAINTENANCE_MODE: 'true' };

    for (const url of ['https://fd.test/', 'https://fd.test/rooms', 'https://fd.test/api/health']) {
      const response = await callWorker(new Request(url), env);
      expect(response.status).toBe(503);
      expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
      expect(response.headers.get('cache-control')).toBe('no-store');
      await expect(response.text()).resolves.toContain('Fate/Domination 临时维护中');
    }
    expect(directory).not.toHaveBeenCalled();
    expect(room).not.toHaveBeenCalled();
    expect(assets).not.toHaveBeenCalled();
  });
});

it('keeps the shipped game entry available with the repository deployment defaults', async () => {
  const {readFileSync} = await import('node:fs');
  const config = readFileSync(new URL('../../../../wrangler.toml',import.meta.url),'utf8');
  expect.soft(config).toMatch(/^workers_dev\s*=\s*true/m);
  const mode = /^MAINTENANCE_MODE\s*=\s*"([^"]+)"/m.exec(config)?.[1];
  const assets = vi.fn(async () => new Response('game entry'));
  const env = {...makeEnv(vi.fn(),vi.fn(),assets), MAINTENANCE_MODE:mode};
  const response = await callWorker(new Request('https://fd.test/'),env);
  expect(response.status).toBe(200);
  expect(await response.text()).toBe('game entry');
});
