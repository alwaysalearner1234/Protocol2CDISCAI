import { PersonaId } from './types';

export interface PersonaProfile {
  id: PersonaId;
  roleTitle: string;
  focusSummary: string;
  primaryOutputs: string;
  sampleQuestions: string[];
}

export const PERSONAS: Record<PersonaId, PersonaProfile> = {
  CDM: {
    id: 'CDM',
    roleTitle: 'Clinical Data Manager',
    focusSummary: 'eCRF module reuse, Collation Lists (Visits & Form_by_Visit), edit check logic, and query rules.',
    primaryOutputs: 'eCRF Spec · Collation List · Edit Checks',
    sampleQuestions: [
      'Which activities require custom or modified eCRF builds vs. direct Global Library reuse?',
      'Summarize the executable edit checks and their exact USDM and ICH M11 citations.',
      'What vendor DTA reconciliation keys are needed for this study?',
    ],
  },
  Medical: {
    id: 'Medical',
    roleTitle: 'Medical Monitor',
    focusSummary: 'Primary/secondary endpoints, eligibility thresholds, safety/SAE monitoring, and ECG alert checks.',
    primaryOutputs: 'Endpoints · Safety Checks · Eligibility',
    sampleQuestions: [
      'How do safety edit checks protect subjects regarding QTcF, adverse events, and eligibility?',
      'Explain the clinical rationale behind the novel or modified assessments in this protocol.',
      'Which protocol changes in CARD-501 v2.0 alter patient safety or inclusion thresholds?',
    ],
  },
  Monitor: {
    id: 'Monitor',
    roleTitle: 'Clinical Monitor / CRA',
    focusSummary: 'Visit schedule windows, remote vs. clinic encounters, CtQ factors, and site data-entry lag KRIs.',
    primaryOutputs: 'Collation Visits · DMP KRIs · Windows',
    sampleQuestions: [
      'List all scheduled encounters with target days, visit windows, and required assessments.',
      'Which CtQ factors and KRIs should sites prioritize to prevent protocol deviations?',
      'What visit window changes appear between CARD-501 v1.0 and v2.0?',
    ],
  },
  Stats: {
    id: 'Stats',
    roleTitle: 'Biostatistician',
    focusSummary: 'SDTM Trial Design domains (TS/TA/TV/TI), Value-Level Metadata (VLM), endpoints, and evaluability.',
    primaryOutputs: 'SDTM Trial Design · VLM · Endpoints',
    sampleQuestions: [
      'Trace the primary endpoint from USDM node ID through eCRF fields to SDTM VLM.',
      'Which variables use custom or extensible controlled terminology requiring review?',
      'How does the amendment impact endpoint completeness and SDTM mapping?',
    ],
  },
  Leads: {
    id: 'Leads',
    roleTitle: 'CDO Study Lead',
    focusSummary: '4 Mandatory Error Controls, human sign-off completion gate, amendment effort estimates, and lock readiness.',
    primaryOutputs: 'Error Controls · Sign-Off Gate · Export',
    sampleQuestions: [
      'What is blocking final release export under the 4 mandatory error controls?',
      'Summarize library reuse savings vs. custom build items using the proposed cut-offs.',
      'Summarize the scope and estimated hours for the CARD-501 v1.0 to v2.0 amendment.',
    ],
  },
};

export const PERSONA_ORDER: PersonaId[] = ['CDM', 'Medical', 'Monitor', 'Stats', 'Leads'];

export function matchTagSymbol(tag?: string): string {
  if (tag === 'Reused') return '●';
  if (tag === 'Modified') return '▲';
  if (tag === 'New') return '◆';
  return '○';
}

export function matchTagTextClass(tag?: string): string {
  if (tag === 'Reused') return 'text-[#047857]';
  if (tag === 'Modified') return 'text-[#B45309]';
  if (tag === 'New') return 'text-[#B91C1C]';
  return 'text-[#475569]';
}
