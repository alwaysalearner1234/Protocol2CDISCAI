import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { SEED_STUDIES } from './server/data/studies.ts';
import { GLOBAL_LIBRARY_WORKBOOKS } from './server/data/library.ts';
import { buildMatchQueue } from './server/engine/matcher.ts';
import { buildStudyKnowledgeGraph, computeAmendmentDiff } from './server/engine/graphEngine.ts';
import {
  buildLibraryWorkbookBuffer,
  buildStudyXlsxBuffer,
  generateStudyOutputs,
  runAllEditCheckTests,
} from './server/engine/generators.ts';
import { runEvaluationSuite, runFourErrorControls } from './server/engine/validators.ts';
import { normalizeUploadedUsdmJson, parseIchM11Docx, parseLibraryXlsx } from './server/engine/parsers.ts';
import { PersonaId, ReviewDecision, ReviewRecord, StudyBundle, UsdmStudyProtocol } from './src/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Persistent local store for human review sign-off decisions
const DATA_DIR = path.resolve(__dirname, 'data');
const REVIEWS_FILE = path.join(DATA_DIR, 'reviews.json');

const studyRegistry: Record<string, UsdmStudyProtocol> = { ...SEED_STUDIES };

function loadReviewsStore(): Record<string, Record<string, ReviewRecord>> {
  try {
    if (fs.existsSync(REVIEWS_FILE)) {
      return JSON.parse(fs.readFileSync(REVIEWS_FILE, 'utf-8'));
    }
  } catch (err) {
    console.warn('Could not load persisted reviews file:', err);
  }
  return {};
}

function saveReviewsStore(store: Record<string, Record<string, ReviewRecord>>) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(REVIEWS_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Could not save persisted reviews file:', err);
  }
}

const reviewsStore: Record<string, Record<string, ReviewRecord>> = loadReviewsStore();

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function assembleStudyBundle(studyId: string): StudyBundle | null {
  const protocol = studyRegistry[studyId];
  if (!protocol) return null;

  const matchQueue = buildMatchQueue(protocol);
  const outputs = generateStudyOutputs(protocol, matchQueue);
  const graph = buildStudyKnowledgeGraph(protocol, matchQueue, outputs.editChecks);
  const reviews = reviewsStore[studyId] ?? {};
  const validation = runFourErrorControls(protocol, graph, matchQueue, outputs, reviews);

  const reusedCount = matchQueue.filter((m) => m.matchCategory === 'Reused').length;
  const modifiedCount = matchQueue.filter((m) => m.matchCategory === 'Modified').length;
  const newCount = matchQueue.filter((m) => m.matchCategory === 'New').length;

  let acceptedCount = 0;
  let editedCount = 0;
  let rejectedCount = 0;
  let pendingCount = 0;
  for (const m of matchQueue) {
    const decision = reviews[m.id]?.decision ?? 'Pending';
    if (decision === 'Accepted') acceptedCount += 1;
    else if (decision === 'Edited') editedCount += 1;
    else if (decision === 'Rejected') rejectedCount += 1;
    else pendingCount += 1;
  }

  const schemaCtrl = validation.find((v) => v.controlId === 'SCHEMA');
  const cdiscCtrl = validation.find((v) => v.controlId === 'CDISC_CT');
  const citCtrl = validation.find((v) => v.controlId === 'CITATIONS');

  return {
    protocol,
    graph,
    matchQueue,
    reviews,
    outputs,
    validation,
    summary: {
      encountersCount: protocol.encounters.length,
      activitiesCount: protocol.activities.length,
      formsCount: new Set(protocol.activities.map((a) => a.formOid)).size,
      editChecksCount: outputs.editChecks.length,
      reusedCount,
      modifiedCount,
      newCount,
      acceptedCount,
      editedCount,
      rejectedCount,
      pendingCount,
      citationCoveragePct: citCtrl && citCtrl.checkedCount > 0 ? Math.round((citCtrl.passedCount / citCtrl.checkedCount) * 100) : 100,
      cdiscPassPct: cdiscCtrl && cdiscCtrl.checkedCount > 0 ? Math.round((cdiscCtrl.passedCount / cdiscCtrl.checkedCount) * 100) : 100,
      schemaPassPct: schemaCtrl && schemaCtrl.checkedCount > 0 ? Math.round((schemaCtrl.passedCount / schemaCtrl.checkedCount) * 100) : 100,
    },
  };
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message: 'Please check your Gemini API key in Settings > Secrets and try again.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API quota reached. Please review your key quota in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: `Gemini API request failed: ${msg}`,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // 1. List studies
  app.get('/api/studies', (_req, res) => {
    const list = Object.values(studyRegistry).map((p) => ({
      studyId: p.studyId,
      protocolNumber: p.protocolNumber,
      version: p.version,
      shortTitle: p.shortTitle,
      title: p.title,
      therapeuticArea: p.therapeuticArea,
      indication: p.indication,
      phase: p.phase,
      encountersCount: p.encounters.length,
      activitiesCount: p.activities.length,
      isUploaded: Boolean(p.isUploaded),
    }));
    res.json({ studies: list });
  });

  // 2. Get full study bundle
  app.get('/api/studies/:studyId/bundle', (req, res) => {
    const bundle = assembleStudyBundle(req.params.studyId);
    if (!bundle) {
      res.status(404).json({ error: `Study "${req.params.studyId}" not found.` });
      return;
    }
    res.json(bundle);
  });

  // 3. Global Library 7 workbooks
  app.get('/api/library', (_req, res) => {
    res.json({ workbooks: GLOBAL_LIBRARY_WORKBOOKS });
  });

  // 4. Download individual Global Library .xlsx template
  app.get('/api/library/export/:workbookKey', (req, res) => {
    const wb = GLOBAL_LIBRARY_WORKBOOKS.find((w) => w.key === req.params.workbookKey);
    if (!wb) {
      res.status(404).json({ error: 'Library workbook not found.' });
      return;
    }
    const buf = buildLibraryWorkbookBuffer(wb);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${wb.fileName}"`);
    res.send(buf);
  });

  // 5. Export Study Build multi-sheet .xlsx
  app.get('/api/studies/:studyId/export/xlsx', (req, res) => {
    const bundle = assembleStudyBundle(req.params.studyId);
    if (!bundle) {
      res.status(404).json({ error: 'Study not found.' });
      return;
    }
    const buf = buildStudyXlsxBuffer(
      bundle.protocol,
      bundle.outputs,
      bundle.matchQueue,
      bundle.reviews,
      bundle.validation,
      'full'
    );
    const filename = `Protocol2CDISC_${bundle.protocol.protocolNumber}_v${bundle.protocol.version}_StudyBuild.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buf);
  });

  // 6. Export standalone Collation List .xlsx (Visits + Form_by_Visit)
  app.get('/api/studies/:studyId/export/collation', (req, res) => {
    const bundle = assembleStudyBundle(req.params.studyId);
    if (!bundle) {
      res.status(404).json({ error: 'Study not found.' });
      return;
    }
    const buf = buildStudyXlsxBuffer(
      bundle.protocol,
      bundle.outputs,
      bundle.matchQueue,
      bundle.reviews,
      bundle.validation,
      'collation'
    );
    const filename = `CollationList_${bundle.protocol.protocolNumber}_v${bundle.protocol.version}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buf);
  });

  // 7. Export JSON package
  app.get('/api/studies/:studyId/export/json', (req, res) => {
    const bundle = assembleStudyBundle(req.params.studyId);
    if (!bundle) {
      res.status(404).json({ error: 'Study not found.' });
      return;
    }
    const filename = `Protocol2CDISC_${bundle.protocol.protocolNumber}_v${bundle.protocol.version}.json`;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(JSON.stringify(bundle, null, 2));
  });

  // 8. Save human review decision (Accept / Edit / Reject)
  app.post('/api/reviews/:studyId', (req, res) => {
    const { studyId } = req.params;
    const { itemId, decision, persona, reviewerName, comment, editedSpec } = req.body as {
      itemId: string;
      decision: ReviewDecision;
      persona: PersonaId;
      reviewerName?: string;
      comment?: string;
      editedSpec?: string;
    };

    if (!studyRegistry[studyId]) {
      res.status(404).json({ error: 'Study not found.' });
      return;
    }
    if (!itemId || !['Pending', 'Accepted', 'Edited', 'Rejected'].includes(decision)) {
      res.status(400).json({ error: 'Invalid review decision payload.' });
      return;
    }

    if (!reviewsStore[studyId]) {
      reviewsStore[studyId] = {};
    }
    reviewsStore[studyId][itemId] = {
      itemId,
      decision,
      persona: persona || 'CDM',
      reviewerName: reviewerName || `${persona || 'CDM'} Reviewer`,
      comment: comment || '',
      editedSpec: editedSpec || undefined,
      updatedAt: new Date().toISOString(),
    };
    saveReviewsStore(reviewsStore);

    const updated = assembleStudyBundle(studyId);
    res.json(updated);
  });

  // 9. Bulk accept high-confidence Reused items (>= 0.85)
  app.post('/api/reviews/:studyId/bulk-accept-reused', (req, res) => {
    const { studyId } = req.params;
    const { persona } = req.body as { persona?: PersonaId };
    const bundle = assembleStudyBundle(studyId);
    if (!bundle) {
      res.status(404).json({ error: 'Study not found.' });
      return;
    }
    if (!reviewsStore[studyId]) reviewsStore[studyId] = {};
    for (const item of bundle.matchQueue) {
      if (item.matchCategory === 'Reused' && (!reviewsStore[studyId][item.id] || reviewsStore[studyId][item.id].decision === 'Pending')) {
        reviewsStore[studyId][item.id] = {
          itemId: item.id,
          decision: 'Accepted',
          persona: persona || 'CDM',
          reviewerName: `${persona || 'CDM'} Reviewer`,
          comment: `Bulk accepted — high-confidence library reuse (${item.matchScore.toFixed(2)} ≥ 0.85 proposed cut-off).`,
          updatedAt: new Date().toISOString(),
        };
      }
    }
    saveReviewsStore(reviewsStore);
    res.json(assembleStudyBundle(studyId));
  });

  // 10. Run deterministic edit check unit tests
  app.post('/api/edit-checks/:studyId/run', (req, res) => {
    const bundle = assembleStudyBundle(req.params.studyId);
    if (!bundle) {
      res.status(404).json({ error: 'Study not found.' });
      return;
    }
    const results = runAllEditCheckTests(bundle.outputs.editChecks);
    res.json({
      studyId: req.params.studyId,
      total: results.length,
      passed: results.filter((r) => r.matched).length,
      results,
    });
  });

  // 11. Amendment Diff (CARD-501 v1.0 -> v2.0)
  app.get('/api/diff', (req, res) => {
    const fromId = String(req.query.from || 'CARD-501-v1');
    const toId = String(req.query.to || 'CARD-501-v2');
    const fromProto = studyRegistry[fromId];
    const toProto = studyRegistry[toId];
    if (!fromProto || !toProto) {
      res.status(404).json({ error: 'Comparison study version not found.' });
      return;
    }
    res.json(computeAmendmentDiff(fromProto, toProto));
  });

  // 12. Deterministic What-If Simulator
  app.post('/api/what-if', (req, res) => {
    const { studyId, scenarioType, label, visitsCount } = req.body as {
      studyId: string;
      scenarioType: 'add_biomarker' | 'add_visit' | 'add_imaging_substudy' | 'remove_assessment' | 'tighten_window';
      label?: string;
      visitsCount?: number;
    };
    const bundle = assembleStudyBundle(studyId || 'CARD-501-v1');
    if (!bundle) {
      res.status(404).json({ error: 'Study not found.' });
      return;
    }
    const n = Math.max(1, Number(visitsCount || 2));
    const scenarioLabel = label?.trim() || 'Proposed Protocol Change';

    const scenarios: Record<
      string,
      {
        matchTag: 'Reused' | 'Modified' | 'New';
        impactedForms: string[];
        newEditChecks: number;
        sdtmDomains: string[];
        vendorDtaUpdate: boolean;
        effortHours: number;
        timelineDays: number;
        guidance: string;
      }
    > = {
      add_biomarker: {
        matchTag: 'New',
        impactedForms: ['LB_BIOMARKER_CUSTOM', 'SV_COLLATE'],
        newEditChecks: 2,
        sdtmDomains: ['LB', 'TV'],
        vendorDtaUpdate: true,
        effortHours: 18 + n * 2,
        timelineDays: 6,
        guidance: `Adding "${scenarioLabel}" across ${n} visit(s) introduces a custom biomarker module (<0.60 proposed match), requiring CDISC CT extension review, central lab DTA annex, and 2 range/timepoint edit checks.`,
      },
      add_visit: {
        matchTag: 'Modified',
        impactedForms: ['VS_FORM', 'LB_CHEM_FORM', 'AE_FORM', 'SV_COLLATE'],
        newEditChecks: 1,
        sdtmDomains: ['TV', 'SV', 'VS', 'LB', 'AE'],
        vendorDtaUpdate: false,
        effortHours: 8 + n * 3,
        timelineDays: 3,
        guidance: `Adding ${n} scheduled encounter(s) ("${scenarioLabel}") updates the Collation List Visits & Form_by_Visit sheets, SDTM TV domain, and visit-window edit check.`,
      },
      add_imaging_substudy: {
        matchTag: 'New',
        impactedForms: ['CV_IMAGING_FORM', 'RS_FORM'],
        newEditChecks: 3,
        sdtmDomains: ['CV', 'TU', 'TR', 'RS'],
        vendorDtaUpdate: true,
        effortHours: 32 + n * 3,
        timelineDays: 10,
        guidance: `Adding an imaging substudy ("${scenarioLabel}") triggers a new core-lab DTA, custom Value-Level Metadata (VLM), and 3 plausibility checks across ${n} visit(s).`,
      },
      remove_assessment: {
        matchTag: 'Modified',
        impactedForms: ['SV_COLLATE'],
        newEditChecks: 0,
        sdtmDomains: ['TV'],
        vendorDtaUpdate: false,
        effortHours: 5,
        timelineDays: 2,
        guidance: `Removing "${scenarioLabel}" simplifies site burden by updating Form_by_Visit mappings and retiring orphaned edit checks; requires regression check on dependent endpoints.`,
      },
      tighten_window: {
        matchTag: 'Modified',
        impactedForms: ['SV_COLLATE'],
        newEditChecks: 1,
        sdtmDomains: ['TV', 'SV'],
        vendorDtaUpdate: false,
        effortHours: 6,
        timelineDays: 2,
        guidance: `Tightening visit windows for "${scenarioLabel}" updates TVRL timing rules and may raise Monitor KRI deviation rates by ~4–8% without site notification.`,
      },
    };

    const result = scenarios[scenarioType] || scenarios.add_visit;
    res.json({
      studyId: bundle.protocol.studyId,
      scenarioLabel,
      ...result,
    });
  });

  // 13. Run automated 4-pillar Evaluation Suite
  app.post('/api/tests/run-suite', (_req, res) => {
    const report = runEvaluationSuite(studyRegistry);
    res.json(report);
  });

  // 14. Ingest uploaded USDM v4 .json / ICH M11 .docx / Global Library .xlsx
  app.post('/api/ingest/upload', async (req, res) => {
    try {
      const { fileName, fileType, contentBase64 } = req.body as {
        fileName: string;
        fileType: 'usdm_json' | 'm11_docx' | 'library_xlsx';
        contentBase64: string;
      };
      if (!fileName || !contentBase64) {
        res.status(400).json({ error: 'fileName and contentBase64 are required.' });
        return;
      }
      const buffer = Buffer.from(contentBase64, 'base64');

      if (fileType === 'usdm_json') {
        const parsedJson = JSON.parse(buffer.toString('utf-8'));
        const normalized = normalizeUploadedUsdmJson(parsedJson);
        studyRegistry[normalized.studyId] = normalized;
        const bundle = assembleStudyBundle(normalized.studyId);
        res.json({ fileType, fileName, studyId: normalized.studyId, bundle });
        return;
      }

      if (fileType === 'm11_docx') {
        const docxInfo = await parseIchM11Docx(buffer);
        res.json({ fileType, fileName, ...docxInfo });
        return;
      }

      if (fileType === 'library_xlsx') {
        const xlsxInfo = parseLibraryXlsx(buffer, fileName);
        res.json({ fileType, ...xlsxInfo });
        return;
      }

      res.status(400).json({ error: 'Unsupported fileType.' });
    } catch (err) {
      res.status(400).json({ error: `Failed to parse uploaded file: ${err instanceof Error ? err.message : String(err)}` });
    }
  });

  // 15. Gemini-powered Cited Ask AI Assistant
  app.post('/api/ask', async (req, res) => {
    const { studyId, persona, question } = req.body as {
      studyId: string;
      persona: PersonaId;
      question: string;
    };
    if (!question?.trim()) {
      res.status(400).json({ error: 'Please enter a question.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const bundle = assembleStudyBundle(studyId || 'CARD-501-v1');
    if (!bundle) {
      res.status(404).json({ error: 'Study not found.' });
      return;
    }

    const diffSummary =
      studyId.startsWith('CARD-501') && studyRegistry['CARD-501-v1'] && studyRegistry['CARD-501-v2']
        ? computeAmendmentDiff(studyRegistry['CARD-501-v1'], studyRegistry['CARD-501-v2'])
        : null;

    const contextPayload = {
      protocol: {
        studyId: bundle.protocol.studyId,
        protocolNumber: bundle.protocol.protocolNumber,
        version: bundle.protocol.version,
        title: bundle.protocol.title,
        indication: bundle.protocol.indication,
        phase: bundle.protocol.phase,
        encounters: bundle.protocol.encounters,
        endpoints: bundle.protocol.endpoints,
        eligibility: bundle.protocol.eligibility,
      },
      matchQueue: bundle.matchQueue.map((m) => ({
        id: m.id,
        activityId: m.activityId,
        itemName: m.itemName,
        matchScore: m.matchScore,
        matchCategory: m.matchCategory,
        libraryRefId: m.libraryRefId,
        sdtmDomain: m.sdtmDomain,
        usdmNodeId: m.citation.usdmNodeId,
        m11Section: m.citation.m11Section,
        rationale: m.rationale,
        reviewDecision: bundle.reviews[m.id]?.decision ?? 'Pending',
      })),
      editChecks: bundle.outputs.editChecks.map((ec) => ({
        checkId: ec.checkId,
        name: ec.name,
        expression: ec.expression,
        severity: ec.severity,
        usdmNodeId: ec.usdmNodeId,
        m11Section: ec.m11Section,
      })),
      dmpRisks: bundle.outputs.dmpRisks,
      dtaVendors: bundle.outputs.dtaVendors,
      validationControls: bundle.validation.map((v) => ({
        title: v.title,
        status: v.status,
        summary: v.summary,
      })),
      amendmentDiff: diffSummary ? diffSummary.changes.slice(0, 10) : [],
    };

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `You are Protocol2CDISC AI, a clinical data standards copilot grounded STRICTLY in the provided Study Knowledge Graph JSON for persona "${persona}".
Rules:
1. Answer concisely and accurately using ONLY the provided study context.
2. Always explicitly mention that match-score cut-offs (Reused >= 0.85, Modified 0.60-0.84, New < 0.60) are PROPOSED thresholds when referencing reuse tags.
3. Every factual claim MUST include exact USDM node IDs (e.g., EP-01, ACT-04, ACT-D04, ENC-W08) and ICH M11 sections (e.g., 3.1, 8.2, 8.5).
4. Tailor the persona_note specifically to the ${persona} CDO role.
5. Do not invent citations not present in the context.`,
        input: `Study Knowledge Graph Context:\n${JSON.stringify(contextPayload)}\n\nUser Question (${persona}): ${question}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              answer: { type: 'string', description: 'Direct, clear answer with inline USDM node IDs and ICH M11 section references.' },
              citations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    usdmNodeId: { type: 'string' },
                    m11Section: { type: 'string' },
                    reason: { type: 'string' },
                  },
                  required: ['usdmNodeId', 'm11Section', 'reason'],
                },
              },
              personaNote: { type: 'string', description: 'One short actionable takeaway for the active CDO persona.' },
              followUps: { type: 'array', items: { type: 'string' } },
            },
            required: ['answer', 'citations', 'personaNote', 'followUps'],
          },
        },
      });

      const raw = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err) {
      const mapped = extractGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 16. Gemini-powered Plain-Language DTA / DMP Narrative Drafting
  app.post('/api/ai/draft-document', async (req, res) => {
    const { studyId, docType } = req.body as { studyId: string; docType: 'DTA' | 'DMP' };
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    const bundle = assembleStudyBundle(studyId || 'CARD-501-v1');
    if (!bundle) {
      res.status(404).json({ error: 'Study not found.' });
      return;
    }

    const sourceData =
      docType === 'DTA'
        ? { vendors: bundle.outputs.dtaVendors, endpoints: bundle.protocol.endpoints }
        : { risks: bundle.outputs.dmpRisks, encounters: bundle.protocol.encounters, validation: bundle.validation };

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a senior Clinical Data Management writer. Draft crisp, plain-language regulatory text citing exact USDM node IDs and ICH M11 section numbers. Output 2-3 short readable paragraphs with zero markdown bloat.',
        input: `Draft an executive plain-language ${docType === 'DTA' ? 'Data Transfer Agreement (DTA) summary covering external vendor transfer rules, reconciliation keys, and security' : 'Data Management Plan (DMP) summary covering ICH E6(R3) CtQ factors, KRIs, QTLs, and human approval governance'} for ${bundle.protocol.protocolNumber} v${bundle.protocol.version} (${bundle.protocol.indication}).\n\nContext:\n${JSON.stringify(sourceData)}`,
      });
      res.json({
        docType,
        narrative: interaction.output_text?.trim() || '',
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const mapped = extractGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 17. Gemini-powered Draft Spec for New / Modified items
  app.post('/api/ai/draft-new-item', async (req, res) => {
    const { studyId, itemId } = req.body as { studyId: string; itemId: string };
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }
    const bundle = assembleStudyBundle(studyId || 'DIAB-401');
    if (!bundle) {
      res.status(404).json({ error: 'Study not found.' });
      return;
    }
    const item = bundle.matchQueue.find((m) => m.id === itemId);
    if (!item) {
      res.status(404).json({ error: 'Match queue item not found.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a CDISC Standards Architect (CDASHIG v2.2 / SDTMIG v3.4). Provide concise, actionable mapping recommendations citing the USDM node ID and ICH M11 section.',
        input: `Explain why "${item.itemName}" (${item.matchCategory}, proposed score ${item.matchScore}) requires review, propose CDASH/SDTM variables and controlled terminology handling, and suggest 1 deterministic edit check.\n\nItem:\n${JSON.stringify(item)}`,
      });
      res.json({
        itemId,
        draftSpec: interaction.output_text?.trim() || '',
      });
    } catch (err) {
      const mapped = extractGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Serve Vite in dev or static dist in production
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Protocol2CDISC AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
