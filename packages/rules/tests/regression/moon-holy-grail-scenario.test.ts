import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { simulateSeededMatch } from "../../src/tools/simulate";
import type { GameState } from "../../src/schema/game";
import type { SimulationInput } from "../../src/tools/simulate";

const scenario = JSON.parse(
  readFileSync(
    join(__dirname, "../../src/data/scenarios/moon-holy-grail-threshold-scenario.json"),
    "utf8",
  ),
) as {
  id: string;
  seed: string;
  initialState: GameState;
  steps: SimulationInput["steps"];
};

describe("moon holy grail seeded scenario", () => {
  it("awards Moon Holy Grail VP without military-based elimination", () => {
    const result = simulateSeededMatch({
      seed: scenario.seed,
      initialState: scenario.initialState,
      steps: scenario.steps,
    });

    const winner = result.finalState.players.find((player) => player.id === "p1");
    const defeated = result.finalState.players.find((player) => player.id === "p2");

    expect(winner).toMatchObject({
      vp: 2,
      status: "active",
    });
    expect(defeated).toMatchObject({
      status: "active",
    });
    expect(result.frames.at(-1)?.activePlayers).toBe(4);
    expect(result.finalState.log.some((entry) => entry.message === "active_players:4")).toBe(true);
    expect(result.finalState.scoringBreakdown?.[0]).toMatchObject({
      playerId: "p1",
      vpDelta: 2,
    });
  });
});
