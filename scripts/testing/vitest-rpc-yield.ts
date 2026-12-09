import { afterEach } from 'vitest';

// Capture native setImmediate before any test activates vi.useFakeTimers().
const realSetImmediate = globalThis.setImmediate;

// Yield the worker event loop between tests so Vitest's 60s birpc
// `onTaskUpdate` acknowledgements drain during long synchronous suites in CI.
afterEach(
  () =>
    new Promise<void>((resolve) => {
      realSetImmediate(resolve);
    }),
);
