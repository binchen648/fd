# CI worker RPC starvation closure

Run 46339112412: all303rootfiles passed,2675passed/1skipped,client/serverpassed; root exit1 from unhandled `onTaskUpdate` workerRPC timeout. Vitest3.2.7 bundledbirpc default60000ms. Runner task updates return pending RPC promises; back-to-back synchronous simulations prevent IPC acknowledgement processing. Actual cases32555/32951ms exceed60s together.

Reproducer uses installed Vitest createRuntimeRpc in real fork IPC: scaled60msdeadline/two40ms synchronous blocks reproduces exacterror, yieldingbetween succeeds. No game loop or assertions replaced by the reproducer.

Minimal source change: existing complete-match test callback async; await node:timers/promises setImmediate between synchronous game commands. All existing assertions and90sdeadline retained. No productionRuntime change and no ignored unhandled error.

Node20.20.2 targeted file:5/5passed,0errors,64.58s wall; fullcases30815/31263ms. `tsc -b packages/rules`:exit0. An exploratory standalone tsc invocation without project options returned pre-existing type diagnostics; it is not the project build and is not counted passing. Standard project check is the authoritative result.

Evidence log paths are adjacent. Final remoteCI still required; performance old-budget warnings remain and do not imply optimization.
