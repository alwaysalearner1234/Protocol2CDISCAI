import React, { useState } from 'react';
import { CheckCircle2, Download, FileJson, Play, Sparkles, XCircle } from 'lucide-react';
import { EditCheckTestResult, PersonaId, StudyBundle } from '../types';
import { draftAiDocument, runEditCheckTests, triggerFileDownload } from '../api';
import { matchTagSymbol, matchTagTextClass } from '../personas';

interface MvpOutputsProps {
  bundle: StudyBundle;
  activePersona: PersonaId;
}

type OutputSubTab = 'ecrf' | 'collation' | 'editchecks' | 'sdtm' | 'dtadmp';

export const MvpOutputs: React.FC<MvpOutputsProps> = ({ bundle, activePersona }) => {
  const defaultTab: OutputSubTab =
    activePersona === 'Stats'
      ? 'sdtm'
      : activePersona === 'Monitor'
        ? 'collation'
        : activePersona === 'Medical'
          ? 'editchecks'
          : 'ecrf';

  const [subTab, setSubTab] = useState<OutputSubTab>(defaultTab);
  const [testResults, setTestResults] = useState<EditCheckTestResult[] | null>(null);
  const [runningTests, setRunningTests] = useState(false);
  const [dtaNarrative, setDtaNarrative] = useState<string | null>(null);
  const [dmpNarrative, setDmpNarrative] = useState<string | null>(null);
  const [draftingDoc, setDraftingDoc] = useState<'DTA' | 'DMP' | null>(null);
  const [docError, setDocError] = useState<string | null>(null);

  const studyId = bundle.protocol.studyId;
  const forms = Array.from(
    new Map(bundle.outputs.collationFormByVisit.map((r) => [r.formOid, r])).values()
  );

  const handleRunEditTests = async () => {
    setRunningTests(true);
    try {
      const res = await runEditCheckTests(studyId);
      setTestResults(res.results);
    } finally {
      setRunningTests(false);
    }
  };

  const handleDraftDoc = async (docType: 'DTA' | 'DMP') => {
    setDraftingDoc(docType);
    setDocError(null);
    try {
      const res = await draftAiDocument({ studyId, docType });
      if (docType === 'DTA') setDtaNarrative(res.narrative);
      else setDmpNarrative(res.narrative);
    } catch (err) {
      setDocError(err instanceof Error ? err.message : `Could not draft ${docType}.`);
    } finally {
      setDraftingDoc(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation + Export Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#F1F5F9] p-1">
          {(
            [
              { id: 'ecrf', label: `eCRF Spec (${bundle.outputs.ecrfSpec.length})` },
              { id: 'collation', label: `Collation List (${bundle.outputs.collationVisits.length} visits)` },
              { id: 'editchecks', label: `Edit Checks (${bundle.outputs.editChecks.length})` },
              { id: 'sdtm', label: `SDTM Metadata (${bundle.outputs.sdtmTrialDesign.length})` },
              { id: 'dtadmp', label: 'DTA & DMP' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`whitespace-nowrap shrink-0 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                subTab === t.id
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => triggerFileDownload(`/api/studies/${encodeURIComponent(studyId)}/export/collation`)}
            className="flex shrink-0 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <Download className="h-3.5 w-3.5" />
            Collation .xlsx
          </button>
          <button
            type="button"
            onClick={() => triggerFileDownload(`/api/studies/${encodeURIComponent(studyId)}/export/json`)}
            className="flex shrink-0 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <FileJson className="h-3.5 w-3.5" />
            Export .json
          </button>
        </div>
      </div>

      {/* eCRF Specification */}
      {subTab === 'ecrf' && (
        <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
                <th className="px-3.5 py-2.5">Form OID</th>
                <th className="px-3.5 py-2.5">Field OID</th>
                <th className="px-3.5 py-2.5">Prompt Label</th>
                <th className="px-3.5 py-2.5">Type</th>
                <th className="px-3.5 py-2.5">CDASH / SDTM</th>
                <th className="px-3.5 py-2.5">Codelist</th>
                <th className="px-3.5 py-2.5">Match</th>
                <th className="px-3.5 py-2.5">Citation</th>
              </tr>
            </thead>
            <tbody>
              {bundle.outputs.ecrfSpec.map((row) => (
                <tr key={row.fieldOid} className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#F8FAFC]">
                  <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[#334155]">{row.formOid}</td>
                  <td className="whitespace-nowrap px-3.5 py-2 font-mono font-medium text-[#0F172A]">{row.fieldOid}</td>
                  <td className="px-3.5 py-2 text-[#0F172A]">{row.fieldLabel}</td>
                  <td className="whitespace-nowrap px-3.5 py-2 text-[#475569]">
                    {row.dataType} · {row.mandatory === 'Yes' ? 'Req' : 'Opt'}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[#334155]">
                    {row.sdtmDomain}.{row.cdashVariable}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[#475569]">{row.codelist}</td>
                  <td className={`whitespace-nowrap px-3.5 py-2 font-medium ${matchTagTextClass(row.matchCategory)}`}>
                    {matchTagSymbol(row.matchCategory)} {row.matchCategory}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[11px] text-[#64748B]">
                    {row.usdmNodeId} · §{row.m11Section}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Collation List: Visits + Form_by_Visit Matrix */}
      {subTab === 'collation' && (
        <div className="space-y-6">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[#0F172A]">Visits Sheet</h3>
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
                    <th className="px-3.5 py-2.5">FolderOID</th>
                    <th className="px-3.5 py-2.5">Visit Name</th>
                    <th className="px-3.5 py-2.5">Epoch</th>
                    <th className="px-3.5 py-2.5 text-right">Target Day</th>
                    <th className="px-3.5 py-2.5 text-right">Window</th>
                    <th className="px-3.5 py-2.5">Encounter Type</th>
                    <th className="px-3.5 py-2.5">USDM ID / M11</th>
                  </tr>
                </thead>
                <tbody>
                  {bundle.outputs.collationVisits.map((v) => (
                    <tr key={v.folderOid} className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#F8FAFC]">
                      <td className="whitespace-nowrap px-3.5 py-2 font-mono font-medium text-[#0F172A]">{v.folderOid}</td>
                      <td className="px-3.5 py-2 text-[#0F172A]">{v.visitName}</td>
                      <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[11px] text-[#475569]">{v.epoch}</td>
                      <td className="whitespace-nowrap px-3.5 py-2 text-right font-mono tabular-nums text-[#0F172A]">{v.targetDay}</td>
                      <td className="whitespace-nowrap px-3.5 py-2 text-right font-mono tabular-nums text-[#475569]">
                        −{v.windowMinus} / +{v.windowPlus}d
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2 text-[#475569]">{v.encounterType}</td>
                      <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[11px] text-[#64748B]">
                        {v.usdmEncounterId} · §{v.m11Section}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[#0F172A]">Form_by_Visit Matrix</h3>
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
                    <th className="px-3.5 py-2.5">Form OID / Name</th>
                    {bundle.outputs.collationVisits.map((v) => (
                      <th key={v.folderOid} className="whitespace-nowrap px-3 py-2.5 text-center font-mono">
                        <div>{v.folderOid}</div>
                        <div className="text-[10px] font-normal tabular-nums text-[#64748B]">
                          D{v.targetDay}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {forms.map((form) => (
                    <tr key={form.formOid} className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#F8FAFC]">
                      <td className="whitespace-nowrap px-3.5 py-2.5">
                        <div className="font-mono font-medium text-[#0F172A]">{form.formOid}</div>
                        <div className="text-[11px] text-[#64748B]">{form.formName}</div>
                      </td>
                      {bundle.outputs.collationVisits.map((v) => {
                        const mapping = bundle.outputs.collationFormByVisit.find(
                          (m) => m.formOid === form.formOid && m.folderOid === v.folderOid
                        );
                        return (
                          <td key={v.folderOid} className="px-3 py-2.5 text-center font-mono">
                            {mapping ? (
                              <span
                                className={
                                  mapping.required === 'Y'
                                    ? 'font-semibold text-[#1D4ED8]'
                                    : 'text-[#64748B]'
                                }
                              >
                                {mapping.required === 'Y' ? 'X' : 'O'}
                              </span>
                            ) : (
                              <span className="text-[#CBD5E1]">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-[#64748B]">
              Legend: <span className="font-mono font-semibold text-[#1D4ED8]">X</span> Required ·{' '}
              <span className="font-mono text-[#64748B]">O</span> Optional / Phone follow-up ·{' '}
              <span className="font-mono text-[#CBD5E1]">—</span> Not scheduled
            </p>
          </div>
        </div>
      )}

      {/* Edit Checks with Runnable Unit Tests */}
      {subTab === 'editchecks' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-[#475569]">
              Deterministic rule checks derived from USDM v4 protocol logic and ICH M11 thresholds. Run synthetic pass/fail unit tests live against every rule.
            </p>
            <button
              type="button"
              onClick={handleRunEditTests}
              disabled={runningTests}
              className="flex shrink-0 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" />
              {runningTests ? 'Running unit tests...' : 'Run All Pass/Fail Tests'}
            </button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
                  <th className="px-3.5 py-2.5">Check ID</th>
                  <th className="px-3.5 py-2.5">Rule &amp; Query Text</th>
                  <th className="px-3.5 py-2.5">Deterministic Expression</th>
                  <th className="px-3.5 py-2.5">Severity</th>
                  <th className="px-3.5 py-2.5">Unit Test Assertions</th>
                  <th className="px-3.5 py-2.5">Citation</th>
                </tr>
              </thead>
              <tbody>
                {bundle.outputs.editChecks.map((ec) => {
                  const resForCheck = testResults?.filter((r) => r.checkId === ec.checkId) ?? [];
                  return (
                    <tr key={ec.checkId} className="border-b border-[#F1F5F9] align-top last:border-0 hover:bg-[#F8FAFC]">
                      <td className="whitespace-nowrap px-3.5 py-3 font-mono font-medium text-[#0F172A]">
                        {ec.checkId}
                        <div className="mt-0.5 text-[10px] font-normal text-[#64748B]">{ec.formOid}</div>
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="font-medium text-[#0F172A]">{ec.name}</div>
                        <p className="mt-0.5 max-w-sm text-[11.5px] text-[#475569]">{ec.queryText}</p>
                      </td>
                      <td className="px-3.5 py-3 font-mono text-[11px] text-[#1D4ED8]">{ec.expression}</td>
                      <td className="whitespace-nowrap px-3.5 py-3 font-medium">
                        <span className={ec.severity === 'Error' ? 'text-[#B91C1C]' : 'text-[#B45309]'}>
                          {ec.severity}
                        </span>
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="space-y-1">
                          {ec.tests.map((tc, i) => {
                            const runRes = resForCheck[i];
                            return (
                              <div key={i} className="flex items-center gap-1.5 text-[11px]">
                                {runRes ? (
                                  runRes.matched ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#047857]" />
                                  ) : (
                                    <XCircle className="h-3.5 w-3.5 shrink-0 text-[#B91C1C]" />
                                  )
                                ) : (
                                  <span className="font-mono text-[#94A3B8]">·</span>
                                )}
                                <span className="text-[#334155]">{tc.caseName}</span>
                                <span className="font-mono text-[10px] text-[#64748B]">
                                  ({tc.expectedOutcome})
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-[#64748B]">
                        {ec.usdmNodeId} · §{ec.m11Section}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SDTM Trial Design & VLM */}
      {subTab === 'sdtm' && (
        <div className="space-y-6">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[#0F172A]">SDTM Trial Design Domains (TS, TA, TV, TI)</h3>
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
                    <th className="px-3.5 py-2.5">Dataset</th>
                    <th className="px-3.5 py-2.5">Code / OID</th>
                    <th className="px-3.5 py-2.5">Label</th>
                    <th className="px-3.5 py-2.5">Value</th>
                    <th className="px-3.5 py-2.5">Rule / Epoch</th>
                    <th className="px-3.5 py-2.5">Citation</th>
                  </tr>
                </thead>
                <tbody>
                  {bundle.outputs.sdtmTrialDesign.map((row, idx) => (
                    <tr key={idx} className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#F8FAFC]">
                      <td className="whitespace-nowrap px-3.5 py-2 font-mono font-semibold text-[#1D4ED8]">{row.dataset}</td>
                      <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[#0F172A]">{row.code}</td>
                      <td className="px-3.5 py-2 text-[#475569]">{row.label}</td>
                      <td className="max-w-md px-3.5 py-2 text-[#0F172A]">{row.value}</td>
                      <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[11px] text-[#64748B]">
                        {row.ruleOrTiming || row.epoch || '—'}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[11px] text-[#64748B]">
                        {row.usdmNodeId} · §{row.m11Section}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-[#0F172A]">SDTM Value-Level Metadata (VLM)</h3>
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
                    <th className="px-3.5 py-2.5">Domain</th>
                    <th className="px-3.5 py-2.5">Variable</th>
                    <th className="px-3.5 py-2.5">Where Clause</th>
                    <th className="px-3.5 py-2.5">Label</th>
                    <th className="px-3.5 py-2.5">Origin</th>
                    <th className="px-3.5 py-2.5">Codelist</th>
                    <th className="px-3.5 py-2.5">Citation</th>
                  </tr>
                </thead>
                <tbody>
                  {bundle.outputs.sdtmVlm.map((row, idx) => (
                    <tr key={idx} className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#F8FAFC]">
                      <td className="whitespace-nowrap px-3.5 py-2 font-mono font-semibold text-[#0F172A]">{row.domain}</td>
                      <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[#334155]">{row.variable}</td>
                      <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[11px] text-[#1D4ED8]">{row.whereClause}</td>
                      <td className="px-3.5 py-2 text-[#0F172A]">{row.label}</td>
                      <td className="whitespace-nowrap px-3.5 py-2 text-[#475569]">{row.origin}</td>
                      <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[#475569]">{row.codelist}</td>
                      <td className="whitespace-nowrap px-3.5 py-2 font-mono text-[11px] text-[#64748B]">
                        {row.usdmNodeId} · §{row.m11Section}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* DTA & DMP */}
      {subTab === 'dtadmp' && (
        <div className="space-y-6">
          {docError && (
            <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#991B1B]">
              {docError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-3 rounded-lg border border-[#E2E8F0] bg-white p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-[#0F172A]">Data Transfer Agreement (DTA)</h3>
                <button
                  type="button"
                  onClick={() => handleDraftDoc('DTA')}
                  disabled={draftingDoc === 'DTA'}
                  className="inline-flex items-center gap-1.5 rounded border border-[#1D4ED8] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1D4ED8] hover:bg-[#EFF6FF] disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3" />
                  {draftingDoc === 'DTA' ? 'Drafting...' : 'Refine with AI'}
                </button>
              </div>
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#334155]">
                {dtaNarrative ?? bundle.outputs.dtaNarrative}
              </p>
              <div className="overflow-x-auto border-t border-[#E2E8F0] pt-3">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                      <th className="py-1.5 pr-2 font-medium">Vendor</th>
                      <th className="py-1.5 pr-2 font-medium">Domain</th>
                      <th className="py-1.5 pr-2 font-medium">Cadence</th>
                      <th className="py-1.5 font-medium">Format</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bundle.outputs.dtaVendors.map((v) => (
                      <tr key={v.vendor} className="border-b border-[#F1F5F9] last:border-0">
                        <td className="py-2 pr-2 font-medium text-[#0F172A]">{v.vendor}</td>
                        <td className="py-2 pr-2 font-mono text-[#1D4ED8]">{v.sdtmTarget}</td>
                        <td className="py-2 pr-2 text-[#475569]">{v.transferFrequency}</td>
                        <td className="py-2 text-[#475569]">{v.fileFormat}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-[#E2E8F0] bg-white p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-[#0F172A]">Data Management Plan (CtQ · KRI · QTL)</h3>
                <button
                  type="button"
                  onClick={() => handleDraftDoc('DMP')}
                  disabled={draftingDoc === 'DMP'}
                  className="inline-flex items-center gap-1.5 rounded border border-[#1D4ED8] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1D4ED8] hover:bg-[#EFF6FF] disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3" />
                  {draftingDoc === 'DMP' ? 'Drafting...' : 'Refine with AI'}
                </button>
              </div>
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#334155]">
                {dmpNarrative ?? bundle.outputs.dmpNarrative}
              </p>
              <div className="overflow-x-auto border-t border-[#E2E8F0] pt-3">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                      <th className="py-1.5 pr-2 font-medium">Type</th>
                      <th className="py-1.5 pr-2 font-medium">Factor</th>
                      <th className="py-1.5 pr-2 font-medium">Threshold</th>
                      <th className="py-1.5 font-medium">Owner</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bundle.outputs.dmpRisks.map((r) => (
                      <tr key={r.code} className="border-b border-[#F1F5F9] last:border-0">
                        <td className="py-2 pr-2 font-mono font-medium text-[#0F172A]">{r.category}</td>
                        <td className="py-2 pr-2 text-[#334155]">{r.factor}</td>
                        <td className="py-2 pr-2 font-mono text-[#475569]">{r.threshold}</td>
                        <td className="py-2 text-[#1D4ED8]">{r.monitoringOwner}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
