import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PlaytestPackManifest } from '../../packages/content/src/playtest-pack-loader';

import { buildA111Matrix, classifyBatchDuplicates, serializeMatrix } from '../phase3-a111-current-main-execution-matrix';

// A111 IDs still outside the production registry at the reviewed main cut ff62a93f.
// This is an upper bound on *missing identities*, not an expected current count:
// later admissions can remove IDs from the missing set without changing A111/944.
// Preserve all already-admitted identities even if both manifest and output regress.
const pendingAtBaseline = [
  'master.irisviel.skill.s1',
  'servant.charlemagne.skill.sc-charlemagne-3',
  'servant.constantine.skill.sc-constantine-1',
  'servant.douman.skill.sc-douman-3',
  'servant.hephaistion.skill.sc-hephaistion-3',
  'servant.ivan.skill.sc-ivan-3',
  'servant.jekyll.skill.sc-jekyll-3',
  'servant.kiritsugu.skill.sc-kiritsugu-1',
  'servant.koyanskaya.skill.sc-koyanskaya-1',
  'servant.ladyavalon.skill.sc-ladyavalon-3',
  'servant.lakshmibai.skill.sc-lakshmibai-3',
  'servant.mandricardo.skill.sc-mandricardo-3',
  'servant.martha.skill.sc-martha-3',
  'servant.maxwell.skill.sc-maxwell-1',
  'servant.medb.skill.sc-medb-1',
  'servant.mephisto.skill.sc-mephisto-1',
  'servant.musashi.skill.sc-musashi-3',
  'servant.odysseus.skill.sc-odysseus-3',
  'servant.roberts.skill.sc-roberts-3',
  'servant.semiramis.skill.sc-semiramis-1',
  'servant.semiramis.skill.sc-semiramis-2',
  'servant.taisui.skill.sc-taisui-1',
  'servant.teach.skill.sc-teach-3',
] as const;

type CardIdentity = { id: string };

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

// Follow the actual source admission manifest, including archive paths outside
// data/authoring. Do not derive the expected set from generated cards, or from
// the unfiltered draft/legacy authoring corpus used by the historical matrix.
function declaredRegistryIds(): string[] {
  const manifest = readJson<PlaytestPackManifest>('data/packs/fd-playtest-v1/pack.json');
  expect(manifest.id).toBe('fd-playtest-v1');
  // Rule-only/support archives feed executable rules, not library.cards.
  const archives = [
    ...(manifest.authoringServantFiles ?? []),
    ...(manifest.authoringMasterFiles ?? []),
  ];
  return [
    ...archives.flatMap(path => readJson<{ cards: CardIdentity[] }>(path).cards.map(card => card.id)),
    ...[...manifest.servantCardFiles, ...manifest.masterCardFiles]
      .flatMap(path => readJson<CardIdentity[]>(path).map(card => card.id)),
  ];
}

function registryDiagnostics(
  acceptedIds: readonly string[],
  declaredIds: readonly string[],
  generatedIds: readonly string[],
  baselinePendingIds: readonly string[],
) {
  const counts = (ids: readonly string[]) => {
    const result = new Map<string, number>();
    for (const id of ids) result.set(id, (result.get(id) ?? 0) + 1);
    return result;
  };
  const declared = counts(declaredIds);
  const generated = counts(generatedIds);
  const pending = new Set(baselinePendingIds);
  const accepted = [...acceptedIds].sort((a, b) => a.localeCompare(b));
  const expectedMissingIds = accepted.filter(id => !declared.has(id));
  return {
    expectedMissingIds,
    lostHistoricalIds: expectedMissingIds.filter(id => !pending.has(id)),
    missingGeneratedIds: accepted.filter(id => declared.has(id) && !generated.has(id)),
    unexpectedGeneratedIds: accepted.filter(id => !declared.has(id) && generated.has(id)),
    duplicateDeclaredIds: accepted.filter(id => (declared.get(id) ?? 0) > 1),
    duplicateGeneratedIds: accepted.filter(id => (generated.get(id) ?? 0) > 1),
  };
}

const noRegistryViolations = {
  lostHistoricalIds: [],
  missingGeneratedIds: [],
  unexpectedGeneratedIds: [],
  duplicateDeclaredIds: [],
  duplicateGeneratedIds: [],
};

describe('P3-E04-A111 current-main execution matrix', () => {
  it('recomputes the frozen 111/944 accounting and separates allowed batch overlap from illegal duplicates', () => {
    const matrix = buildA111Matrix({ generatedAt: '2026-09-27T00:00:00.000Z' });

    expect(matrix.frozenDenominator).toBe(944);
    expect(matrix.acceptedIdentityCount).toBe(111);
    expect(matrix.remainingIdentityCount).toBe(833);
    expect(matrix.duplicateAcceptedIds).toEqual([]);
    expect(matrix.acceptedBatchOverlapIds).toEqual([
      'servant.drake.skill.sc-drake-1',
      'servant.tomoe.skill.sc-tomoe-1',
    ]);
    expect(matrix.allowedBatchOverlapIds).toEqual(matrix.acceptedBatchOverlapIds);
    expect(matrix.missingAcceptedIds).toEqual([]);
    // The third-batch full archives emit these previously missing accepted IDs;
    // this changes the registry only, not the frozen accepted numerator.
    const batch3RegistryIds = [
      'servant.arthur.skill.sc-arthur-3', 'servant.atalanta.skill.sc-atalanta-3',
      'servant.boudica.skill.sc-boudica-3', 'servant.chiron.skill.sc-chiron-1',
      'servant.cu.skill.sc-cu-2', 'servant.enkidu.skill.sc-enkidu-3', 'servant.gil.skill.sc-gil-1',
      'servant.iskandar.skill.sc-iskandar-1', 'servant.medusa.skill.sc-medusa-1',
      'servant.mordred.skill.sc-mordred-3', 'servant.robin.skill.sc-robin-1',
      'servant.saber.skill.sc-saber-1', 'servant.sitonai.skill.sc-sitonai-3',
      'servant.tristan.skill.sc-tristan-3', 'servant.vlad.skill.sc-vlad-3',
    ];
    // Batch four adds 13 of the accepted identities to the generated registry.
    // It does not change the frozen acceptance numerator or denominator.
    // Batch five registers 16 further accepted identities without changing acceptance evidence.
    const batch5RegistryIds = [
      'servant.altera.skill.sc-altera-3',
      'servant.bedivere.skill.sc-bedivere-1',
      'servant.corday.skill.sc-corday-1',
      'servant.danzou.skill.sc-danzou-3',
      'servant.gawain.skill.sc-gawain-3',
      'servant.hassanhf.skill.sc-hassanhf-3',
      'servant.izou.skill.sc-izou-3',
      'servant.kama.skill.sc-kama-3',
      'servant.lishuwen.skill.sc-lishuwen-3',
      'servant.mechaeli.skill.sc-mechaeli-3',
      'servant.meltryllis.skill.sc-meltryllis-3',
      'servant.napoleon.skill.sc-napoleon-3',
      'servant.okita-alt.skill.sc-okita-alt-1',
      'servant.passionlip.skill.sc-passionlip-1',
      'servant.saitou.skill.sc-saitou-1',
      'servant.ushiwakamaru.skill.sc-ushiwakamaru-3',
    ];
    // Approved local archive registration changes registry presence, not acceptance.
    const expandedMasterRegistryIds = ["master.bazett.skill.s1b","master.caules.skill.s1a","master.fiore.skill.s2","master.fiore.skill.s3","master.fiore.skill.s4","master.peperoncino.skill.s1a","master.sieg.skill.s1","master.waver.skill.s1","master.zouken.skill.s5","master.sion.skill.s12"];
    const acceptedIds = matrix.identities.map(row => row.canonicalIdentityId);
    expect(new Set(pendingAtBaseline).size).toBe(pendingAtBaseline.length);
    for (const id of pendingAtBaseline) expect(acceptedIds).toContain(id);
    const generatedIds = readJson<{ cards: CardIdentity[] }>('data/generated/fd-playtest-v1.content-library.json')
      .cards.map(card => card.id);
    const { expectedMissingIds, ...violations } = registryDiagnostics(
      acceptedIds, declaredRegistryIds(), generatedIds, pendingAtBaseline,
    );
    expect(violations).toEqual(noRegistryViolations);
    expect(matrix.missingGeneratedRegistryIds).toEqual(expectedMissingIds);
    for (const id of expandedMasterRegistryIds) {
      expect(matrix.identities.find(row => row.canonicalIdentityId === id)?.generatedRegistryPresent, id).toBe(true);
      expect(matrix.missingGeneratedRegistryIds).not.toContain(id);
    }
    for (const id of batch5RegistryIds) {
      expect(matrix.missingGeneratedRegistryIds).not.toContain(id);
      expect(matrix.identities.find(entry => entry.canonicalIdentityId === id)?.generatedRegistryPresent).toBe(true);
    }
    for (const id of batch3RegistryIds) {
      expect(matrix.identities.find(entry => entry.canonicalIdentityId === id)?.generatedRegistryPresent).toBe(true);
    }
    for (const id of ['servant.hassan.skill.sc-hassan-1', 'servant.muramasa.skill.sc-muramasa-3', 'servant.stheno.skill.sc-stheno-1',
      'servant.hassanser.skill.sc-hassanser-1', 'servant.kotarou.skill.sc-kotarou-1']) {
      expect(matrix.missingGeneratedRegistryIds).not.toContain(id);
      expect(matrix.identities.find(entry => entry.canonicalIdentityId === id)?.generatedRegistryPresent).toBe(true);
    }
    expect(matrix.gateCPendingIdentityCount).toBe(111);
    expect(matrix.identities).toHaveLength(111);
    expect(matrix.identities.some((identity) => identity.canonicalIdentityId === 'master.tiamat.card.life-sea')).toBe(false);
  });

  it('allows a legitimate future source admission without changing the frozen A111 set', () => {
    const accepted = ['already-admitted', 'future-admission', 'still-pending'];
    const pending = ['future-admission', 'still-pending'];
    expect(registryDiagnostics(accepted, ['already-admitted'], ['already-admitted'], pending)).toEqual({
      expectedMissingIds: ['future-admission', 'still-pending'], ...noRegistryViolations,
    });
    const admitted = ['already-admitted', 'future-admission'];
    expect(registryDiagnostics(accepted, admitted, admitted, pending)).toEqual({
      expectedMissingIds: ['still-pending'], ...noRegistryViolations,
    });
  });

  it('rejects a newly declared admission omitted from generated cards', () => {
    const accepted = ['already-admitted', 'future-admission'];
    expect(registryDiagnostics(accepted, accepted, ['already-admitted'], ['future-admission'])).toEqual({
      ...noRegistryViolations,
      expectedMissingIds: [],
      missingGeneratedIds: ['future-admission'],
    });
  });

  it('rejects removal of a frozen admitted identity from both source and generated cards', () => {
    const accepted = ['already-admitted', 'future-admission'];
    expect(registryDiagnostics(accepted, [], [], ['future-admission'])).toEqual({
      ...noRegistryViolations,
      expectedMissingIds: ['already-admitted', 'future-admission'],
      lostHistoricalIds: ['already-admitted'],
    });
  });

  it('rejects a same-count substitution that removes a previously admitted identity', () => {
    const accepted = ['already-admitted', 'future-admission'];
    const result = registryDiagnostics(accepted, ['future-admission'], ['future-admission'], ['future-admission']);
    expect(result).toEqual({
      ...noRegistryViolations,
      expectedMissingIds: ['already-admitted'],
      lostHistoricalIds: ['already-admitted'],
    });
  });

  it('detects both directions of source/generated mismatch and duplicate registry entries', () => {
    const accepted = ['already-admitted', 'future-admission', 'still-pending'];
    const result = registryDiagnostics(accepted,
      ['already-admitted', 'future-admission', 'future-admission'],
      ['already-admitted', 'already-admitted', 'still-pending'],
      ['future-admission', 'still-pending']);
    expect(result).toEqual({
      ...noRegistryViolations,
      expectedMissingIds: ['still-pending'],
      missingGeneratedIds: ['future-admission'],
      unexpectedGeneratedIds: ['still-pending'],
      duplicateDeclaredIds: ['future-admission'],
      duplicateGeneratedIds: ['already-admitted'],
    });
  });

  it('fails closed when an unapproved cross-batch duplicate is introduced', () => {
    const diagnostics = classifyBatchDuplicates({
      'servant.drake.skill.sc-drake-1': ['baseline', 'FM01'],
      'servant.tomoe.skill.sc-tomoe-1': ['baseline', 'FM04'],
      'servant.synthetic.skill.duplicate': ['FM01', 'FM02'],
    });

    expect(diagnostics.acceptedBatchOverlapIds).toEqual([
      'servant.drake.skill.sc-drake-1',
      'servant.synthetic.skill.duplicate',
      'servant.tomoe.skill.sc-tomoe-1',
    ]);
    expect(diagnostics.allowedBatchOverlapIds).toEqual([
      'servant.drake.skill.sc-drake-1',
      'servant.tomoe.skill.sc-tomoe-1',
    ]);
    expect(diagnostics.duplicateAcceptedIds).toEqual(['servant.synthetic.skill.duplicate']);
  });

  it('does not hide current-main material outside the accepted numerator', () => {
    const matrix = buildA111Matrix({ generatedAt: '2026-09-27T00:00:00.000Z' });

    expect(matrix.unexpectedMaterialIds.length).toBeGreaterThan(0);
    expect(matrix.unexpectedMaterialIds).not.toContain('master.tiamat.card.life-sea');
    for (const identity of matrix.unexpectedMaterialIds) {
      expect(matrix.identities.map((row) => row.canonicalIdentityId)).not.toContain(identity);
    }
  });

  it('does not promote family names or unbound reports to identity execution evidence', () => {
    const matrix = buildA111Matrix({ generatedAt: '2026-09-27T00:00:00.000Z' });
    const altera = matrix.identities.find((identity) => identity.canonicalIdentityId === 'servant.altera.skill.sc-altera-3');

    expect(altera).toBeDefined();
    expect(altera?.acceptedRuntimeContracts).not.toContain(altera?.acceptedFamilyId);
    // Actual package registration alone is not identity-bound execution evidence.
    expect(altera?.generatedRegistryPresent).toBe(true);
    expect(altera?.currentMainStatus).toBe('EVIDENCE_BINDING_GAP');
    expect(altera?.acceptanceEvidence.every((evidence) => evidence.sha256MatchesExpected)).toBe(true);
    expect(altera?.acceptanceEvidence.some((evidence) => evidence.validForIdentity)).toBe(false);
    expect(altera?.blockingReasons).not.toContain('GENERATED_REGISTRY_MISSING');
    expect(altera?.blockingReasons).toContain('ACCEPTANCE_EVIDENCE_IDENTITY_MISSING');
  });

  it('uses only allowed currentMainStatus values and remains stable except for generatedAt', () => {
    const first = buildA111Matrix({ generatedAt: 'TIME_A' });
    const second = buildA111Matrix({ generatedAt: 'TIME_B' });
    const allowed = new Set([
      'MAIN_EXECUTABLE_VERIFIED',
      'MAIN_EXECUTABLE_GATE_C_NOT_REQUIRED',
      'MAIN_EXECUTABLE_GATE_C_PENDING',
      'RUNTIME_REGRESSION_FOUND',
      'EVIDENCE_BINDING_GAP',
    ]);

    for (const identity of first.identities) expect(allowed.has(identity.currentMainStatus)).toBe(true);
    expect(serializeMatrix({ ...first, generatedAt: '<normalized>' })).toBe(
      serializeMatrix({ ...second, generatedAt: '<normalized>' }),
    );
  });
});
