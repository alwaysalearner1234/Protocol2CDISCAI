import { MatchCategory, MatchQueueItem, PersonaId, UsdmActivity, UsdmStudyProtocol } from '../../src/types.ts';
import { GLOBAL_LIBRARY_CATALOG, LibraryMatchCatalogEntry } from '../data/library.ts';

export const PROPOSED_REUSE_THRESHOLD = 0.85;
export const PROPOSED_MODIFIED_THRESHOLD = 0.6;

export function classifyMatchScore(score: number): MatchCategory {
  if (score >= PROPOSED_REUSE_THRESHOLD) return 'Reused';
  if (score >= PROPOSED_MODIFIED_THRESHOLD) return 'Modified';
  return 'New';
}

function tokenize(input: string): Set<string> {
  return new Set(
    input
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2)
  );
}

function computeActivitySimilarity(activity: UsdmActivity, candidate: LibraryMatchCatalogEntry): number {
  if (activity.isNovel) {
    // Novel protocol-specific kinetic/imaging biomarkers intentionally score below 0.60 (New)
    const tokenSet = tokenize(`${activity.name} ${activity.biomedicalConcept}`);
    let overlap = 0;
    for (const kw of candidate.keywords) {
      if (tokenSet.has(kw)) overlap += 1;
    }
    const base = Math.min(0.46, 0.24 + overlap * 0.05);
    return Number(base.toFixed(2));
  }

  let score = 0;

  // Exact formOid or domain match
  if (activity.formOid === candidate.formOid) {
    score += 0.56;
  } else if (activity.sdtmDomain === candidate.sdtmDomain) {
    score += 0.28;
  }

  // Biomedical concept similarity
  const actTokens = tokenize(`${activity.name} ${activity.biomedicalConcept} ${activity.category}`);
  const candTokens = new Set([...candidate.keywords, ...tokenize(candidate.biomedicalConcept)]);
  let shared = 0;
  for (const t of actTokens) {
    if (candTokens.has(t)) shared += 1;
  }
  const conceptRatio = Math.min(1, shared / Math.max(1, Math.min(actTokens.size, 4)));
  score += conceptRatio * 0.25;

  // Variable overlap
  const varSet = new Set(activity.cdashVariables.map((v) => v.toUpperCase()));
  const candVarMatches = candidate.standardVariables.filter((v) => varSet.has(v.toUpperCase())).length;
  const varRatio = candVarMatches / Math.max(1, Math.min(candidate.standardVariables.length, 4));
  score += varRatio * 0.16;

  // Deterministic penalty for protocol-specific modified items
  if (activity.changeNote && !activity.isNovel) {
    score = Math.min(score, 0.78);
    score = Math.max(score, 0.72);
  } else if (activity.formOid === candidate.formOid && varRatio >= 0.5) {
    score = Math.max(score, 0.88);
  }

  return Number(Math.min(0.98, Math.max(0.18, score)).toFixed(2));
}

function assignPersonas(activity: UsdmActivity): PersonaId[] {
  const personas: PersonaId[] = ['CDM', 'Leads'];
  if (activity.sdtmDomain === 'AE' || activity.sdtmDomain === 'EG' || activity.category.includes('Safety')) {
    personas.push('Medical', 'Monitor');
  } else if (activity.sdtmDomain === 'LB' || activity.sdtmDomain === 'RS' || activity.sdtmDomain === 'QS' || activity.sdtmDomain === 'MB' || activity.sdtmDomain === 'CV') {
    personas.push('Stats', 'Medical');
  } else {
    personas.push('Monitor');
  }
  return Array.from(new Set(personas));
}

export function buildMatchQueue(protocol: UsdmStudyProtocol): MatchQueueItem[] {
  return protocol.activities.map((act) => {
    let bestCandidate: LibraryMatchCatalogEntry = GLOBAL_LIBRARY_CATALOG[0];
    let bestScore = -1;

    for (const candidate of GLOBAL_LIBRARY_CATALOG) {
      const sim = computeActivitySimilarity(act, candidate);
      if (sim > bestScore) {
        bestScore = sim;
        bestCandidate = candidate;
      }
    }

    const matchCategory = classifyMatchScore(bestScore);
    const isCustom = act.codelist === 'Custom' || matchCategory === 'New';
    const codelistStatus = isCustom
      ? 'Review Needed'
      : act.codelist && act.codelist !== 'None'
        ? 'Valid CT'
        : 'Custom Extensible';

    const rationale =
      matchCategory === 'Reused'
        ? `High structural and variable overlap (${Math.round(bestScore * 100)}%) with ${bestCandidate.id}; direct Global Library v1.1 reuse recommended.`
        : matchCategory === 'Modified'
          ? act.changeNote ||
            `Partial library alignment (${Math.round(bestScore * 100)}%) with ${bestCandidate.id}; prompt or visit-level delta requires CDM review.`
          : act.changeNote ||
            `Below proposed 0.60 similarity threshold (${Math.round(bestScore * 100)}%); no exact Global Library v1.1 module covers "${act.biomedicalConcept}".`;

    const cdiscRuleNote =
      codelistStatus === 'Valid CT'
        ? `Mapped to CDASH ${act.sdtmDomain} / SDTMIG v3.4 ${act.sdtmDomain} with CT codelist ${act.codelist}.`
        : `Custom / novel assessment requires CDO Standards Committee codelist extension review before final lock.`;

    return {
      id: `MATCH-${protocol.studyId}-${act.id}`,
      activityId: act.id,
      itemName: act.name,
      itemType: act.isNovel ? 'Biomarker Field' : 'eCRF Form',
      libraryRefId: matchCategory === 'New' ? null : bestCandidate.id,
      libraryRefName: matchCategory === 'New' ? 'No matching library module' : bestCandidate.name,
      libraryWorkbook: bestCandidate.workbook,
      matchScore: bestScore,
      matchCategory,
      thresholdLabel: 'Proposed: Reused ≥ 0.85 · Modified 0.60–0.84 · New < 0.60',
      rationale,
      cdashDomain: act.sdtmDomain,
      sdtmDomain: act.sdtmDomain,
      codelistStatus,
      cdiscRuleNote,
      citation: act.citation,
      personas: assignPersonas(act),
      proposedSpec: {
        formOid: act.formOid,
        variables: act.cdashVariables,
        sdtmMapping: `${act.sdtmDomain}.${act.cdashVariables.slice(0, 3).join(', ')}`,
      },
    };
  });
}
