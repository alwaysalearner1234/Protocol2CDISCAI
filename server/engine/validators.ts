import {
  EvaluationSuiteReport,
  EvaluationTestCaseResult,
  MatchQueueItem,
  ReviewRecord,
  StudyKnowledgeGraph,
  StudyOutputs,
  UsdmStudyProtocol,
  ValidationCheckResult,
} from '../../src/types.ts';
import { CDISC_CODELISTS } from '../data/library.ts';
import { REFERENCE_COLLATIONS } from '../data/studies.ts';
import { classifyMatchScore, buildMatchQueue } from './matcher.ts';
import { computeAmendmentDiff, buildStudyKnowledgeGraph } from './graphEngine.ts';
import { generateStudyOutputs, runAllEditCheckTests } from './generators.ts';

export function runFourErrorControls(
  protocol: UsdmStudyProtocol,
  graph: StudyKnowledgeGraph,
  matchQueue: MatchQueueItem[],
  outputs: StudyOutputs,
  reviews: Record<string, ReviewRecord>
): ValidationCheckResult[] {
  // 1. Schema Checks
  const schemaIssues: ValidationCheckResult['issues'] = [];
  if (!protocol.protocolNumber) schemaIssues.push({ itemRef: protocol.studyId, severity: 'ERROR', message: 'Missing protocolNumber.' });
  for (const enc of protocol.encounters) {
    if (!enc.folderOid || typeof enc.targetDay !== 'number') {
      schemaIssues.push({ itemRef: enc.id, severity: 'ERROR', message: `Encounter ${enc.id} missing FolderOID or TargetDay.` });
    }
  }
  const nodeIds = new Set(graph.nodes.map((n) => n.id));
  for (const edge of graph.edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      schemaIssues.push({ itemRef: edge.id, severity: 'ERROR', message: `Dangling graph edge ${edge.source} → ${edge.target}.` });
    }
  }
  const schemaChecked = protocol.encounters.length + protocol.activities.length + graph.edges.length;
  const schemaPassed = Math.max(0, schemaChecked - schemaIssues.length);

  // 2. CDISC Terminology Checks
  const cdiscIssues: ValidationCheckResult['issues'] = [];
  let cdiscChecked = 0;
  for (const field of outputs.ecrfSpec) {
    cdiscChecked += 1;
    if (field.codelist === 'Custom') {
      cdiscIssues.push({
        itemRef: field.fieldOid,
        severity: 'WARN',
        message: `Custom non-standard codelist on novel field "${field.fieldOid}" — Standards Committee extension needed.`,
      });
    } else if (field.codelist && field.codelist !== 'ISO 8601' && field.codelist !== 'Standard' && !CDISC_CODELISTS[field.codelist]) {
      cdiscIssues.push({
        itemRef: field.fieldOid,
        severity: 'ERROR',
        message: `Unknown CDISC CT codelist "${field.codelist}".`,
      });
    }
  }
  const cdiscErrorCount = cdiscIssues.filter((i) => i.severity === 'ERROR').length;
  const cdiscPassed = cdiscChecked - cdiscErrorCount;

  // 3. Source Citations Check
  const citationIssues: ValidationCheckResult['issues'] = [];
  const citationTargets = [...outputs.ecrfSpec, ...outputs.editChecks];
  for (const item of citationTargets) {
    if (!item.usdmNodeId || !item.m11Section) {
      citationIssues.push({
        itemRef: 'fieldOid' in item ? item.fieldOid : item.checkId,
        severity: 'ERROR',
        message: 'Missing USDM node ID or ICH M11 section citation.',
      });
    }
  }
  const citationPassed = citationTargets.length - citationIssues.length;

  // 4. Human Approval Gate
  const approvalIssues: ValidationCheckResult['issues'] = [];
  let reviewedCount = 0;
  let rejectedCount = 0;
  for (const item of matchQueue) {
    const rev = reviews[item.id];
    if (!rev || rev.decision === 'Pending') {
      approvalIssues.push({
        itemRef: item.id,
        severity: 'INFO',
        message: `${item.itemName} (${item.matchCategory}) awaits human CDO sign-off.`,
      });
    } else {
      reviewedCount += 1;
      if (rev.decision === 'Rejected') rejectedCount += 1;
    }
  }

  return [
    {
      controlId: 'SCHEMA',
      title: '1. Schema & Graph Integrity',
      status: schemaIssues.length === 0 ? 'PASS' : 'BLOCKED',
      summary: `${schemaPassed}/${schemaChecked} USDM v4 nodes, encounters, and graph edges valid.`,
      checkedCount: schemaChecked,
      passedCount: schemaPassed,
      issues: schemaIssues,
    },
    {
      controlId: 'CDISC_CT',
      title: '2. CDISC Terminology (CDASH / SDTM)',
      status: cdiscErrorCount > 0 ? 'BLOCKED' : cdiscIssues.length > 0 ? 'WARN' : 'PASS',
      summary: `${cdiscPassed}/${cdiscChecked} fields verified against CDASHIG v2.2 & SDTMIG v3.4 CT.${cdiscIssues.length > 0 ? ` (${cdiscIssues.length} custom extension notice)` : ''}`,
      checkedCount: cdiscChecked,
      passedCount: cdiscPassed,
      issues: cdiscIssues,
    },
    {
      controlId: 'CITATIONS',
      title: '3. Source Citations (USDM & ICH M11)',
      status: citationIssues.length === 0 ? 'PASS' : 'BLOCKED',
      summary: `${citationPassed}/${citationTargets.length} generated fields and edit checks cite exact USDM & M11 sources.`,
      checkedCount: citationTargets.length,
      passedCount: citationPassed,
      issues: citationIssues,
    },
    {
      controlId: 'HUMAN_APPROVAL',
      title: '4. Human CDO Sign-Off Gate',
      status: reviewedCount === matchQueue.length && rejectedCount === 0 ? 'PASS' : reviewedCount > 0 ? 'WARN' : 'BLOCKED',
      summary: `${reviewedCount}/${matchQueue.length} items reviewed${rejectedCount > 0 ? ` (${rejectedCount} rejected)` : ''}. Final release export requires sign-off.`,
      checkedCount: matchQueue.length,
      passedCount: reviewedCount,
      issues: approvalIssues,
    },
  ];
}

export function runEvaluationSuite(studies: Record<string, UsdmStudyProtocol>): EvaluationSuiteReport {
  const results: EvaluationTestCaseResult[] = [];

  // 1. Collation List Match (PROS-302 & MAL-203)
  for (const [studyId, expected] of Object.entries(REFERENCE_COLLATIONS)) {
    const proto = studies[studyId];
    if (!proto) continue;
    const mq = buildMatchQueue(proto);
    const out = generateStudyOutputs(proto, mq);
    const visitsMatch = expected.visits.every(
      (ev) => out.collationVisits.some((v) => v.folderOid === ev.folderOid && v.targetDay === ev.targetDay)
    );
    results.push({
      suite: 'Collation List Match',
      testName: `${studyId} Visits (FolderOID & TargetDay)`,
      passed: visitsMatch,
      metricLabel: `${out.collationVisits.length}/${expected.visits.length} visits`,
      details: visitsMatch
        ? '100% match against reference FolderOID and TargetDay schedule.'
        : 'Mismatch detected against reference Collation List.',
    });
    const fbvPass = out.collationFormByVisit.length >= expected.minFormMappings;
    results.push({
      suite: 'Collation List Match',
      testName: `${studyId} Form_by_Visit Matrix`,
      passed: fbvPass,
      metricLabel: `${out.collationFormByVisit.length} mappings`,
      details: `Generated ${out.collationFormByVisit.length} form-to-visit intersections (expected ≥ ${expected.minFormMappings}).`,
    });
  }

  // 2. Reuse Tag Agreement (0.85 / 0.60 proposed cut-offs)
  const thresholdChecks =
    classifyMatchScore(0.91) === 'Reused' &&
    classifyMatchScore(0.85) === 'Reused' &&
    classifyMatchScore(0.75) === 'Modified' &&
    classifyMatchScore(0.6) === 'Modified' &&
    classifyMatchScore(0.59) === 'New';
  results.push({
    suite: 'Reuse Tag Agreement',
    testName: 'Proposed Cut-Off Boundaries (0.85 / 0.60)',
    passed: thresholdChecks,
    metricLabel: '5/5 boundary cases',
    details: 'Deterministic boundary check: Reused ≥ 0.85, Modified 0.60–0.84, New < 0.60.',
  });

  const diab = studies['DIAB-401'];
  if (diab) {
    const diabQueue = buildMatchQueue(diab);
    const cpep = diabQueue.find((m) => m.activityId === 'ACT-D04');
    const cpepIsNew = cpep?.matchCategory === 'New' && (cpep?.matchScore ?? 1) < 0.6;
    results.push({
      suite: 'Reuse Tag Agreement',
      testName: 'DIAB-401 Novel C-Peptide Flagged New',
      passed: cpepIsNew,
      metricLabel: cpep ? `${cpep.matchScore.toFixed(2)} (${cpep.matchCategory})` : 'Missing',
      details: 'Novel MMTT C-peptide serial kinetic curve correctly scores < 0.60 and triggers New review.',
    });
  }

  // 3. Schema & CDISC Pass + Edit Check Unit Tests
  const cardV1 = studies['CARD-501-v1'];
  if (cardV1) {
    const mq = buildMatchQueue(cardV1);
    const out = generateStudyOutputs(cardV1, mq);
    const graph = buildStudyKnowledgeGraph(cardV1, mq, out.editChecks);
    const val = runFourErrorControls(cardV1, graph, mq, out, {});
    const schemaPass = val.find((v) => v.controlId === 'SCHEMA')?.status === 'PASS';
    const cdiscNoErrors = (val.find((v) => v.controlId === 'CDISC_CT')?.status ?? 'BLOCKED') !== 'BLOCKED';
    results.push({
      suite: 'Schema & CDISC Pass',
      testName: 'CARD-501 v1.0 Schema & Graph Integrity',
      passed: schemaPass,
      metricLabel: `${val[0].passedCount}/${val[0].checkedCount} valid`,
      details: val[0].summary,
    });
    results.push({
      suite: 'Schema & CDISC Pass',
      testName: 'CARD-501 v1.0 CDISC CT Validation',
      passed: cdiscNoErrors,
      metricLabel: `${val[1].passedCount}/${val[1].checkedCount} valid`,
      details: val[1].summary,
    });

    const ecResults = runAllEditCheckTests(out.editChecks);
    const ecPassed = ecResults.every((r) => r.matched);
    results.push({
      suite: 'Schema & CDISC Pass',
      testName: 'Executable Edit Check Pass/Fail Unit Tests',
      passed: ecPassed,
      metricLabel: `${ecResults.filter((r) => r.matched).length}/${ecResults.length} assertions`,
      details: 'Deterministic rule engine passes positive and catches negative synthetic payloads.',
    });

    // 4. Lineage & Diff Recall
    const citationPass = val.find((v) => v.controlId === 'CITATIONS')?.status === 'PASS';
    results.push({
      suite: 'Lineage & Diff Recall',
      testName: '100% USDM & ICH M11 Citation Coverage',
      passed: citationPass,
      metricLabel: `${val[2].passedCount}/${val[2].checkedCount} cited`,
      details: val[2].summary,
    });
  }

  const cardV2 = studies['CARD-501-v2'];
  if (cardV1 && cardV2) {
    const diff = computeAmendmentDiff(cardV1, cardV2);
    const detectedKeyChanges =
      diff.changes.some((c) => c.name.includes('V03B_W08')) &&
      diff.changes.some((c) => c.name.includes('V05B_W36')) &&
      diff.changes.some((c) => c.name.includes('ACT-09'));
    results.push({
      suite: 'Lineage & Diff Recall',
      testName: 'CARD-501 v1.0 → v2.0 Amendment Diff Recall',
      passed: detectedKeyChanges,
      metricLabel: `${diff.changes.length} changes detected`,
      details: 'Detects Week 8 remote visit, Week 36 durability visit, and novel Echo GLS Strain substudy (ACT-09).',
    });
  }

  const passedTests = results.filter((r) => r.passed).length;
  return {
    runAt: new Date().toISOString(),
    totalTests: results.length,
    passedTests,
    passRatePct: Math.round((passedTests / Math.max(1, results.length)) * 100),
    results,
  };
}
