import {
  AmendmentChangeItem,
  AmendmentDiffReport,
  EditCheckRow,
  GraphEdge,
  GraphNode,
  MatchQueueItem,
  StudyKnowledgeGraph,
  UsdmStudyProtocol,
} from '../../src/types.ts';

export function buildStudyKnowledgeGraph(
  protocol: UsdmStudyProtocol,
  matchQueue: MatchQueueItem[],
  editChecks: EditCheckRow[]
): StudyKnowledgeGraph {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const seenNodeIds = new Set<string>();
  const matchByActivity = new Map(matchQueue.map((m) => [m.activityId, m]));

  const pushNode = (node: GraphNode) => {
    if (!seenNodeIds.has(node.id)) {
      seenNodeIds.add(node.id);
      nodes.push(node);
    }
  };

  // Layer 1: Protocol Endpoints & Eligibility
  for (const ep of protocol.endpoints) {
    pushNode({
      id: ep.id,
      label: `${ep.id} · ${ep.level} Endpoint`,
      sublabel: ep.biomedicalConcept,
      layer: 'protocol',
      nodeType: 'Endpoint',
      citation: ep.citation,
      personaTags: ['Medical', 'Stats', 'Leads'],
      metadata: {
        level: ep.level,
        statement: ep.text,
        linkedActivities: ep.linkedActivityIds.join(', '),
      },
    });
  }

  for (const elig of protocol.eligibility) {
    pushNode({
      id: elig.id,
      label: `${elig.id} · ${elig.category}`,
      sublabel: elig.sdtmReference,
      layer: 'protocol',
      nodeType: 'Eligibility',
      citation: elig.citation,
      personaTags: ['Medical', 'Monitor', 'CDM'],
      metadata: {
        category: elig.category,
        statement: elig.text,
        sdtmReference: elig.sdtmReference,
      },
    });
  }

  // Layer 2: Activities / SoA nodes
  for (const act of protocol.activities) {
    const match = matchByActivity.get(act.id);
    const encNames = protocol.encounters
      .filter((e) => act.encounterIds.includes(e.id))
      .map((e) => e.folderOid)
      .join(', ');

    pushNode({
      id: act.id,
      label: `${act.id} · ${act.formName}`,
      sublabel: act.category,
      layer: 'activity',
      nodeType: 'SoA Activity',
      matchCategory: match?.matchCategory,
      matchScore: match?.matchScore,
      sdtmDomain: act.sdtmDomain,
      formOid: act.formOid,
      citation: act.citation,
      personaTags: match?.personas ?? ['CDM', 'Monitor'],
      metadata: {
        biomedicalConcept: act.biomedicalConcept,
        encounters: encNames,
        vendor: act.vendor ?? 'EDC Direct Entry',
        variables: act.cdashVariables.join(', '),
      },
    });

    // Link Endpoints -> Activity
    for (const ep of protocol.endpoints) {
      if (ep.linkedActivityIds.includes(act.id)) {
        edges.push({
          id: `EDGE-${ep.id}-${act.id}`,
          source: ep.id,
          target: act.id,
          relation: 'measured by',
        });
      }
    }

    // Link Eligibility -> Activity by domain heuristic
    for (const elig of protocol.eligibility) {
      if (elig.sdtmReference.includes(act.sdtmDomain) && !edges.some((e) => e.source === elig.id && e.target === act.id)) {
        edges.push({
          id: `EDGE-${elig.id}-${act.id}`,
          source: elig.id,
          target: act.id,
          relation: 'verified via',
        });
      }
    }

    // Layer 3: eCRF Form node
    const formNodeId = `FORM-${act.formOid}`;
    pushNode({
      id: formNodeId,
      label: act.formOid,
      sublabel: act.formName,
      layer: 'ecrf',
      nodeType: 'eCRF Form',
      matchCategory: match?.matchCategory,
      matchScore: match?.matchScore,
      sdtmDomain: act.sdtmDomain,
      formOid: act.formOid,
      citation: act.citation,
      personaTags: ['CDM', 'Monitor', 'Leads'],
      metadata: {
        libraryMatch: match?.libraryRefId ?? 'None (Custom Build)',
        matchScore: match?.matchScore ?? 0,
        fieldCount: act.cdashVariables.length,
        codelist: act.codelist ?? 'Standard',
      },
    });

    edges.push({
      id: `EDGE-${act.id}-${formNodeId}`,
      source: act.id,
      target: formNodeId,
      relation: 'populates',
    });

    // Layer 5: SDTM Domain node
    const sdtmNodeId = `SDTM-${act.sdtmDomain}`;
    pushNode({
      id: sdtmNodeId,
      label: `SDTM ${act.sdtmDomain}`,
      sublabel: `CDASH → SDTMIG v3.4`,
      layer: 'sdtm',
      nodeType: 'SDTM Domain',
      sdtmDomain: act.sdtmDomain,
      citation: act.citation,
      personaTags: ['Stats', 'CDM', 'Leads'],
      metadata: {
        domain: act.sdtmDomain,
        standardVersion: 'SDTMIG v3.4',
        codelist: act.codelist ?? 'CT Verified',
      },
    });
  }

  // Layer 4: Edit Checks
  for (const ec of editChecks) {
    const formNodeId = `FORM-${ec.formOid}`;
    const sdtmNodeId = `SDTM-${ec.sdtmDomain}`;

    pushNode({
      id: ec.checkId,
      label: `${ec.checkId} · ${ec.severity}`,
      sublabel: ec.targetField,
      layer: 'editcheck',
      nodeType: 'Edit Check',
      matchCategory: ec.matchCategory,
      sdtmDomain: ec.sdtmDomain,
      formOid: ec.formOid,
      citation: {
        usdmNodeId: ec.usdmNodeId,
        usdmPath: `derived.editChecks.${ec.checkId}`,
        m11Section: ec.m11Section,
        m11Title: `Rule Verification for ${ec.formOid}`,
        excerpt: ec.queryText,
      },
      personaTags: ec.personas,
      metadata: {
        expression: ec.expression,
        severity: ec.severity,
        unitTests: ec.tests.length,
      },
    });

    if (seenNodeIds.has(formNodeId)) {
      edges.push({
        id: `EDGE-${formNodeId}-${ec.checkId}`,
        source: formNodeId,
        target: ec.checkId,
        relation: 'validated by',
      });
    }

    if (seenNodeIds.has(sdtmNodeId)) {
      edges.push({
        id: `EDGE-${ec.checkId}-${sdtmNodeId}`,
        source: ec.checkId,
        target: sdtmNodeId,
        relation: 'maps to',
      });
    }
  }

  // Ensure every form connects to its SDTM domain even if no dedicated edit check
  for (const act of protocol.activities) {
    const formNodeId = `FORM-${act.formOid}`;
    const sdtmNodeId = `SDTM-${act.sdtmDomain}`;
    const hasOutEdge = edges.some((e) => e.source === formNodeId && e.target.startsWith('EC-'));
    if (!hasOutEdge && seenNodeIds.has(sdtmNodeId)) {
      edges.push({
        id: `EDGE-${formNodeId}-${sdtmNodeId}`,
        source: formNodeId,
        target: sdtmNodeId,
        relation: 'maps to',
      });
    }
  }

  return {
    studyId: protocol.studyId,
    nodes,
    edges,
  };
}

export function computeAmendmentDiff(
  fromProtocol: UsdmStudyProtocol,
  toProtocol: UsdmStudyProtocol
): AmendmentDiffReport {
  const changes: AmendmentChangeItem[] = [];
  const impactedFormsSet = new Set<string>();
  const impactedChecksSet = new Set<string>();
  const impactedSdtmSet = new Set<string>();

  // 1. Compare Encounters / Visits
  const fromEnc = new Map(fromProtocol.encounters.map((e) => [e.id, e]));
  const toEnc = new Map(toProtocol.encounters.map((e) => [e.id, e]));

  for (const [id, enc] of toEnc) {
    const prev = fromEnc.get(id);
    if (!prev) {
      const affectedActs = toProtocol.activities.filter((a) => a.encounterIds.includes(id));
      const forms = Array.from(new Set(affectedActs.map((a) => a.formOid)));
      const sdtm = Array.from(new Set(affectedActs.map((a) => a.sdtmDomain)));
      const checks = forms.map((f) => `EC-${f.replace('_FORM', '')}-01`);
      forms.forEach((f) => impactedFormsSet.add(f));
      sdtm.forEach((s) => impactedSdtmSet.add(s));
      checks.forEach((c) => impactedChecksSet.add(c));
      changes.push({
        id: `DIFF-ENC-ADD-${id}`,
        changeType: 'ADDED',
        entityType: 'Encounter / Visit',
        name: `${enc.folderOid} (${enc.name})`,
        beforeValue: 'Not scheduled',
        afterValue: `Day ${enc.targetDay} (−${enc.windowMinus}/+${enc.windowPlus}d) · ${enc.encounterType}`,
        impactedForms: forms,
        impactedEditChecks: checks,
        impactedSdtmDomains: ['TV', ...sdtm],
        estimatedEffortHours: 6 + forms.length * 2,
        usdmNodeId: id,
        m11Section: enc.m11Section,
      });
    } else if (prev.targetDay !== enc.targetDay || prev.name !== enc.name || prev.windowMinus !== enc.windowMinus || prev.windowPlus !== enc.windowPlus) {
      impactedSdtmSet.add('TV');
      changes.push({
        id: `DIFF-ENC-MOD-${id}`,
        changeType: 'MODIFIED',
        entityType: 'Encounter / Visit',
        name: `${enc.folderOid} (${enc.name})`,
        beforeValue: `Day ${prev.targetDay} (−${prev.windowMinus}/+${prev.windowPlus}d)`,
        afterValue: `Day ${enc.targetDay} (−${enc.windowMinus}/+${enc.windowPlus}d)`,
        impactedForms: ['SV_COLLATE'],
        impactedEditChecks: ['EC-WIN-01'],
        impactedSdtmDomains: ['TV'],
        estimatedEffortHours: 4,
        usdmNodeId: id,
        m11Section: enc.m11Section,
      });
      impactedFormsSet.add('SV_COLLATE');
      impactedChecksSet.add('EC-WIN-01');
    }
  }

  for (const [id, prev] of fromEnc) {
    if (!toEnc.has(id)) {
      changes.push({
        id: `DIFF-ENC-REM-${id}`,
        changeType: 'REMOVED',
        entityType: 'Encounter / Visit',
        name: `${prev.folderOid} (${prev.name})`,
        beforeValue: `Day ${prev.targetDay}`,
        afterValue: 'Removed',
        impactedForms: [],
        impactedEditChecks: [],
        impactedSdtmDomains: ['TV'],
        estimatedEffortHours: 3,
        usdmNodeId: id,
        m11Section: prev.m11Section,
      });
      impactedSdtmSet.add('TV');
    }
  }

  // 2. Compare Activities / Forms
  const fromAct = new Map(fromProtocol.activities.map((a) => [a.id, a]));
  const toAct = new Map(toProtocol.activities.map((a) => [a.id, a]));

  for (const [id, act] of toAct) {
    const prev = fromAct.get(id);
    if (!prev) {
      const checkId = `EC-${act.sdtmDomain}-NEW`;
      impactedFormsSet.add(act.formOid);
      impactedChecksSet.add(checkId);
      impactedSdtmSet.add(act.sdtmDomain);
      changes.push({
        id: `DIFF-ACT-ADD-${id}`,
        changeType: 'ADDED',
        entityType: 'Activity / Form',
        name: `${act.id} · ${act.name}`,
        beforeValue: 'Not in v' + fromProtocol.version,
        afterValue: `${act.formOid} (${act.cdashVariables.length} vars) · Visits: ${act.encounterIds.join(', ')}`,
        impactedForms: [act.formOid],
        impactedEditChecks: [checkId],
        impactedSdtmDomains: [act.sdtmDomain],
        estimatedEffortHours: act.isNovel ? 24 : 10,
        usdmNodeId: id,
        m11Section: act.citation.m11Section,
      });
    } else if (prev.encounterIds.join(',') !== act.encounterIds.join(',') || prev.cdashVariables.join(',') !== act.cdashVariables.join(',')) {
      const addedVisits = act.encounterIds.filter((v) => !prev.encounterIds.includes(v));
      const checkId = `EC-${act.sdtmDomain}-01`;
      impactedFormsSet.add(act.formOid);
      impactedChecksSet.add(checkId);
      impactedSdtmSet.add(act.sdtmDomain);
      changes.push({
        id: `DIFF-ACT-MOD-${id}`,
        changeType: 'MODIFIED',
        entityType: 'Activity / Form',
        name: `${act.id} · ${act.name}`,
        beforeValue: `${prev.encounterIds.length} visits (${prev.encounterIds.join(', ')})`,
        afterValue: `${act.encounterIds.length} visits (+${addedVisits.join(', ') || 'updated vars'})`,
        impactedForms: [act.formOid],
        impactedEditChecks: [checkId],
        impactedSdtmDomains: [act.sdtmDomain],
        estimatedEffortHours: 5 + addedVisits.length * 1.5,
        usdmNodeId: id,
        m11Section: act.citation.m11Section,
      });
    }
  }

  // 3. Compare Endpoints
  const fromEp = new Map(fromProtocol.endpoints.map((e) => [e.id, e]));
  const toEp = new Map(toProtocol.endpoints.map((e) => [e.id, e]));
  for (const [id, ep] of toEp) {
    const prev = fromEp.get(id);
    if (!prev) {
      impactedSdtmSet.add('TS');
      changes.push({
        id: `DIFF-EP-ADD-${id}`,
        changeType: 'ADDED',
        entityType: 'Endpoint',
        name: `${ep.id} (${ep.level})`,
        beforeValue: 'None',
        afterValue: ep.text,
        impactedForms: ep.linkedActivityIds.map((aid) => toAct.get(aid)?.formOid ?? aid),
        impactedEditChecks: ['EC-EP-01'],
        impactedSdtmDomains: ['TS', 'CV'],
        estimatedEffortHours: 8,
        usdmNodeId: id,
        m11Section: ep.citation.m11Section,
      });
    } else if (prev.text !== ep.text) {
      impactedSdtmSet.add('TS');
      changes.push({
        id: `DIFF-EP-MOD-${id}`,
        changeType: 'MODIFIED',
        entityType: 'Endpoint',
        name: `${ep.id} (${ep.level})`,
        beforeValue: prev.text,
        afterValue: ep.text,
        impactedForms: ep.linkedActivityIds.map((aid) => toAct.get(aid)?.formOid ?? aid),
        impactedEditChecks: ['EC-EP-01'],
        impactedSdtmDomains: ['TS'],
        estimatedEffortHours: 5,
        usdmNodeId: id,
        m11Section: ep.citation.m11Section,
      });
    }
  }

  // 4. Compare Eligibility
  const fromElig = new Map(fromProtocol.eligibility.map((e) => [e.id, e]));
  for (const elig of toProtocol.eligibility) {
    const prev = fromElig.get(elig.id);
    if (prev && prev.text !== elig.text) {
      impactedSdtmSet.add('TI');
      impactedChecksSet.add('EC-ELIG-01');
      changes.push({
        id: `DIFF-ELIG-MOD-${elig.id}`,
        changeType: 'MODIFIED',
        entityType: 'Eligibility',
        name: `${elig.id} (${elig.category})`,
        beforeValue: prev.text,
        afterValue: elig.text,
        impactedForms: ['IE_FORM'],
        impactedEditChecks: ['EC-ELIG-01'],
        impactedSdtmDomains: ['TI', 'IE'],
        estimatedEffortHours: 6,
        usdmNodeId: elig.id,
        m11Section: elig.citation.m11Section,
      });
      impactedFormsSet.add('IE_FORM');
    }
  }

  const totalHours = Number(changes.reduce((sum, c) => sum + c.estimatedEffortHours, 0).toFixed(1));

  return {
    fromStudyId: fromProtocol.studyId,
    toStudyId: toProtocol.studyId,
    fromVersion: fromProtocol.version,
    toVersion: toProtocol.version,
    changes,
    summary: {
      addedCount: changes.filter((c) => c.changeType === 'ADDED').length,
      modifiedCount: changes.filter((c) => c.changeType === 'MODIFIED').length,
      removedCount: changes.filter((c) => c.changeType === 'REMOVED').length,
      impactedFormsCount: impactedFormsSet.size,
      impactedEditChecksCount: impactedChecksSet.size,
      impactedSdtmCount: impactedSdtmSet.size,
      estimatedEffortHours: totalHours,
      revalidationRequired: changes.length > 0,
    },
  };
}
