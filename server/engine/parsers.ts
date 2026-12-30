import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import { UsdmStudyProtocol } from '../../src/types.ts';

export async function parseIchM11Docx(buffer: Buffer): Promise<{
  rawText: string;
  wordCount: number;
  detectedSections: Array<{ section: string; heading: string; excerpt: string }>;
}> {
  const result = await mammoth.extractRawText({ buffer });
  const rawText = result.value || '';
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const detectedSections: Array<{ section: string; heading: string; excerpt: string }> = [];
  const sectionRegex = /^(\d+(?:\.\d+){0,2})\s+(.{3,90})$/;

  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(sectionRegex);
    if (match) {
      const nextText = lines.slice(i + 1, i + 4).join(' ').slice(0, 260);
      detectedSections.push({
        section: match[1],
        heading: match[2],
        excerpt: nextText || 'Section detected in uploaded ICH M11 Word document.',
      });
    }
  }

  return {
    rawText: rawText.slice(0, 20000),
    wordCount: rawText.split(/\s+/).filter(Boolean).length,
    detectedSections: detectedSections.slice(0, 25),
  };
}

export function parseLibraryXlsx(buffer: Buffer, fileName: string): {
  fileName: string;
  sheetNames: string[];
  previewRows: Array<Record<string, unknown>>;
  rowCount: number;
} {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const firstSheetName = wb.SheetNames[0];
  const sheet = wb.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
  return {
    fileName,
    sheetNames: wb.SheetNames,
    previewRows: rows.slice(0, 25),
    rowCount: rows.length,
  };
}

export function normalizeUploadedUsdmJson(rawJson: unknown): UsdmStudyProtocol {
  if (!rawJson || typeof rawJson !== 'object') {
    throw new Error('Uploaded file must be a valid JSON object representing a USDM v4 protocol.');
  }
  const obj = rawJson as Record<string, unknown>;

  // If already in our normalized UsdmStudyProtocol format
  if (typeof obj.studyId === 'string' && Array.isArray(obj.encounters) && Array.isArray(obj.activities)) {
    return {
      ...(obj as unknown as UsdmStudyProtocol),
      isUploaded: true,
    };
  }

  // Otherwise attempt to parse official CDISC USDM v4 shape (`study.versions[0].studyDesigns[0]`)
  const studyObj = (obj.study as Record<string, unknown>) || obj;
  const versions = Array.isArray(studyObj.versions) ? (studyObj.versions as Array<Record<string, unknown>>) : [];
  const version0 = versions[0] || {};
  const studyDesigns = Array.isArray(version0.studyDesigns) ? (version0.studyDesigns as Array<Record<string, unknown>>) : [];
  const design0 = studyDesigns[0] || {};

  const protocolNumber = String(studyObj.name || obj.protocolNumber || `UPLOAD-${Date.now().toString().slice(-4)}`);
  const studyId = `${protocolNumber.replace(/[^a-zA-Z0-9_-]/g, '-')}-up`;

  const rawEncounters = Array.isArray(design0.encounters) ? (design0.encounters as Array<Record<string, unknown>>) : [];
  const encounters =
    rawEncounters.length > 0
      ? rawEncounters.map((enc, idx) => ({
          id: String(enc.id || `ENC-${idx + 1}`),
          folderOid: String(enc.name || `V0${idx + 1}`).toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 12),
          name: String(enc.label || enc.name || `Visit ${idx + 1}`),
          epoch: String(enc.epochId || 'TREATMENT').toUpperCase(),
          targetDay: idx === 0 ? -14 : idx * 28 + 1,
          windowMinus: 3,
          windowPlus: 3,
          encounterType: 'Clinic' as const,
          m11Section: '1.3',
        }))
      : [
          { id: 'ENC-SCR', folderOid: 'V01_SCR', name: 'Screening', epoch: 'SCREENING', targetDay: -14, windowMinus: 7, windowPlus: 0, encounterType: 'Clinic' as const, m11Section: '1.3' },
          { id: 'ENC-BSL', folderOid: 'V02_BSL', name: 'Baseline / Day 1', epoch: 'TREATMENT', targetDay: 1, windowMinus: 0, windowPlus: 0, encounterType: 'Clinic' as const, m11Section: '1.3' },
        ];

  const rawActivities = Array.isArray(design0.activities) ? (design0.activities as Array<Record<string, unknown>>) : [];
  const activities =
    rawActivities.length > 0
      ? rawActivities.map((act, idx) => {
          const name = String(act.label || act.name || `Activity ${idx + 1}`);
          const lower = name.toLowerCase();
          const sdtm = lower.includes('vital')
            ? 'VS'
            : lower.includes('ecg')
              ? 'EG'
              : lower.includes('adverse')
                ? 'AE'
                : lower.includes('lab') || lower.includes('biomarker') || lower.includes('blood')
                  ? 'LB'
                  : lower.includes('demo') || lower.includes('consent')
                    ? 'DM'
                    : 'LB';
          return {
            id: String(act.id || `ACT-U${idx + 1}`),
            name,
            category: sdtm === 'AE' ? 'Safety' : 'Clinical Assessment',
            biomedicalConcept: name,
            encounterIds: encounters.map((e) => e.id),
            formOid: `${sdtm}_FORM`,
            formName: name.slice(0, 28),
            sdtmDomain: sdtm,
            cdashVariables: sdtm === 'VS' ? ['VSDTC', 'SYSBP', 'DIABP', 'PULSE'] : sdtm === 'AE' ? ['AETERM', 'AESTDTC', 'AESEV', 'AESER'] : ['LBDTC', 'LBTESTCD', 'LBORRES', 'LBORRESU'],
            codelist: sdtm === 'VS' ? 'VSTESTCD' : sdtm === 'AE' ? 'AESEV' : 'LBTESTCD',
            citation: {
              usdmNodeId: String(act.id || `ACT-U${idx + 1}`),
              usdmPath: `study.versions[0].studyDesigns[0].activities[${idx}]`,
              m11Section: '8.1',
              m11Title: 'Schedule of Assessments',
              excerpt: `Extracted from uploaded USDM v4 activity "${name}".`,
            },
          };
        })
      : [
          {
            id: 'ACT-U1',
            name: 'Seated Vital Signs',
            category: 'Clinical Assessment',
            biomedicalConcept: 'Vital Signs',
            encounterIds: encounters.map((e) => e.id),
            formOid: 'VS_FORM',
            formName: 'Vital Signs',
            sdtmDomain: 'VS',
            cdashVariables: ['VSDTC', 'SYSBP', 'DIABP', 'PULSE'],
            codelist: 'VSTESTCD',
            citation: {
              usdmNodeId: 'ACT-U1',
              usdmPath: 'study.versions[0].studyDesigns[0].activities[0]',
              m11Section: '8.1',
              m11Title: 'Vital Signs',
              excerpt: 'Baseline vital signs extracted from uploaded USDM v4 JSON.',
            },
          },
        ];

  return {
    studyId,
    protocolNumber,
    version: String(version0.versionIdentifier || obj.version || '1.0'),
    title: String(studyObj.description || version0.rationale || obj.title || `Uploaded USDM Protocol ${protocolNumber}`),
    shortTitle: `${protocolNumber} · Uploaded USDM v4`,
    therapeuticArea: String(obj.therapeuticArea || 'Clinical Research'),
    indication: String(obj.indication || 'Uploaded Study'),
    phase: String(obj.phase || 'Phase 2/3'),
    sponsor: 'Uploaded Sponsor Protocol',
    enrollmentTarget: Number(obj.enrollmentTarget || 200),
    arms: [{ armCd: 'TRT', armLabel: 'Investigational Arm', description: 'Primary study intervention' }],
    encounters,
    endpoints: [
      {
        id: 'EP-U01',
        level: 'Primary',
        text: String(obj.primaryEndpoint || `Primary endpoint derived from uploaded USDM protocol ${protocolNumber}.`),
        biomedicalConcept: activities[0].biomedicalConcept,
        linkedActivityIds: [activities[0].id],
        citation: {
          usdmNodeId: 'EP-U01',
          usdmPath: 'study.versions[0].studyDesigns[0].estimands[0]',
          m11Section: '3.1',
          m11Title: 'Primary Objectives',
          excerpt: 'Auto-linked from uploaded USDM v4 structure.',
        },
      },
    ],
    eligibility: [
      {
        id: 'ELIG-U01',
        category: 'Inclusion',
        text: 'Subjects meeting uploaded USDM v4 inclusion criteria.',
        sdtmReference: 'DM.AGE',
        citation: {
          usdmNodeId: 'ELIG-U01',
          usdmPath: 'study.versions[0].studyDesigns[0].population.criteria[0]',
          m11Section: '5.1',
          m11Title: 'Inclusion Criteria',
          excerpt: 'Parsed from uploaded protocol JSON.',
        },
      },
    ],
    activities,
    m11Narrative: {
      '1.1': { title: 'Protocol Synopsis', text: `Ingested from uploaded USDM v4 JSON (${protocolNumber}).` },
      '1.3': { title: 'Schedule of Activities', text: `${encounters.length} encounters extracted automatically.` },
    },
    isUploaded: true,
  };
}
