import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Database, Download, FlaskConical, ShieldAlert, TriangleAlert } from 'lucide-react';
import { PersonaId, StudyBundle, ValidationCheckResult } from './types';
import { fetchStudies, fetchStudyBundle, StudyListItem, triggerFileDownload } from './api';
import { PERSONA_ORDER, PERSONAS } from './personas';
import { KnowledgeGraph } from './components/KnowledgeGraph';
import { ReviewQueue } from './components/ReviewQueue';
import { MvpOutputs } from './components/MvpOutputs';
import { AmendmentDiff } from './components/AmendmentDiff';
import { AskAi } from './components/AskAi';
import { InputsLibraryModal } from './components/InputsLibraryModal';

type WorkbenchTab = 'graph' | 'review' | 'outputs' | 'diff' | 'ask';

const NAV_TABS: Array<{ id: WorkbenchTab; label: string }> = [
  { id: 'graph', label: 'Knowledge Graph' },
  { id: 'review', label: 'Review Queue' },
  { id: 'outputs', label: 'Study Outputs' },
  { id: 'diff', label: 'Amendment Diff' },
  { id: 'ask', label: 'Ask AI' },
];

export default function App() {
  const [studies, setStudies] = useState<StudyListItem[]>([]);
  const [selectedStudyId, setSelectedStudyId] = useState<string>('CARD-501-v1');
  const [activePersona, setActivePersona] = useState<PersonaId>('CDM');
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('graph');
  const [bundle, setBundle] = useState<StudyBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [focusActivityId, setFocusActivityId] = useState<string | undefined>(undefined);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSection, setModalSection] = useState<'library' | 'upload' | 'eval'>('library');
  const [expandedControl, setExpandedControl] = useState<ValidationCheckResult['controlId'] | null>(null);

  const loadStudies = useCallback(async () => {
    const list = await fetchStudies();
    setStudies(list);
  }, []);

  const loadBundle = useCallback(async (studyId: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchStudyBundle(studyId);
      setBundle(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load study bundle.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStudies().catch((err) => {
      setError(err instanceof Error ? err.message : 'Failed to load studies.');
    });
  }, [loadStudies]);

  useEffect(() => {
    loadBundle(selectedStudyId);
  }, [selectedStudyId, loadBundle]);

  const handleJumpToReview = (activityId?: string) => {
    setFocusActivityId(activityId);
    setActiveTab('review');
  };

  const handleStudyUploaded = async (studyId: string) => {
    await loadStudies();
    setSelectedStudyId(studyId);
    setModalOpen(false);
  };

  const openModal = (section: 'library' | 'upload' | 'eval') => {
    setModalSection(section);
    setModalOpen(true);
  };

  const selectedControl = bundle?.validation.find((v) => v.controlId === expandedControl) ?? null;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Navigation Bar — strict 3-zone single-row contract */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-8 px-6">
          {/* Zone 1: Single-element wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('graph');
            }}
            className="whitespace-nowrap shrink-0 text-[16px] font-bold tracking-tight text-[#0F172A]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Protocol2CDISC AI
          </a>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden items-center gap-6 md:flex" aria-label="Workbench Views">
            {NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`whitespace-nowrap shrink-0 border-b-2 py-4 text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'border-[#1D4ED8] text-[#1D4ED8]'
                      : 'border-transparent text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={() =>
                triggerFileDownload(`/api/studies/${encodeURIComponent(selectedStudyId)}/export/xlsx`)
              }
              className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF]"
            >
              <Download className="h-3.5 w-3.5" />
              Export .xlsx
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav className="flex items-center gap-1 overflow-x-auto border-t border-[#F1F5F9] px-4 py-1.5 md:hidden">
          {NAV_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium ${
                activeTab === tab.id ? 'bg-[#EFF6FF] text-[#1D4ED8]' : 'text-[#475569]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Workbench Toolbar Strip: Study Selector · 5-Persona Switcher · Library & Evaluation */}
      <div className="border-b border-[#E2E8F0] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-2.5">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <label htmlFor="study-select" className="text-xs font-medium text-[#64748B]">
                Study
              </label>
              <select
                id="study-select"
                value={selectedStudyId}
                onChange={(e) => {
                  setSelectedStudyId(e.target.value);
                  setFocusActivityId(undefined);
                }}
                className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
              >
                {studies.map((s) => (
                  <option key={s.studyId} value={s.studyId}>
                    {s.shortTitle}
                  </option>
                ))}
              </select>
            </div>

            <div className="hidden h-4 w-px bg-[#E2E8F0] sm:block" aria-hidden="true" />

            {/* 5-Persona Switcher */}
            <div className="flex items-center gap-1 rounded-md bg-[#F1F5F9] p-0.5" role="group" aria-label="CDO Persona Switcher">
              {PERSONA_ORDER.map((persona) => (
                <button
                  key={persona}
                  type="button"
                  onClick={() => setActivePersona(persona)}
                  className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    activePersona === persona
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {persona}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => openModal('library')}
              className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 text-xs font-medium text-[#334155] hover:text-[#1D4ED8]"
            >
              <Database className="h-3.5 w-3.5" />
              Inputs &amp; Library (7)
            </button>
            <span className="text-[#CBD5E1]" aria-hidden="true">|</span>
            <button
              type="button"
              onClick={() => openModal('eval')}
              className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 text-xs font-medium text-[#334155] hover:text-[#1D4ED8]"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Run Evaluation
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <main id="top" className="mx-auto max-w-[1440px] space-y-6 px-6 py-6">
        {error && (
          <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        {loading || !bundle ? (
          <div className="space-y-4">
            <div className="h-24 animate-pulse rounded-lg border border-[#E2E8F0] bg-white" />
            <div className="h-96 animate-pulse rounded-lg border border-[#E2E8F0] bg-white" />
          </div>
        ) : (
          <>
            {/* Active Study Header & Metrics Row */}
            <section className="space-y-4 border-b border-[#E2E8F0] pb-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                    <span className="font-mono font-medium text-[#0F172A]">
                      {bundle.protocol.protocolNumber} v{bundle.protocol.version}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{bundle.protocol.phase}</span>
                    <span aria-hidden="true">·</span>
                    <span>{bundle.protocol.therapeuticArea}</span>
                    <span aria-hidden="true">·</span>
                    <span>Digital Data Flow (DDF) Workbench</span>
                  </div>
                  <h1 className="mt-1 text-xl font-semibold tracking-tight text-[#0F172A] text-balance">
                    {bundle.protocol.title}
                  </h1>
                  <p className="mt-1 text-xs text-[#475569]">
                    <span className="font-medium text-[#0F172A]">{PERSONAS[activePersona].roleTitle} view:</span>{' '}
                    {PERSONAS[activePersona].focusSummary}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-6 text-xs">
                  <div>
                    <div className="text-[#64748B]">SoA Visits</div>
                    <div className="font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                      {bundle.summary.encountersCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">eCRF Forms</div>
                    <div className="font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                      {bundle.summary.formsCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Match Split (Proposed)</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                      <span className="text-[#047857]">{bundle.summary.reusedCount}R</span>
                      <span className="mx-1 text-[#CBD5E1]">/</span>
                      <span className="text-[#B45309]">{bundle.summary.modifiedCount}M</span>
                      <span className="mx-1 text-[#CBD5E1]">/</span>
                      <span className="text-[#B91C1C]">{bundle.summary.newCount}N</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Human Sign-Off</div>
                    <div className="font-mono text-lg font-semibold tabular-nums text-[#1D4ED8]">
                      {bundle.summary.acceptedCount + bundle.summary.editedCount + bundle.summary.rejectedCount}/
                      {bundle.summary.activitiesCount}
                    </div>
                  </div>
                </div>
              </div>

              {/* 4 Mandatory Error Controls Bar (Interactive) */}
              <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-4">
                {bundle.validation.map((ctrl) => {
                  const isOpen = expandedControl === ctrl.controlId;
                  const StatusIcon =
                    ctrl.status === 'PASS'
                      ? CheckCircle2
                      : ctrl.status === 'WARN'
                        ? TriangleAlert
                        : ShieldAlert;
                  const statusTextClass =
                    ctrl.status === 'PASS'
                      ? 'text-[#047857]'
                      : ctrl.status === 'WARN'
                        ? 'text-[#B45309]'
                        : 'text-[#B91C1C]';

                  return (
                    <button
                      key={ctrl.controlId}
                      type="button"
                      onClick={() => setExpandedControl(isOpen ? null : ctrl.controlId)}
                      className={`rounded-md border px-3.5 py-2.5 text-left transition-colors ${
                        isOpen
                          ? 'border-[#1D4ED8] bg-[#EFF6FF]/40'
                          : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-semibold text-[#0F172A] truncate">
                          {ctrl.title}
                        </span>
                        <span className={`inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-medium ${statusTextClass}`}>
                          <StatusIcon className="h-3.5 w-3.5" />
                          {ctrl.status}
                        </span>
                      </div>
                      <div className="mt-1 font-mono text-[11px] tabular-nums text-[#64748B]">
                        {ctrl.passedCount}/{ctrl.checkedCount} verified
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedControl && (
                <div className="rounded-md border border-[#E2E8F0] bg-white px-4 py-3 text-xs">
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-semibold text-[#0F172A]">{selectedControl.title}</span>
                    <button
                      type="button"
                      onClick={() => setExpandedControl(null)}
                      className="text-[11px] text-[#64748B] hover:text-[#0F172A]"
                    >
                      Dismiss
                    </button>
                  </div>
                  <p className="mt-1 text-[#475569]">{selectedControl.summary}</p>
                  {selectedControl.issues.length > 0 && (
                    <ul className="mt-2 space-y-1 border-t border-[#F1F5F9] pt-2">
                      {selectedControl.issues.slice(0, 6).map((iss, i) => (
                        <li key={i} className="flex items-baseline gap-2 text-[11px]">
                          <span className="font-mono font-medium text-[#0F172A]">{iss.itemRef}</span>
                          <span className="text-[#475569]">{iss.message}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>

            {/* Active Tab Panel */}
            <section>
              {activeTab === 'graph' && (
                <KnowledgeGraph
                  graph={bundle.graph}
                  activePersona={activePersona}
                  onJumpToReview={handleJumpToReview}
                />
              )}

              {activeTab === 'review' && (
                <ReviewQueue
                  bundle={bundle}
                  activePersona={activePersona}
                  focusActivityId={focusActivityId}
                  onBundleUpdated={setBundle}
                />
              )}

              {activeTab === 'outputs' && (
                <MvpOutputs bundle={bundle} activePersona={activePersona} />
              )}

              {activeTab === 'diff' && <AmendmentDiff studyId={bundle.protocol.studyId} />}

              {activeTab === 'ask' && <AskAi bundle={bundle} activePersona={activePersona} />}
            </section>
          </>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="mt-12 border-t border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-4 text-xs text-[#64748B]">
          <span>
            Protocol2CDISC AI · NEST3-PS-03 Digital Data Flow Prototype · Synthetic USDM v4, ICH M11 &amp; Global Library v1.1 data
          </span>
          <span>
            Proposed match thresholds: Reused ≥ 0.85 · Modified 0.60–0.84 · New &lt; 0.60
          </span>
        </div>
      </footer>

      <InputsLibraryModal
        open={modalOpen}
        initialSection={modalSection}
        onClose={() => setModalOpen(false)}
        onStudyUploaded={handleStudyUploaded}
      />
    </div>
  );
}
