import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import App from './App';

vi.mock('./prototype/peripheral/FdPeripheralApp', () => ({
  FdPeripheralApp: () => <main>真实 V3 大厅</main>,
}));

afterEach(() => {
  vi.unstubAllEnvs();
  window.history.replaceState(null, '', '/');
});

it.each([
  ['/', ''],
  ['/?prototype=roster-sandbox', 'battlefield'],
  ['/?remote=1&roomId=FD-DEMO', ''],
  ['/?e2e=interaction', 'fx-playground'],
])('production entry %s always renders the real V3 app', (url, mode) => {
  vi.stubEnv('DEV', false);
  vi.stubEnv('PROD', true);
  vi.stubEnv('VITE_DEFAULT_MODE', mode);
  window.history.replaceState(null, '', url);
  expect(renderToStaticMarkup(<App />)).toContain('真实 V3 大厅');
});
