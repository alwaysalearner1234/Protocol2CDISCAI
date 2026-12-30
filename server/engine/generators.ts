import * as XLSX from 'xlsx';
import {
  CollationFormByVisitRow,
  CollationVisitRow,
  DmpRiskRow,
  DtaVendorRow,
  EcrfFieldRow,
  EditCheckRow,
  EditCheckTestResult,
  GlobalLibraryWorkbook,
  MatchQueueItem,
  ReviewRecord,
  SdtmTrialDesignRow,
  SdtmVlmRow,
  StudyOutputs,
  UsdmStudyProtocol,
  ValidationCheckResult,
} from '../../src/types.ts';

function inferDataType(variable: string): EcrfFieldRow['dataType'] {
  if (variable.endsWith('DTC') || variable.endsWith('DT')) return 'Date';
  if (['AGE', 'SYSBP', 'DIABP', 'PULSE', 'LBTPTNUM'].includes(variable)) return 'Integer';
  if (['WEIGHT', 'EXDOSE', 'LBORRES', 'EGORRES', 'MBORRES', 'CVORRES', 'TEMP'].includes(variable)) return 'Float';
  if (['SEX', 'RACE', 'ETHNIC', 'AESEV', 'AESER', 'AEREL', 'LBFAST', 'LBTESTCD', 'EGTESTCD', 'VSTESTCD', 'VSPOS', 'DOSU', 'EXDOSU', 'LBCAT'].includes(variable)) {
    return 'Codelist';
  }
  return 'Text';
}

function humanizeVariable(variable: string): string {
  const map: Record<string, string> = {
    BRTHDTC: 'Date of Birth',
    AGE: 'Age at Screening (Years)',
    SEX: 'Biological Sex',
    RACE: 'Race',
    ETHNIC: 'Ethnicity',
    VSDTC: 'Vital Signs Collection Date',
    SYSBP: 'Seated Systolic BP (mmHg)',
    DIABP: 'Seated Diastolic BP (mmHg)',
    PULSE: 'Pulse Rate (bpm)',
    WEIGHT: 'Body Weight (kg)',
    TEMP: 'Axillary Temperature (°C)',
    VSPOS: 'Body Position',
    LBDTC: 'Specimen Collection Date',
    LBTESTCD: 'Lab Test Code',
    LBORRES: 'Original Lab Result',
    LBORRESU: 'Result Unit',
    LBCAT: 'Lab Category',
    LBFAST: 'Fasting Indicator (Y/N)',
    LBTPTNUM: 'Nominal Timepoint (min)',
    LBTPT: 'Timepoint Label',
    EGDTC: 'ECG Recording Date',
    EGTESTCD: 'ECG Parameter Code',
    EGORRES: 'ECG Measurement Value',
    EGORRESU: 'ECG Unit (msec/bpm)',
    AETERM: 'Reported Adverse Event Term',
    AESTDTC: 'AE Start Date',
    AEENDTC: 'AE End Date',
    AESEV: 'Severity / Intensity',
    AESER: 'Serious AE Flag (Y/N)',
    AEREL: 'Causality Relationship',
    QSDTC: 'Questionnaire Completion Date',
    QSCAT: 'Instrument Category',
    QSTESTCD: 'Item / Score Code',
    QSORRES: 'Participant Response Score',
    EXTRT: 'Study Treatment Name',
    EXDOSE: 'Dose Administered',
    EXDOSU: 'Dose Unit',
    EXSTDTC: 'Dosing Start Date',
    EXENDTC: 'Dosing End Date',
    RSDTC: 'Scan Assessment Date',
    RSTESTCD: 'Response Criterion Code',
    RSORRES: 'Overall Tumor Response',
    RSEVAL: 'Evaluator (BICR / Site)',
    MBDTC: 'Smear Collection Date',
    MBTESTCD: 'Microbiology Test Code',
    MBORRES: 'Parasite Density',
    MBORRESU: 'Density Unit (/µL)',
    MBSPEC: 'Specimen Type',
    CVDTC: 'Echo Acquisition Date',
    CVTESTCD: 'Cardiac Imaging Parameter',
    CVORRES: 'GLS Strain / LVEF Result',
    CVORRESU: 'Imaging Unit (%)',
    CVMETHOD: 'Acquisition Method',
  };
  return map[variable] ?? variable;
}

export function generateEcrfSpec(protocol: UsdmStudyProtocol, matchQueue: MatchQueueItem[]): EcrfFieldRow[] {
  const matchMap = new Map(matchQueue.map((m) => [m.activityId, m]));
  const rows: EcrfFieldRow[] = [];

  for (const act of protocol.activities) {
    const match = matchMap.get(act.id);
    for (const variable of act.cdashVariables) {
      rows.push({
        formOid: act.formOid,
        formName: act.formName,
        fieldOid: `${act.formOid}.${variable}`,
        fieldLabel: humanizeVariable(variable),
        dataType: inferDataType(variable),
        mandatory: variable.endsWith('ENDTC') || variable === 'RSEVAL' ? 'No' : 'Yes',
        cdashVariable: variable,
        sdtmDomain: act.sdtmDomain,
        sdtmVariable: variable,
        codelist: act.codelist ?? 'ISO 8601',
        matchCategory: match?.matchCategory ?? 'Reused',
        matchScore: match?.matchScore ?? 0.9,
        usdmNodeId: act.citation.usdmNodeId,
        m11Section: act.citation.m11Section,
        activityId: act.id,
      });
    }
  }

  return rows;
}

export function generateCollationList(protocol: UsdmStudyProtocol): {
  visits: CollationVisitRow[];
  formByVisit: CollationFormByVisitRow[];
} {
  const visits: CollationVisitRow[] = protocol.encounters.map((enc) => ({
    studyId: protocol.protocolNumber,
    folderOid: enc.folderOid,
    visitName: enc.name,
    epoch: enc.epoch,
    targetDay: enc.targetDay,
    windowMinus: enc.windowMinus,
    windowPlus: enc.windowPlus,
    encounterType: enc.encounterType,
    repeating: enc.repeating ? 'Y' : 'N',
    usdmEncounterId: enc.id,
    m11Section: enc.m11Section,
  }));

  const formByVisit: CollationFormByVisitRow[] = [];
  for (const enc of protocol.encounters) {
    for (const act of protocol.activities) {
      if (act.encounterIds.includes(enc.id)) {
        formByVisit.push({
          studyId: protocol.protocolNumber,
          folderOid: enc.folderOid,
          visitName: enc.name,
          targetDay: enc.targetDay,
          formOid: act.formOid,
          formName: act.formName,
          sdtmDomain: act.sdtmDomain,
          required: enc.encounterType === 'Phone' && act.sdtmDomain !== 'AE' ? 'N' : 'Y',
          activityId: act.id,
          usdmNodeId: act.citation.usdmNodeId,
        });
      }
    }
  }

  return { visits, formByVisit };
}

export function generateEditChecks(protocol: UsdmStudyProtocol, matchQueue: MatchQueueItem[]): EditCheckRow[] {
  const matchMap = new Map(matchQueue.map((m) => [m.activityId, m]));
  const checks: EditCheckRow[] = [];

  for (const act of protocol.activities) {
    const match = matchMap.get(act.id);
    const baseMeta = {
      formOid: act.formOid,
      sdtmDomain: act.sdtmDomain,
      usdmNodeId: act.citation.usdmNodeId,
      m11Section: act.citation.m11Section,
      activityId: act.id,
      matchCategory: match?.matchCategory ?? 'Reused',
    };

    if (act.sdtmDomain === 'DM') {
      checks.push({
        checkId: `EC-DM-01`,
        name: 'Adult Eligibility Age Verification',
        targetField: 'AGE',
        severity: 'Error',
        expression: 'AGE >= 18',
        queryText: 'Participant age at Screening must be ≥ 18 years per protocol inclusion criteria.',
        personas: ['CDM', 'Medical', 'Monitor'],
        ...baseMeta,
        tests: [
          { caseName: 'Valid adult subject (45y)', inputPayload: { AGE: 45 }, expectedOutcome: 'PASS', rationale: 'Meets inclusion threshold' },
          { caseName: 'Underage subject (16y)', inputPayload: { AGE: 16 }, expectedOutcome: 'FAIL', rationale: 'Triggers eligibility query' },
        ],
      });
    } else if (act.sdtmDomain === 'VS') {
      checks.push({
        checkId: `EC-VS-01`,
        name: 'Systolic vs. Diastolic BP Order',
        targetField: 'SYSBP / DIABP',
        severity: 'Error',
        expression: 'SYSBP > DIABP',
        queryText: 'Seated systolic blood pressure must be strictly greater than diastolic blood pressure.',
        personas: ['CDM', 'Monitor'],
        ...baseMeta,
        tests: [
          { caseName: 'Normal reading (124/78)', inputPayload: { SYSBP: 124, DIABP: 78 }, expectedOutcome: 'PASS', rationale: 'Physiologically valid' },
          { caseName: 'Inverted entry (76/122)', inputPayload: { SYSBP: 76, DIABP: 122 }, expectedOutcome: 'FAIL', rationale: 'Data entry transposition caught' },
        ],
      });
      checks.push({
        checkId: `EC-VS-02`,
        name: 'Systolic BP Plausibility Window',
        targetField: 'SYSBP',
        severity: 'Warning',
        expression: 'SYSBP >= 60 && SYSBP <= 260',
        queryText: 'Systolic BP outside 60–260 mmHg plausibility range; confirm measurement and source.',
        personas: ['CDM', 'Medical'],
        ...baseMeta,
        tests: [
          { caseName: 'Elevated hypertensive (158)', inputPayload: { SYSBP: 158 }, expectedOutcome: 'PASS', rationale: 'Inside clinical range' },
          { caseName: 'Extreme typo (320)', inputPayload: { SYSBP: 320 }, expectedOutcome: 'FAIL', rationale: 'Flags site confirmation' },
        ],
      });
    } else if (act.sdtmDomain === 'EG') {
      checks.push({
        checkId: `EC-EG-01`,
        name: 'QTcF Cardiac Safety Alert',
        targetField: 'EGORRES (QTCF)',
        severity: 'Error',
        expression: 'QTCF <= 500',
        queryText: 'QTcF exceeds 500 msec safety threshold; trigger Medical Monitor escalation.',
        personas: ['Medical', 'Monitor', 'CDM'],
        ...baseMeta,
        tests: [
          { caseName: 'Normal QTcF (418 msec)', inputPayload: { QTCF: 418 }, expectedOutcome: 'PASS', rationale: 'Below safety alert cutoff' },
          { caseName: 'Prolonged QTcF (516 msec)', inputPayload: { QTCF: 516 }, expectedOutcome: 'FAIL', rationale: 'Triggers urgent safety query' },
        ],
      });
    } else if (act.sdtmDomain === 'AE') {
      checks.push({
        checkId: `EC-AE-01`,
        name: 'AE Start Date vs. Informed Consent',
        targetField: 'AESTDTC',
        severity: 'Error',
        expression: 'AESTDTC >= RFICDT',
        queryText: 'Adverse event start date cannot precede written informed consent date.',
        personas: ['CDM', 'Medical', 'Monitor'],
        ...baseMeta,
        tests: [
          { caseName: 'Post-consent AE', inputPayload: { AESTDTC: '2026-06-14', RFICDT: '2026-06-01' }, expectedOutcome: 'PASS', rationale: 'Valid onset chronology' },
          { caseName: 'Pre-consent AE date', inputPayload: { AESTDTC: '2026-05-20', RFICDT: '2026-06-01' }, expectedOutcome: 'FAIL', rationale: 'Chronology conflict detected' },
        ],
      });
    } else if (act.formOid === 'LB_MMTT_CPEP_FORM') {
      checks.push({
        checkId: `EC-LB-CPEP-01`,
        name: 'MMTT C-Peptide Serial Timepoint Range',
        targetField: 'LBTPTNUM',
        severity: 'Error',
        expression: 'LBTPTNUM >= 0 && LBTPTNUM <= 120 && LBORRES >= 0',
        queryText: 'MMTT C-peptide kinetic draw must fall within 0–120 min and return a non-negative concentration.',
        personas: ['CDM', 'Stats', 'Medical'],
        ...baseMeta,
        tests: [
          { caseName: '60-min positive peak', inputPayload: { LBTPTNUM: 60, LBORRES: 1.42 }, expectedOutcome: 'PASS', rationale: 'Valid serial kinetic sample' },
          { caseName: 'Out-of-window timepoint (180m)', inputPayload: { LBTPTNUM: 180, LBORRES: 0.9 }, expectedOutcome: 'FAIL', rationale: 'Exceeds protocol 2-hour AUC window' },
        ],
      });
    } else if (act.formOid === 'CV_ECHO_GLS_FORM') {
      checks.push({
        checkId: `EC-CV-GLS-01`,
        name: 'Echo GLS Strain Range Check',
        targetField: 'CVORRES',
        severity: 'Warning',
        expression: 'CVORRES >= -35 && CVORRES <= 5',
        queryText: 'Myocardial GLS strain (%) outside expected physiological range (−35% to +5%); confirm core lab read.',
        personas: ['Medical', 'Stats', 'CDM'],
        ...baseMeta,
        tests: [
          { caseName: 'Normal GLS (-19.4%)', inputPayload: { CVORRES: -19.4 }, expectedOutcome: 'PASS', rationale: 'Within physiological bounds' },
          { caseName: 'Sign-flip typo (19.4%)', inputPayload: { CVORRES: 19.4 }, expectedOutcome: 'FAIL', rationale: 'Catches missing negative sign' },
        ],
      });
    } else if (act.sdtmDomain === 'LB') {
      checks.push({
        checkId: `EC-${act.formOid.replace('_FORM', '')}-01`,
        name: `${act.formName} Non-Negative Result`,
        targetField: 'LBORRES',
        severity: 'Warning',
        expression: 'LBORRES >= 0',
        queryText: `${act.formName} quantitative result must be numeric and non-negative.`,
        personas: ['CDM', 'Stats'],
        ...baseMeta,
        tests: [
          { caseName: 'Valid positive value (420)', inputPayload: { LBORRES: 420 }, expectedOutcome: 'PASS', rationale: 'Valid numeric concentration' },
          { caseName: 'Negative value (-12)', inputPayload: { LBORRES: -12 }, expectedOutcome: 'FAIL', rationale: 'Invalid negative lab output' },
        ],
      });
    } else if (act.sdtmDomain === 'EX') {
      checks.push({
        checkId: `EC-EX-01`,
        name: 'Positive Study Drug Dose Check',
        targetField: 'EXDOSE',
        severity: 'Error',
        expression: 'EXDOSE > 0',
        queryText: 'Administered study intervention dose must be greater than zero.',
        personas: ['CDM', 'Monitor'],
        ...baseMeta,
        tests: [
          { caseName: 'Standard dose (40 mg)', inputPayload: { EXDOSE: 40 }, expectedOutcome: 'PASS', rationale: 'Matches protocol dose level' },
          { caseName: 'Zero dose entry (0 mg)', inputPayload: { EXDOSE: 0 }, expectedOutcome: 'FAIL', rationale: 'Must use missed-dose indicator' },
        ],
      });
    } else if (act.sdtmDomain === 'MB') {
      checks.push({
        checkId: `EC-MB-01`,
        name: 'Parasitemia Density Non-Negative',
        targetField: 'MBORRES',
        severity: 'Error',
        expression: 'MBORRES >= 0',
        queryText: 'Microscopy asexual parasite density cannot be negative.',
        personas: ['CDM', 'Medical', 'Stats'],
        ...baseMeta,
        tests: [
          { caseName: 'Baseline count (14,200/µL)', inputPayload: { MBORRES: 14200 }, expectedOutcome: 'PASS', rationale: 'Within inclusion density range' },
          { caseName: 'Negative smear (-50)', inputPayload: { MBORRES: -50 }, expectedOutcome: 'FAIL', rationale: 'Impossible negative count' },
        ],
      });
    } else if (act.sdtmDomain === 'QS') {
      checks.push({
        checkId: `EC-QS-01`,
        name: 'KCCQ Symptom Score Bounds (0–100)',
        targetField: 'QSORRES',
        severity: 'Error',
        expression: 'QSORRES >= 0 && QSORRES <= 100',
        queryText: 'Transformed KCCQ Total Symptom Score must be between 0 and 100.',
        personas: ['Stats', 'CDM'],
        ...baseMeta,
        tests: [
          { caseName: 'Valid score (68.5)', inputPayload: { QSORRES: 68.5 }, expectedOutcome: 'PASS', rationale: 'Valid normalized score' },
          { caseName: 'Out-of-bounds score (112)', inputPayload: { QSORRES: 112 }, expectedOutcome: 'FAIL', rationale: 'Exceeds instrument scale' },
        ],
      });
    } else if (act.sdtmDomain === 'RS') {
      checks.push({
        checkId: `EC-RS-01`,
        name: 'RECIST 1.1 Valid Response Code',
        targetField: 'RSORRES',
        severity: 'Error',
        expression: 'RSORRES IN (CR, PR, SD, PD, NE)',
        queryText: 'Overall response must conform to CDISC RECIST 1.1 codelist (CR, PR, SD, PD, NE).',
        personas: ['Stats', 'Medical', 'CDM'],
        ...baseMeta,
        tests: [
          { caseName: 'Partial Response (PR)', inputPayload: { RSORRES: 'PR' }, expectedOutcome: 'PASS', rationale: 'Valid RECIST code' },
          { caseName: 'Free text ("IMPROVED")', inputPayload: { RSORRES: 'IMPROVED' }, expectedOutcome: 'FAIL', rationale: 'Non-codelist term blocked' },
        ],
      });
    }
  }

  return checks;
}

export function evaluateEditCheckPayload(
  check: EditCheckRow,
  payload: Record<string, string | number | null>
): { outcome: 'PASS' | 'FAIL'; message: string } {
  const num = (k: string) => (payload[k] === null || payload[k] === undefined ? NaN : Number(payload[k]));

  switch (check.checkId) {
    case 'EC-DM-01': {
      const ok = num('AGE') >= 18;
      return { outcome: ok ? 'PASS' : 'FAIL', message: ok ? 'AGE meets ≥ 18 inclusion rule' : `AGE=${payload.AGE} fails ≥ 18` };
    }
    case 'EC-VS-01': {
      const ok = num('SYSBP') > num('DIABP');
      return {
        outcome: ok ? 'PASS' : 'FAIL',
        message: ok ? `SYSBP (${payload.SYSBP}) > DIABP (${payload.DIABP})` : `SYSBP (${payload.SYSBP}) ≤ DIABP (${payload.DIABP})`,
      };
    }
    case 'EC-VS-02': {
      const ok = num('SYSBP') >= 60 && num('SYSBP') <= 260;
      return { outcome: ok ? 'PASS' : 'FAIL', message: ok ? 'SYSBP within 60–260 mmHg' : `SYSBP=${payload.SYSBP} out of range` };
    }
    case 'EC-EG-01': {
      const ok = num('QTCF') <= 500;
      return { outcome: ok ? 'PASS' : 'FAIL', message: ok ? 'QTcF ≤ 500 msec' : `QTcF=${payload.QTCF} exceeds 500 msec alert` };
    }
    case 'EC-AE-01': {
      const ae = String(payload.AESTDTC ?? '');
      const ic = String(payload.RFICDT ?? '');
      const ok = ae.length > 0 && ic.length > 0 && ae >= ic;
      return { outcome: ok ? 'PASS' : 'FAIL', message: ok ? `${ae} ≥ ${ic}` : `AESTDTC (${ae}) precedes RFICDT (${ic})` };
    }
    case 'EC-LB-CPEP-01': {
      const tpt = num('LBTPTNUM');
      const res = num('LBORRES');
      const ok = tpt >= 0 && tpt <= 120 && res >= 0;
      return { outcome: ok ? 'PASS' : 'FAIL', message: ok ? 'Valid MMTT timepoint & result' : `LBTPTNUM=${tpt} or LBORRES=${res} invalid` };
    }
    case 'EC-CV-GLS-01': {
      const ok = num('CVORRES') >= -35 && num('CVORRES') <= 5;
      return { outcome: ok ? 'PASS' : 'FAIL', message: ok ? 'GLS strain within −35% to +5%' : `CVORRES=${payload.CVORRES}% unexpected` };
    }
    case 'EC-EX-01': {
      const ok = num('EXDOSE') > 0;
      return { outcome: ok ? 'PASS' : 'FAIL', message: ok ? 'Positive dose verified' : `EXDOSE=${payload.EXDOSE} must be > 0` };
    }
    case 'EC-MB-01': {
      const ok = num('MBORRES') >= 0;
      return { outcome: ok ? 'PASS' : 'FAIL', message: ok ? 'Non-negative parasite density' : `MBORRES=${payload.MBORRES} invalid` };
    }
    case 'EC-QS-01': {
      const ok = num('QSORRES') >= 0 && num('QSORRES') <= 100;
      return { outcome: ok ? 'PASS' : 'FAIL', message: ok ? 'KCCQ score inside 0–100' : `QSORRES=${payload.QSORRES} out of scale` };
    }
    case 'EC-RS-01': {
      const valid = ['CR', 'PR', 'SD', 'PD', 'NE'];
      const val = String(payload.RSORRES ?? '').toUpperCase();
      const ok = valid.includes(val);
      return { outcome: ok ? 'PASS' : 'FAIL', message: ok ? `Valid RECIST code ${val}` : `"${val}" not in RECIST codelist` };
    }
    default: {
      const ok = num('LBORRES') >= 0;
      return { outcome: ok ? 'PASS' : 'FAIL', message: ok ? 'LBORRES ≥ 0' : `LBORRES=${payload.LBORRES} invalid` };
    }
  }
}

export function runAllEditCheckTests(checks: EditCheckRow[]): EditCheckTestResult[] {
  const results: EditCheckTestResult[] = [];
  for (const check of checks) {
    for (const tc of check.tests) {
      const actual = evaluateEditCheckPayload(check, tc.inputPayload);
      results.push({
        checkId: check.checkId,
        caseName: tc.caseName,
        expectedOutcome: tc.expectedOutcome,
        actualOutcome: actual.outcome,
        matched: actual.outcome === tc.expectedOutcome,
        message: actual.message,
      });
    }
  }
  return results;
}

export function generateSdtmMetadata(protocol: UsdmStudyProtocol): {
  trialDesign: SdtmTrialDesignRow[];
  vlm: SdtmVlmRow[];
} {
  const trialDesign: SdtmTrialDesignRow[] = [
    { dataset: 'TS', code: 'STUDYID', label: 'Study Identifier', value: protocol.protocolNumber, usdmNodeId: 'USDM-ROOT', m11Section: '1.1' },
    { dataset: 'TS', code: 'TITLE', label: 'Trial Title', value: protocol.title, usdmNodeId: 'USDM-ROOT', m11Section: '1.1' },
    { dataset: 'TS', code: 'TPHASE', label: 'Trial Phase Classification', value: protocol.phase, usdmNodeId: 'USDM-ROOT', m11Section: '1.1' },
    { dataset: 'TS', code: 'INDIC', label: 'Trial Disease/Condition Indication', value: protocol.indication, usdmNodeId: 'USDM-ROOT', m11Section: '1.1' },
    { dataset: 'TS', code: 'PLANSUB', label: 'Planned Number of Subjects', value: String(protocol.enrollmentTarget), usdmNodeId: 'USDM-ROOT', m11Section: '1.1' },
    ...protocol.arms.map((arm) => ({
      dataset: 'TA' as const,
      code: arm.armCd,
      label: arm.armLabel,
      value: arm.description,
      armCd: arm.armCd,
      epoch: 'TREATMENT',
      usdmNodeId: `ARM-${arm.armCd}`,
      m11Section: '6.2',
    })),
    ...protocol.encounters.map((enc) => ({
      dataset: 'TV' as const,
      code: enc.folderOid,
      label: enc.name,
      value: `Day ${enc.targetDay}`,
      epoch: enc.epoch,
      ruleOrTiming: `Window −${enc.windowMinus}/+${enc.windowPlus}d (${enc.encounterType})`,
      usdmNodeId: enc.id,
      m11Section: enc.m11Section,
    })),
    ...protocol.eligibility.map((elig) => ({
      dataset: 'TI' as const,
      code: elig.id,
      label: elig.category,
      value: elig.text,
      ruleOrTiming: elig.sdtmReference,
      usdmNodeId: elig.id,
      m11Section: elig.citation.m11Section,
    })),
  ];

  const vlm: SdtmVlmRow[] = [];
  for (const act of protocol.activities) {
    const primaryTest =
      act.formOid === 'LB_MMTT_CPEP_FORM'
        ? { testCd: 'CPEP_STIM', label: 'Stimulated C-Peptide (MMTT 0–120m)', origin: 'eDT' as const }
        : act.formOid === 'CV_ECHO_GLS_FORM'
          ? { testCd: 'GLS_STRAIN', label: 'Global Longitudinal Strain (%)', origin: 'eDT' as const }
          : act.formOid === 'LB_CARD_FORM'
            ? { testCd: 'NTPROBNP', label: 'NT-proBNP Concentration (pg/mL)', origin: 'eDT' as const }
            : act.formOid === 'LB_GLYC_FORM'
              ? { testCd: 'HBA1C', label: 'Hemoglobin A1c (%)', origin: 'eDT' as const }
              : act.formOid === 'LB_PSA_FORM'
                ? { testCd: 'PSA', label: 'Prostate Specific Antigen (ng/mL)', origin: 'eDT' as const }
                : act.sdtmDomain === 'VS'
                  ? { testCd: 'SYSBP', label: 'Systolic Blood Pressure (mmHg)', origin: 'CRF' as const }
                  : act.sdtmDomain === 'EG'
                    ? { testCd: 'QTCF', label: 'QTcF Interval (msec)', origin: 'eDT' as const }
                    : act.sdtmDomain === 'MB'
                      ? { testCd: 'PFPARAS', label: 'P. falciparum Asexual Density (/µL)', origin: 'eDT' as const }
                      : act.sdtmDomain === 'RS'
                        ? { testCd: 'OVRLRESP', label: 'RECIST 1.1 Overall Response', origin: 'eDT' as const }
                        : { testCd: act.sdtmDomain + 'ORRES', label: act.formName, origin: 'CRF' as const };

    vlm.push({
      domain: act.sdtmDomain,
      variable: `${act.sdtmDomain}ORRES`,
      whereClause: `${act.sdtmDomain}TESTCD EQ '${primaryTest.testCd}'`,
      label: primaryTest.label,
      dataType: act.sdtmDomain === 'RS' || act.sdtmDomain === 'AE' ? 'text' : 'float',
      codelist: act.codelist ?? 'Standard',
      origin: primaryTest.origin,
      sdtmTestCd: primaryTest.testCd,
      usdmNodeId: act.citation.usdmNodeId,
      m11Section: act.citation.m11Section,
    });
  }

  return { trialDesign, vlm };
}

export function generateDtaAndDmp(protocol: UsdmStudyProtocol): {
  dtaVendors: DtaVendorRow[];
  dtaNarrative: string;
  dmpRisks: DmpRiskRow[];
  dmpNarrative: string;
} {
  const vendorMap = new Map<string, { domains: Set<string>; nodes: Set<string>; m11: string }>();
  for (const act of protocol.activities) {
    if (!act.vendor) continue;
    const entry = vendorMap.get(act.vendor) ?? { domains: new Set(), nodes: new Set(), m11: act.citation.m11Section };
    entry.domains.add(act.sdtmDomain);
    entry.nodes.add(act.citation.usdmNodeId);
    vendorMap.set(act.vendor, entry);
  }

  const dtaVendors: DtaVendorRow[] = Array.from(vendorMap.entries()).map(([vendor, info]) => ({
    vendor,
    dataDomain: Array.from(info.domains).join(', '),
    transferFrequency: vendor.includes('ePRO') ? 'Daily' : vendor.includes('Imaging') ? 'Monthly' : 'Weekly',
    fileFormat: vendor.includes('Lab') ? 'CDISC ODM XML / CSV UTF-8' : vendor.includes('ePRO') ? 'JSON / CSV UTF-8' : 'CSV UTF-8 (SHA-256)',
    sdtmTarget: Array.from(info.domains).join(', '),
    reconciliationKey: `STUDYID + SUBJID + VISIT + ${Array.from(info.domains)[0]}DTC`,
    usdmNodeIds: Array.from(info.nodes),
    m11Section: info.m11,
  }));

  const primaryEp = protocol.endpoints[0];
  const dmpRisks: DmpRiskRow[] = [
    {
      category: 'CtQ',
      code: 'CTQ-01',
      factor: `Primary endpoint completeness (${primaryEp?.biomedicalConcept ?? 'Key Efficacy'})`,
      threshold: '≥ 95% evaluable subjects',
      monitoringOwner: 'Stats',
      mitigation: 'Weekly collation tracking and automated missing-specimen reconciliation across sites and central vendors.',
      usdmNodeId: primaryEp?.id ?? 'EP-01',
      m11Section: primaryEp?.citation.m11Section ?? '3.1',
    },
    {
      category: 'KRI',
      code: 'KRI-01',
      factor: 'EDC data entry lag after target visit date',
      threshold: '≤ 5 business days',
      monitoringOwner: 'CDM',
      mitigation: 'Automated site reminder escalation when unentered visits exceed threshold.',
      usdmNodeId: protocol.encounters[0]?.id ?? 'ENC-SCR',
      m11Section: '1.3',
    },
    {
      category: 'KRI',
      code: 'KRI-02',
      factor: 'Open query aging > 14 calendar days',
      threshold: '< 8% of active queries',
      monitoringOwner: 'CDM',
      mitigation: 'Targeted CRA follow-up during remote monitoring calls.',
      usdmNodeId: protocol.activities[0]?.id ?? 'ACT-01',
      m11Section: '8.2',
    },
    {
      category: 'QTL',
      code: 'QTL-01',
      factor: 'SAE expedited reporting timeliness',
      threshold: '≤ 24 hours from site awareness',
      monitoringOwner: 'Medical',
      mitigation: 'Automated EDC safety alert routed to Medical Monitor and Pharmacovigilance desk.',
      usdmNodeId: protocol.activities.find((a) => a.sdtmDomain === 'AE')?.id ?? 'ACT-06',
      m11Section: '8.2',
    },
    {
      category: 'CtQ',
      code: 'CTQ-02',
      factor: 'Informed consent obtained prior to Screening procedures',
      threshold: '0% chronology violations',
      monitoringOwner: 'Monitor',
      mitigation: 'Deterministic EC-AE-01 / RFICDT date checks enforced prior to randomization.',
      usdmNodeId: protocol.eligibility[0]?.id ?? 'ELIG-01',
      m11Section: '5.1',
    },
  ];

  const dtaNarrative = `This draft Data Transfer Agreement (DTA) summary for ${protocol.protocolNumber} (v${protocol.version}) governs ${dtaVendors.length} external data vendor stream(s): ${dtaVendors.map((v) => v.vendor).join(', ') || 'None (EDC-only)'}. Every transfer uses encrypted SFTP with SHA-256 manifest checksums, deterministic subject/visit reconciliation keys, and SDTMIG v3.4 target domain validation. All vendor mappings trace back to USDM v4 protocol activities and ICH M11 sections.`;
  const dmpNarrative = `This draft Data Management Plan (DMP) for ${protocol.protocolNumber} (v${protocol.version}) aligns with ICH E6(R3) risk-based quality management. It defines ${dmpRisks.length} Critical-to-Quality (CtQ) factors, Key Risk Indicators (KRIs), and Quality Tolerance Limits (QTLs) protecting the primary endpoint (${primaryEp?.id ?? 'EP-01'}: ${primaryEp?.biomedicalConcept ?? 'Efficacy'}) and subject safety across ${protocol.encounters.length} scheduled encounters (${protocol.enrollmentTarget} planned subjects).`;

  return { dtaVendors, dtaNarrative, dmpRisks, dmpNarrative };
}

export function generateStudyOutputs(protocol: UsdmStudyProtocol, matchQueue: MatchQueueItem[]): StudyOutputs {
  const ecrfSpec = generateEcrfSpec(protocol, matchQueue);
  const collation = generateCollationList(protocol);
  const editChecks = generateEditChecks(protocol, matchQueue);
  const sdtm = generateSdtmMetadata(protocol);
  const dtaDmp = generateDtaAndDmp(protocol);

  return {
    ecrfSpec,
    collationVisits: collation.visits,
    collationFormByVisit: collation.formByVisit,
    editChecks,
    sdtmTrialDesign: sdtm.trialDesign,
    sdtmVlm: sdtm.vlm,
    dtaVendors: dtaDmp.dtaVendors,
    dtaNarrative: dtaDmp.dtaNarrative,
    dmpRisks: dtaDmp.dmpRisks,
    dmpNarrative: dtaDmp.dmpNarrative,
  };
}

export function buildStudyXlsxBuffer(
  protocol: UsdmStudyProtocol,
  outputs: StudyOutputs,
  matchQueue: MatchQueueItem[],
  reviews: Record<string, ReviewRecord>,
  validation: ValidationCheckResult[],
  mode: 'full' | 'collation' = 'full'
): Buffer {
  const wb = XLSX.utils.book_new();

  // Always include Visits & Form_by_Visit (Collation List)
  const visitsSheet = XLSX.utils.json_to_sheet(
    outputs.collationVisits.map((v) => ({
      StudyID: v.studyId,
      FolderOID: v.folderOid,
      VisitName: v.visitName,
      Epoch: v.epoch,
      TargetDay: v.targetDay,
      WindowMinus: v.windowMinus,
      WindowPlus: v.windowPlus,
      EncounterType: v.encounterType,
      Repeating: v.repeating,
      USDM_EncounterID: v.usdmEncounterId,
      ICH_M11_Section: v.m11Section,
    }))
  );
  XLSX.utils.book_append_sheet(wb, visitsSheet, 'Visits');

  const fbvSheet = XLSX.utils.json_to_sheet(
    outputs.collationFormByVisit.map((r) => ({
      StudyID: r.studyId,
      FolderOID: r.folderOid,
      VisitName: r.visitName,
      TargetDay: r.targetDay,
      FormOID: r.formOid,
      FormName: r.formName,
      SDTM_Domain: r.sdtmDomain,
      Required: r.required,
      ActivityID: r.activityId,
      USDM_NodeID: r.usdmNodeId,
    }))
  );
  XLSX.utils.book_append_sheet(wb, fbvSheet, 'Form_by_Visit');

  if (mode === 'full') {
    const ecrfSheet = XLSX.utils.json_to_sheet(outputs.ecrfSpec);
    XLSX.utils.book_append_sheet(wb, ecrfSheet, 'eCRF_Spec');

    const ecSheet = XLSX.utils.json_to_sheet(
      outputs.editChecks.map((ec) => ({
        CheckID: ec.checkId,
        Name: ec.name,
        FormOID: ec.formOid,
        TargetField: ec.targetField,
        Severity: ec.severity,
        Expression: ec.expression,
        QueryText: ec.queryText,
        SDTM_Domain: ec.sdtmDomain,
        USDM_NodeID: ec.usdmNodeId,
        ICH_M11_Section: ec.m11Section,
        UnitTestCount: ec.tests.length,
      }))
    );
    XLSX.utils.book_append_sheet(wb, ecSheet, 'Edit_Checks');

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(outputs.sdtmTrialDesign), 'SDTM_Trial_Design');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(outputs.sdtmVlm), 'SDTM_VLM');

    const reviewSheet = XLSX.utils.json_to_sheet(
      matchQueue.map((m) => {
        const rev = reviews[m.id];
        return {
          ItemID: m.id,
          ActivityID: m.activityId,
          ItemName: m.itemName,
          MatchScore: m.matchScore,
          MatchTag_Proposed: m.matchCategory,
          LibraryRef: m.libraryRefId ?? 'None',
          SDTM_Domain: m.sdtmDomain,
          USDM_NodeID: m.citation.usdmNodeId,
          ICH_M11_Section: m.citation.m11Section,
          ReviewDecision: rev?.decision ?? 'Pending',
          ReviewerPersona: rev?.persona ?? '',
          ReviewerComment: rev?.comment ?? '',
        };
      })
    );
    XLSX.utils.book_append_sheet(wb, reviewSheet, 'Review_SignOff');

    const valSheet = XLSX.utils.json_to_sheet(
      validation.map((v) => ({
        ControlID: v.controlId,
        Title: v.title,
        Status: v.status,
        Passed: v.passedCount,
        Checked: v.checkedCount,
        Summary: v.summary,
      }))
    );
    XLSX.utils.book_append_sheet(wb, valSheet, 'Validation_Report');

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(outputs.dtaVendors), 'DTA_Vendors');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(outputs.dmpRisks), 'DMP_CtQ_KRI_QTL');

    const metaSheet = XLSX.utils.json_to_sheet([
      { Key: 'ProtocolNumber', Value: protocol.protocolNumber },
      { Key: 'Version', Value: protocol.version },
      { Key: 'Title', Value: protocol.title },
      { Key: 'Phase', Value: protocol.phase },
      { Key: 'Thresholds', Value: 'Proposed: Reused >= 0.85 | Modified 0.60-0.84 | New < 0.60' },
      { Key: 'GeneratedAt', Value: new Date().toISOString() },
    ]);
    XLSX.utils.book_append_sheet(wb, metaSheet, 'README_Meta');
  }

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

export function buildLibraryWorkbookBuffer(workbook: GlobalLibraryWorkbook): Buffer {
  const wb = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(workbook.rows);
  XLSX.utils.book_append_sheet(wb, sheet, workbook.key.toUpperCase());
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
