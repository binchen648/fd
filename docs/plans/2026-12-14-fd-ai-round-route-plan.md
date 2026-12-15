# FD AI Round-Route Implementation Plan

**Goal:** Give the offline policy a public-information-based route choice for development, survival and the Grail.

**Architecture:** Add a read-only round-route projection with active seats and base location rewards. Compare only legal deploy, normal move and hold offers; use bounded forecasts and the canonical round-end function on hypothetical public scores. Do not replace the card evaluator, engine settlement, or saved game state.

**Tech Stack:** TypeScript, Vitest, existing FD projection and legal commands.

1. Add red tests in packages/rules/tests/ai/round-route.test.ts for same-hand round swap, survival vs risky gain, unique Miyama tie-break, and revealed event replanning.
2. Add a public projection test with two different face-down event payouts. Implement the scoped projection in match-session.ts; never expose the hidden events in the route facts.
3. Implement a pure route forecast in packages/rules/src/ai/evaluators/round-route.ts, integrate with the location evaluator and preserve the old policy for disabled or unsupported routes.
4. Run typecheck and the targeted AI, Concealment, and room regressions; document forecasting boundaries. Keep local pending explicit publish approval.
