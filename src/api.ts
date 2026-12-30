import {
  AmendmentDiffReport,
  EditCheckTestResult,
  EvaluationSuiteReport,
  GlobalLibraryWorkbook,
  PersonaId,
  ReviewDecision,
  StudyBundle,
} from './types';

export interface StudyListItem {
  studyId: string;
  protocolNumber: string;
  version: string;
  shortTitle: string;
  title: string;
  therapeuticArea: string;
  indication: string;
  phase: string;
  encountersCount: number;
  activitiesCount: number;
  isUploaded: boolean;
}

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export async function fetchStudies(): Promise<StudyListItem[]> {
  const res = await fetch('/api/studies');
  const data = await handleJson<{ studies: StudyListItem[] }>(res);
  return data.studies;
}

export async function fetchStudyBundle(studyId: string): Promise<StudyBundle> {
  const res = await fetch(`/api/studies/${encodeURIComponent(studyId)}/bundle`);
  return handleJson<StudyBundle>(res);
}

export async function fetchGlobalLibrary(): Promise<GlobalLibraryWorkbook[]> {
  const res = await fetch('/api/library');
  const data = await handleJson<{ workbooks: GlobalLibraryWorkbook[] }>(res);
  return data.workbooks;
}

export async function submitReviewDecision(
  studyId: string,
  payload: {
    itemId: string;
    decision: ReviewDecision;
    persona: PersonaId;
    reviewerName?: string;
    comment?: string;
    editedSpec?: string;
  }
): Promise<StudyBundle> {
  const res = await fetch(`/api/reviews/${encodeURIComponent(studyId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson<StudyBundle>(res);
}

export async function bulkAcceptReused(studyId: string, persona: PersonaId): Promise<StudyBundle> {
  const res = await fetch(`/api/reviews/${encodeURIComponent(studyId)}/bulk-accept-reused`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ persona }),
  });
  return handleJson<StudyBundle>(res);
}

export async function runEditCheckTests(studyId: string): Promise<{
  studyId: string;
  total: number;
  passed: number;
  results: EditCheckTestResult[];
}> {
  const res = await fetch(`/api/edit-checks/${encodeURIComponent(studyId)}/run`, {
    method: 'POST',
  });
  return handleJson(res);
}

export async function fetchAmendmentDiff(fromId = 'CARD-501-v1', toId = 'CARD-501-v2'): Promise<AmendmentDiffReport> {
  const res = await fetch(`/api/diff?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}`);
  return handleJson<AmendmentDiffReport>(res);
}

export async function runWhatIfSimulation(payload: {
  studyId: string;
  scenarioType: 'add_biomarker' | 'add_visit' | 'add_imaging_substudy' | 'remove_assessment' | 'tighten_window';
  label: string;
  visitsCount: number;
}): Promise<{
  studyId: string;
  scenarioLabel: string;
  matchTag: 'Reused' | 'Modified' | 'New';
  impactedForms: string[];
  newEditChecks: number;
  sdtmDomains: string[];
  vendorDtaUpdate: boolean;
  effortHours: number;
  timelineDays: number;
  guidance: string;
}> {
  const res = await fetch('/api/what-if', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function runEvaluationSuite(): Promise<EvaluationSuiteReport> {
  const res = await fetch('/api/tests/run-suite', { method: 'POST' });
  return handleJson<EvaluationSuiteReport>(res);
}

export async function uploadProtocolAsset(payload: {
  fileName: string;
  fileType: 'usdm_json' | 'm11_docx' | 'library_xlsx';
  contentBase64: string;
}): Promise<Record<string, unknown>> {
  const res = await fetch('/api/ingest/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson<Record<string, unknown>>(res);
}

export interface AskAiResponse {
  answer: string;
  citations: Array<{ usdmNodeId: string; m11Section: string; reason: string }>;
  personaNote: string;
  followUps: string[];
}

export async function askKnowledgeGraphAi(payload: {
  studyId: string;
  persona: PersonaId;
  question: string;
}): Promise<AskAiResponse> {
  const res = await fetch('/api/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson<AskAiResponse>(res);
}

export async function draftAiDocument(payload: {
  studyId: string;
  docType: 'DTA' | 'DMP';
}): Promise<{ docType: 'DTA' | 'DMP'; narrative: string; generatedAt: string }> {
  const res = await fetch('/api/ai/draft-document', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function draftAiNewItemSpec(payload: {
  studyId: string;
  itemId: string;
}): Promise<{ itemId: string; draftSpec: string }> {
  const res = await fetch('/api/ai/draft-new-item', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export function triggerFileDownload(url: string) {
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
