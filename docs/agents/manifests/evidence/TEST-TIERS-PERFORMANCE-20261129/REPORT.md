# Bounded test tiers and performance evidence

Task:TEST-TIERS-PERFORMANCE-20261129. User explicitly authorized budget changes and complete CI after initially deferring performance work.

L1 preserves the existing5s default, stricter than the requested10s ceiling. Runtime and stateful integration suites default20s; complete-match cases90s, including real HTTP/WS. The existing explicit15s Session signature test aligns to20s. Five full-match cases retain every original behavior assertion. Root file serialization retained; server files serialized; global job30minutes.

Root collection remains302original files plus1new policy-test file:303total,0missing,0duplicates. CLI original exclusions preserved in both inline projects (Vitest3does not inherit resolvedcliExclude). Historical Runtime suites explicitly classified after auditing real entry-point calls; pure schema/compiler/map rules stayunit. Final sample collection143cases,5full at90s, other integration20s/unit5s,0executed bodies.

Reporter records true runner effective timeout and duration/status/commit/environment. Four failed historical timeout observations are retained only for old-budget warnings; they are never completed performance baselines. Only passed/completed same-platform+Node-major observations produce a soft duration-increase warning; timings are not controlled benchmarks. Functionalpass and old-budget exceedance are separate fields. Failed/skipped observations never become fake completed samples. JSON artifacts saved for root/client/server each CI, retained14days; optionalFD_TEST_PERF_BASELINE loads a previous report for comparison. Raising timeouts is not a performance optimization.

Review fixes: failed-baseline comparison fixed with a red regression test; Runtime classification expanded beyond names. An existing15s override was found during collection and aligned to20s. Preserve red logs; no additional local complete game run. Policy18/18 and standalone configuration/reporter typecheck pass. Final independent review and complete remoteCI pending.
