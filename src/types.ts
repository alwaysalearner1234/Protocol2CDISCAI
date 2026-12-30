export type PersonaId = 'CDM' | 'Medical' | 'Monitor' | 'Stats' | 'Leads';

export type MatchCategory = 'Reused' | 'Modified' | 'New';

export type ReviewDecision = 'Pending' | 'Accepted' | 'Edited' | 'Rejected';

export type GraphNodeLayer = 'protocol' | 'activity' | 'ecrf' | 'editcheck' | 'sdtm';

export interface CitationRef {
  usdmNodeId: string;
  usdmPath: string;
  m11Section: string;
  m11Title: string;
  excerpt: string;
}

export interface UsdmEncounter {
  id: string;
  folderOid: string;
  name: string;
  epoch: string;
  targetDay: number;
  windowMinus: number;
  windowPlus: number;
  encounterType: 'Clinic' | 'Remote' | 'Phone' | 'Safety';
  repeating?: boolean;
  m11Section: string;
}

export interface UsdmEndpoint {
  id: string;
  level: 'Primary' | 'Secondary' | 'Exploratory';
  text: string;
  biomedicalConcept: string;
  linkedActivityIds: string[];
  citation: CitationRef;
}

export interface UsdmEligibilityCriterion {
  id: string;
  category: 'Inclusion' | 'Exclusion';
  text: string;
  sdtmReference: string;
  citation: CitationRef;
}

export interface UsdmActivity {
  id: string;
  name: string;
  category: string;
  biomedicalConcept: string;
  encounterIds: string[];
  formOid: string;
  formName: string;
  sdtmDomain: string;
  cdashVariables: string[];
  codelist?: string;
  vendor?: string;
  isNovel?: boolean;
  changeNote?: string;
  citation: CitationRef;
}

export interface UsdmArm {
  armCd: string;
  armLabel: string;
  description: string;
}

export interface UsdmStudyProtocol {
  studyId: string;
  protocolNumber: string;
  version: string;
  title: string;
  shortTitle: string;
  therapeuticArea: string;
  indication: string;
  phase: string;
  sponsor: string;
  enrollmentTarget: number;
  arms: UsdmArm[];
  encounters: UsdmEncounter[];
  endpoints: UsdmEndpoint[];
  eligibility: UsdmEligibilityCriterion[];
  activities: UsdmActivity[];
  m11Narrative: Record<string, { title: string; text: string }>;
  isUploaded?: boolean;
}

export interface GraphNode {
  id: string;
  label: string;
  sublabel: string;
  layer: GraphNodeLayer;
  nodeType: string;
  matchCategory?: MatchCategory;
  matchScore?: number;
  sdtmDomain?: string;
  formOid?: string;
  citation: CitationRef;
  personaTags: PersonaId[];
  metadata: Record<string, string | number | boolean>;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
}

export interface StudyKnowledgeGraph {
  studyId: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface MatchQueueItem {
  id: string;
  activityId: string;
  itemName: string;
  itemType: 'eCRF Form' | 'Biomarker Field' | 'Edit Check' | 'SDTM Domain' | 'Collation Rule';
  libraryRefId: string | null;
  libraryRefName: string;
  libraryWorkbook: string;
  matchScore: number; // 0..1
  matchCategory: MatchCategory; // Reused >= 0.85, Modified 0.60-0.84, New < 0.60
  thresholdLabel: string; // Always explicitly labeled "Proposed"
  rationale: string;
  cdashDomain: string;
  sdtmDomain: string;
  codelistStatus: 'Valid CT' | 'Custom Extensible' | 'Review Needed';
  cdiscRuleNote: string;
  citation: CitationRef;
  personas: PersonaId[];
  proposedSpec: {
    formOid: string;
    variables: string[];
    editCheckLogic?: string;
    sdtmMapping?: string;
  };
}

export interface ReviewRecord {
  itemId: string;
  decision: ReviewDecision;
  persona: PersonaId;
  reviewerName: string;
  comment: string;
  editedSpec?: string;
  updatedAt: string;
}

export interface EcrfFieldRow {
  formOid: string;
  formName: string;
  fieldOid: string;
  fieldLabel: string;
  dataType: 'Text' | 'Integer' | 'Float' | 'Date' | 'DateTime' | 'Codelist';
  mandatory: 'Yes' | 'No';
  cdashVariable: string;
  sdtmDomain: string;
  sdtmVariable: string;
  codelist: string;
  matchCategory: MatchCategory;
  matchScore: number;
  usdmNodeId: string;
  m11Section: string;
  activityId: string;
}

export interface CollationVisitRow {
  studyId: string;
  folderOid: string;
  visitName: string;
  epoch: string;
  targetDay: number;
  windowMinus: number;
  windowPlus: number;
  encounterType: string;
  repeating: 'Y' | 'N';
  usdmEncounterId: string;
  m11Section: string;
}

export interface CollationFormByVisitRow {
  studyId: string;
  folderOid: string;
  visitName: string;
  targetDay: number;
  formOid: string;
  formName: string;
  sdtmDomain: string;
  required: 'Y' | 'N';
  activityId: string;
  usdmNodeId: string;
}

export interface EditCheckUnitTest {
  caseName: string;
  inputPayload: Record<string, string | number | null>;
  expectedOutcome: 'PASS' | 'FAIL';
  rationale: string;
}

export interface EditCheckRow {
  checkId: string;
  name: string;
  formOid: string;
  targetField: string;
  severity: 'Error' | 'Warning' | 'Query';
  expression: string;
  queryText: string;
  sdtmDomain: string;
  usdmNodeId: string;
  m11Section: string;
  activityId: string;
  matchCategory: MatchCategory;
  personas: PersonaId[];
  tests: EditCheckUnitTest[];
}

export interface EditCheckTestResult {
  checkId: string;
  caseName: string;
  expectedOutcome: 'PASS' | 'FAIL';
  actualOutcome: 'PASS' | 'FAIL';
  matched: boolean;
  message: string;
}

export interface SdtmTrialDesignRow {
  dataset: 'TA' | 'TE' | 'TV' | 'TS' | 'TI';
  code: string;
  label: string;
  value: string;
  epoch?: string;
  armCd?: string;
  ruleOrTiming?: string;
  usdmNodeId: string;
  m11Section: string;
}

export interface SdtmVlmRow {
  domain: string;
  variable: string;
  whereClause: string;
  label: string;
  dataType: string;
  codelist: string;
  origin: 'CRF' | 'eDT' | 'Derived' | 'Protocol';
  sdtmTestCd: string;
  usdmNodeId: string;
  m11Section: string;
}

export interface DtaVendorRow {
  vendor: string;
  dataDomain: string;
  transferFrequency: string;
  fileFormat: string;
  sdtmTarget: string;
  reconciliationKey: string;
  usdmNodeIds: string[];
  m11Section: string;
}

export interface DmpRiskRow {
  category: 'CtQ' | 'KRI' | 'QTL';
  code: string;
  factor: string;
  threshold: string;
  monitoringOwner: PersonaId;
  mitigation: string;
  usdmNodeId: string;
  m11Section: string;
}

export interface ValidationCheckResult {
  controlId: 'SCHEMA' | 'CDISC_CT' | 'CITATIONS' | 'HUMAN_APPROVAL';
  title: string;
  status: 'PASS' | 'WARN' | 'BLOCKED';
  summary: string;
  checkedCount: number;
  passedCount: number;
  issues: Array<{
    itemRef: string;
    severity: 'ERROR' | 'WARN' | 'INFO';
    message: string;
  }>;
}

export interface StudyOutputs {
  ecrfSpec: EcrfFieldRow[];
  collationVisits: CollationVisitRow[];
  collationFormByVisit: CollationFormByVisitRow[];
  editChecks: EditCheckRow[];
  sdtmTrialDesign: SdtmTrialDesignRow[];
  sdtmVlm: SdtmVlmRow[];
  dtaVendors: DtaVendorRow[];
  dtaNarrative: string;
  dmpRisks: DmpRiskRow[];
  dmpNarrative: string;
}

export interface StudyBundle {
  protocol: UsdmStudyProtocol;
  graph: StudyKnowledgeGraph;
  matchQueue: MatchQueueItem[];
  reviews: Record<string, ReviewRecord>;
  outputs: StudyOutputs;
  validation: ValidationCheckResult[];
  summary: {
    encountersCount: number;
    activitiesCount: number;
    formsCount: number;
    editChecksCount: number;
    reusedCount: number;
    modifiedCount: number;
    newCount: number;
    acceptedCount: number;
    editedCount: number;
    rejectedCount: number;
    pendingCount: number;
    citationCoveragePct: number;
    cdiscPassPct: number;
    schemaPassPct: number;
  };
}

export interface GlobalLibraryWorkbook {
  key: 'ecrf' | 'dta' | 'editcheck' | 'dmp' | 'reportlist' | 'cdash' | 'sdtm';
  fileName: string;
  title: string;
  version: string;
  description: string;
  rowCount: number;
  columns: string[];
  rows: Array<Record<string, string | number>>;
}

export interface AmendmentChangeItem {
  id: string;
  changeType: 'ADDED' | 'MODIFIED' | 'REMOVED';
  entityType: 'Encounter / Visit' | 'Activity / Form' | 'Endpoint' | 'Eligibility';
  name: string;
  beforeValue: string;
  afterValue: string;
  impactedForms: string[];
  impactedEditChecks: string[];
  impactedSdtmDomains: string[];
  estimatedEffortHours: number;
  usdmNodeId: string;
  m11Section: string;
}

export interface AmendmentDiffReport {
  fromStudyId: string;
  toStudyId: string;
  fromVersion: string;
  toVersion: string;
  changes: AmendmentChangeItem[];
  summary: {
    addedCount: number;
    modifiedCount: number;
    removedCount: number;
    impactedFormsCount: number;
    impactedEditChecksCount: number;
    impactedSdtmCount: number;
    estimatedEffortHours: number;
    revalidationRequired: boolean;
  };
}

export interface EvaluationTestCaseResult {
  suite: 'Collation List Match' | 'Reuse Tag Agreement' | 'Schema & CDISC Pass' | 'Lineage & Diff Recall';
  testName: string;
  passed: boolean;
  metricLabel: string;
  details: string;
}

export interface EvaluationSuiteReport {
  runAt: string;
  totalTests: number;
  passedTests: number;
  passRatePct: number;
  results: EvaluationTestCaseResult[];
}
