import React, { useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { AmendmentDiffReport } from '../types';
import { fetchAmendmentDiff, runWhatIfSimulation } from '../api';
import { matchTagSymbol, matchTagTextClass } from '../personas';

interface AmendmentDiffProps {
  studyId: string;
}

export const AmendmentDiff: React.FC<AmendmentDiffProps> = ({ studyId }) => {
  const [diff, setDiff] = useState<AmendmentDiffReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [scenarioType, setScenarioType] = useState<
    'add_biomarker' | 'add_visit' | 'add_imaging_substudy' | 'remove_assessment' | 'tighten_window'
  >('add_biomarker');
  const [scenarioLabel, setScenarioLabel] = useState('Week 16 hs-CRP Biomarker Panel');
  const [visitsCount, setVisitsCount] = useState(2);
  const [simResult, setSimResult] = useState<{
    scenarioLabel: string;
    matchTag: 'Reused' | 'Modified' | 'New';
    impactedForms: string[];
    newEditChecks: number;
    sdtmDomains: string[];
    vendorDtaUpdate: boolean;
    effortHours: number;
    timelineDays: number;
    guidance: string;
  } | null>(null);
  const [simLoading, setSimLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetchAmendmentDiff('CARD-501-v1', 'CARD-501-v2')
      .then(setDiff)
      .finally(() => setLoading(false));
  }, []);

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSimLoading(true);
    try {
      const res = await runWhatIfSimulation({
        studyId,
        scenarioType,
        label: scenarioLabel,
        visitsCount,
      });
      setSimResult(res);
    } finally {
      setSimLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Section 1: CARD-501 v1.0 -> v2.0 Diff */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Amendment Diff: CARD-501 v1.0 → v2.0
            </h2>
            <p className="mt-0.5 text-xs text-[#475569]">
              Graph-based structural comparison identifying impacted eCRF forms, edit checks, and SDTM Trial Design / VLM mappings.
            </p>
          </div>
          {diff && (
            <div className="flex flex-wrap items-center gap-5 text-xs">
              <div>
                <div className="text-[#64748B]">Added</div>
                <div className="font-mono text-lg font-semibold tabular-nums text-[#047857]">
                  {diff.summary.addedCount}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">Modified</div>
                <div className="font-mono text-lg font-semibold tabular-nums text-[#B45309]">
                  {diff.summary.modifiedCount}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">Impacted Forms</div>
                <div className="font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                  {diff.summary.impactedFormsCount}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">Est. Rework</div>
                <div className="font-mono text-lg font-semibold tabular-nums text-[#1D4ED8]">
                  {diff.summary.estimatedEffortHours}h
                </div>
              </div>
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-[#64748B]">Computing amendment diff...</div>
        ) : diff ? (
          <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
                  <th className="px-4 py-2.5">Change</th>
                  <th className="px-4 py-2.5">Node / Entity</th>
                  <th className="px-4 py-2.5">v1.0 Baseline</th>
                  <th className="px-4 py-2.5">v2.0 Amended</th>
                  <th className="px-4 py-2.5">Impacted Artifacts</th>
                  <th className="px-4 py-2.5 text-right">Est. Hours</th>
                </tr>
              </thead>
              <tbody>
                {diff.changes.map((c) => (
                  <tr key={c.id} className="border-b border-[#F1F5F9] align-top last:border-0 hover:bg-[#F8FAFC]">
                    <td className="whitespace-nowrap px-4 py-3 font-medium">
                      <span
                        className={
                          c.changeType === 'ADDED'
                            ? 'text-[#047857]'
                            : c.changeType === 'REMOVED'
                              ? 'text-[#B91C1C]'
                              : 'text-[#B45309]'
                        }
                      >
                        {c.changeType}
                      </span>
                      <div className="mt-0.5 text-[10px] font-normal text-[#64748B]">{c.entityType}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#0F172A]">{c.name}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                        {c.usdmNodeId} · M11 §{c.m11Section}
                      </div>
                    </td>
                    <td className="max-w-[200px] px-4 py-3 text-[#64748B]">{c.beforeValue}</td>
                    <td className="max-w-[240px] px-4 py-3 text-[#0F172A]">{c.afterValue}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#334155]">
                      <div>Forms: {c.impactedForms.join(', ') || '—'}</div>
                      <div className="text-[#64748B]">Checks: {c.impactedEditChecks.join(', ') || '—'}</div>
                      <div className="text-[#1D4ED8]">SDTM: {c.impactedSdtmDomains.join(', ')}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-[#0F172A]">
                      {c.estimatedEffortHours}h
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {/* Section 2: Interactive What-If Simulator */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-6">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[#1D4ED8]" />
          <h3 className="text-sm font-semibold text-[#0F172A]">What-If Protocol Change Simulator</h3>
        </div>
        <p className="mt-1 text-xs text-[#475569]">
          Estimate downstream eCRF, edit check, SDTM, and DTA impact before committing a draft protocol amendment on{' '}
          <span className="font-mono font-medium text-[#0F172A]">{studyId}</span>.
        </p>

        <form onSubmit={handleSimulate} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-[200px_1fr_130px_160px] md:items-end">
          <div>
            <label className="block text-xs font-medium text-[#334155]">Change Type</label>
            <select
              value={scenarioType}
              onChange={(e) => setScenarioType(e.target.value as typeof scenarioType)}
              className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            >
              <option value="add_biomarker">Add Novel Biomarker</option>
              <option value="add_visit">Add Scheduled Visit</option>
              <option value="add_imaging_substudy">Add Imaging Substudy</option>
              <option value="tighten_window">Tighten Visit Window</option>
              <option value="remove_assessment">Remove Assessment</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155]">Proposed Change Description</label>
            <input
              type="text"
              value={scenarioLabel}
              onChange={(e) => setScenarioLabel(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155]">Visits Affected</label>
            <input
              type="number"
              min={1}
              max={12}
              value={visitsCount}
              onChange={(e) => setVisitsCount(Number(e.target.value || 1))}
              className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 font-mono text-xs tabular-nums text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={simLoading}
            className="rounded-md bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60"
          >
            {simLoading ? 'Estimating...' : 'Estimate Impact'}
          </button>
        </form>

        {simResult && (
          <div className="mt-5 border-t border-[#E2E8F0] pt-5">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <div className="text-[11px] text-[#64748B]">Proposed Match Tag</div>
                <div className={`mt-0.5 text-sm font-semibold ${matchTagTextClass(simResult.matchTag)}`}>
                  {matchTagSymbol(simResult.matchTag)} {simResult.matchTag}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">Estimated Build Effort</div>
                <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
                  {simResult.effortHours} hrs (~{simResult.timelineDays} days)
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">New Edit Checks / DTA</div>
                <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
                  +{simResult.newEditChecks} checks · {simResult.vendorDtaUpdate ? 'DTA Annex' : 'No DTA'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">SDTM Domains</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-[#1D4ED8]">
                  {simResult.sdtmDomains.join(', ')}
                </div>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[#334155]">{simResult.guidance}</p>
          </div>
        )}
      </div>
    </div>
  );
};
