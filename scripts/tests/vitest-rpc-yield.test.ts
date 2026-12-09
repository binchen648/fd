import { describe, expect, it, vi } from 'vitest';

describe('vitest-rpc-yield setup', () => {
  it('completes cleanly even when fake timers are left active at test end', () => {
    vi.useFakeTimers();
    expect(vi.isFakeTimers()).toBe(true);
  });

  it('allows subsequent synchronous tests to run normally', () => {
    vi.useRealTimers();
    expect(vi.isFakeTimers()).toBe(false);
  });
});
