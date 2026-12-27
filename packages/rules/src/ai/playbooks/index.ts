import { RULES_ENGINE_VERSION } from '../telemetry-types';
import type { PairingPlaybookV1 } from '../playbook-types';

/**
 * Validated PairingPlaybookV1 registry.
 * Playbooks are added here only after passing M3 baseline self-play verification.
 */
export const REGISTERED_PLAYBOOKS: readonly PairingPlaybookV1[] = [];

export function getPlaybookById(
  playbookId: string,
  rulesVersion: string = RULES_ENGINE_VERSION,
  playbooks: readonly PairingPlaybookV1[] = REGISTERED_PLAYBOOKS,
): PairingPlaybookV1 | undefined {
  return playbooks.find(
    (p) => p.enabled && p.playbookId === playbookId && p.rulesVersion === rulesVersion,
  );
}

export function findMatchingPlaybooks(
  masterId: string,
  servantId: string,
  rulesVersion: string = RULES_ENGINE_VERSION,
  playbooks: readonly PairingPlaybookV1[] = REGISTERED_PLAYBOOKS,
): PairingPlaybookV1[] {
  return playbooks.filter(
    (p) =>
      p.enabled &&
      p.masterId === masterId &&
      p.servantId === servantId &&
      p.rulesVersion === rulesVersion,
  );
}
