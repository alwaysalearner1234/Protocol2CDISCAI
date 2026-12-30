import React, { useMemo, useState } from 'react';
import { Check, Edit3, Sparkles, X } from 'lucide-react';
import {
  MatchCategory,
  MatchQueueItem,
  PersonaId,
  ReviewDecision,
  ReviewRecord,
  StudyBundle,
} from '../types';
import { bulkAcceptReused, draftAiNewItemSpec, submitReviewDecision } from '../api';
import { matchTagSymbol, matchTagTextClass } from '../personas';

interface ReviewQueueProps {
  bundle: StudyBundle;
  activePersona: PersonaId;
  focusActivityId?: string;
  onBundleUpdated: (bundle: StudyBundle) => void;
}

export const ReviewQueue: React.FC<ReviewQueueProps> = ({
  bundle,
  activePersona,
  focusActivityId,
  onBundleUpdated,
}) => {
  const [tagFilter, setTagFilter] = useState<'ALL' | MatchCategory>('ALL');
  const [personaOnly, setPersonaOnly] = useState(false);
  const [editingItem, setEditingItem] = useState<MatchQueueItem | null>(null);
  const [editComment, setEditComment] = useState('');
  const [editSpecText, setEditSpecText] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [aiDraftingId, setAiDraftingId] = useState<string | null>(null);
  const [aiDraftMap, setAiDraftMap] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const items = useMemo(() => {
    return bundle.matchQueue.filter((item) => {
      if (tagFilter !== 'ALL' && item.matchCategory !== tagFilter) return false;
      if (personaOnly && !item.personas.includes(activePersona)) return false;
      return true;
    });
  }, [bundle.matchQueue, tagFilter, personaOnly, activePersona]);

  const handleDecision = async (item: MatchQueueItem, decision: ReviewDecision, comment?: string, editedSpec?: string) => {
    setBusyId(item.id);
    setErrorMsg(null);
    try {
      const updated = await submitReviewDecision(bundle.protocol.studyId, {
        itemId: item.id,
        decision,
        persona: activePersona,
        comment:
          comment ??
          (decision === 'Accepted'
            ? `Approved by ${activePersona} against USDM ${item.citation.usdmNodeId} / ICH M11 §${item.citation.m11Section}.`
            : decision === 'Rejected'
              ? `Flagged for rework by ${activePersona}.`
              : ''),
        editedSpec,
      });
      onBundleUpdated(updated);
      if (editingItem?.id === item.id) {
        setEditingItem(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save review decision.');
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkAccept = async () => {
    setBusyId('BULK');
    setErrorMsg(null);
    try {
      const updated = await bulkAcceptReused(bundle.protocol.studyId, activePersona);
      onBundleUpdated(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Bulk accept failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDraftWithAi = async (item: MatchQueueItem) => {
    setAiDraftingId(item.id);
    setErrorMsg(null);
    try {
      const res = await draftAiNewItemSpec({ studyId: bundle.protocol.studyId, itemId: item.id });
      setAiDraftMap((prev) => ({ ...prev, [item.id]: res.draftSpec }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate AI draft.');
    } finally {
      setAiDraftingId(null);
    }
  };

  const openEdit = (item: MatchQueueItem, existing?: ReviewRecord) => {
    setEditingItem(item);
    setEditComment(existing?.comment || '');
    setEditSpecText(
      existing?.editedSpec ||
        `FormOID: ${item.proposedSpec.formOid}\nSDTM Domain: ${item.sdtmDomain}\nVariables: ${item.proposedSpec.variables.join(', ')}`
    );
  };

  const pendingReusedCount = bundle.matchQueue.filter(
    (m) => m.matchCategory === 'Reused' && (bundle.reviews[m.id]?.decision ?? 'Pending') === 'Pending'
  ).length;

  return (
    <div className="space-y-5">
      {/* Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-md bg-[#F1F5F9] p-1">
            {(['ALL', 'Reused', 'Modified', 'New'] as const).map((tag) => {
              const count =
                tag === 'ALL'
                  ? bundle.matchQueue.length
                  : bundle.matchQueue.filter((m) => m.matchCategory === tag).length;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTagFilter(tag)}
                  className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    tagFilter === tag
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {tag === 'ALL' ? `All (${count})` : `${matchTagSymbol(tag)} ${tag} (${count})`}
                </button>
              );
            })}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[#475569]">
            <input
              type="checkbox"
              checked={personaOnly}
              onChange={(e) => setPersonaOnly(e.target.checked)}
              className="rounded border-[#CBD5E1] text-[#1D4ED8] focus:ring-[#1D4ED8]"
            />
            Filter for {activePersona} focus
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <span className="text-xs text-[#64748B]">
            Proposed cut-offs: <span className="font-mono text-[#047857]">Reused ≥ 0.85</span> ·{' '}
            <span className="font-mono text-[#B45309]">Modified 0.60–0.84</span> ·{' '}
            <span className="font-mono text-[#B91C1C]">New &lt; 0.60</span>
          </span>
          {pendingReusedCount > 0 && (
            <button
              type="button"
              onClick={handleBulkAccept}
              disabled={busyId === 'BULK'}
              className="whitespace-nowrap shrink-0 rounded-md border border-[#047857] bg-white px-3 py-1.5 text-xs font-medium text-[#047857] transition-colors hover:bg-[#ECFDF5] disabled:opacity-50"
            >
              {busyId === 'BULK' ? 'Saving...' : `Accept ${pendingReusedCount} Reused Items`}
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#991B1B]">
          {errorMsg}
        </div>
      )}

      {/* Review Queue Table */}
      <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
              <th className="px-4 py-3">Protocol Activity / Form</th>
              <th className="whitespace-nowrap px-4 py-3 text-right">Score</th>
              <th className="whitespace-nowrap px-4 py-3">Proposed Tag</th>
              <th className="px-4 py-3">Global Library Match</th>
              <th className="whitespace-nowrap px-4 py-3">Citation &amp; CDISC</th>
              <th className="whitespace-nowrap px-4 py-3">Decision</th>
              <th className="whitespace-nowrap px-4 py-3 text-right">Human Review</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const rev = bundle.reviews[item.id];
              const decision: ReviewDecision = rev?.decision ?? 'Pending';
              const isFocused = focusActivityId === item.activityId;
              const aiDraft = aiDraftMap[item.id];

              return (
                <React.Fragment key={item.id}>
                  <tr
                    className={`border-b border-[#F1F5F9] align-top transition-colors last:border-0 hover:bg-[#F8FAFC] ${
                      isFocused ? 'bg-[#EFF6FF]/60' : ''
                    }`}
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-[#0F172A]">{item.itemName}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[#64748B]">
                        <span>{item.activityId}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.proposedSpec.formOid}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.sdtmDomain}</span>
                      </div>
                      <p className="mt-1.5 max-w-md text-[11.5px] leading-relaxed text-[#475569]">
                        {item.rationale}
                      </p>
                      {(item.matchCategory === 'New' || item.matchCategory === 'Modified') && (
                        <button
                          type="button"
                          onClick={() => handleDraftWithAi(item)}
                          disabled={aiDraftingId === item.id}
                          className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline disabled:opacity-50"
                        >
                          <Sparkles className="h-3 w-3" />
                          {aiDraftingId === item.id
                            ? 'Drafting CDISC spec...'
                            : aiDraft
                              ? 'Refresh AI spec proposal'
                              : 'Draft CDASH/SDTM spec with AI'}
                        </button>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
                      {item.matchScore.toFixed(2)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span className={`font-medium ${matchTagTextClass(item.matchCategory)}`}>
                        {matchTagSymbol(item.matchCategory)} {item.matchCategory}
                      </span>
                      <div className="mt-0.5 text-[10px] text-[#64748B]">Proposed rule</div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="text-[#0F172A]">{item.libraryRefName}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                        {item.libraryRefId ? `${item.libraryRefId} · ${item.libraryWorkbook}` : 'Custom Build Required'}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5">
                      <div className="font-mono text-[11px] text-[#0F172A]">
                        {item.citation.usdmNodeId} · M11 §{item.citation.m11Section}
                      </div>
                      <div
                        className={`mt-1 text-[11px] font-medium ${
                          item.codelistStatus === 'Valid CT'
                            ? 'text-[#047857]'
                            : 'text-[#B45309]'
                        }`}
                      >
                        {item.codelistStatus}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5">
                      <div
                        className={`text-xs font-medium ${
                          decision === 'Accepted'
                            ? 'text-[#047857]'
                            : decision === 'Edited'
                              ? 'text-[#1D4ED8]'
                              : decision === 'Rejected'
                                ? 'text-[#B91C1C]'
                                : 'text-[#64748B]'
                        }`}
                      >
                        {decision}
                      </div>
                      {rev?.persona && (
                        <div className="mt-0.5 text-[11px] text-[#64748B]">
                          by {rev.persona}
                        </div>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDecision(item, 'Accepted')}
                          disabled={busyId === item.id}
                          title="Accept draft item"
                          className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                            decision === 'Accepted'
                              ? 'border-[#047857] bg-[#047857] text-white'
                              : 'border-[#CBD5E1] bg-white text-[#334155] hover:border-[#047857] hover:text-[#047857]'
                          }`}
                        >
                          <Check className="h-3 w-3" />
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(item, rev)}
                          disabled={busyId === item.id}
                          title="Edit specification"
                          className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                            decision === 'Edited'
                              ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                              : 'border-[#CBD5E1] bg-white text-[#334155] hover:border-[#1D4ED8] hover:text-[#1D4ED8]'
                          }`}
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecision(item, 'Rejected')}
                          disabled={busyId === item.id}
                          title="Reject draft item"
                          className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                            decision === 'Rejected'
                              ? 'border-[#B91C1C] bg-[#B91C1C] text-white'
                              : 'border-[#CBD5E1] bg-white text-[#334155] hover:border-[#B91C1C] hover:text-[#B91C1C]'
                          }`}
                        >
                          <X className="h-3 w-3" />
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>

                  {aiDraft && (
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                      <td colSpan={7} className="px-6 py-3">
                        <div className="flex items-start justify-between gap-4">
                          <div className="space-y-1">
                            <div className="text-[11px] font-semibold text-[#1D4ED8]">
                              AI Draft CDASH/SDTM Recommendation (Human Review Required)
                            </div>
                            <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#334155]">
                              {aiDraft}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditSpecText(aiDraft);
                              setEditComment(`Incorporated AI draft spec for ${item.citation.usdmNodeId}.`);
                              setEditingItem(item);
                            }}
                            className="shrink-0 rounded border border-[#1D4ED8] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1D4ED8] hover:bg-[#EFF6FF]"
                          >
                            Apply to Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Edit Spec Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-xl rounded-lg border border-[#CBD5E1] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-3">
              <div>
                <div className="font-mono text-xs text-[#64748B]">
                  {editingItem.citation.usdmNodeId} · M11 §{editingItem.citation.m11Section}
                </div>
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Edit Draft Specification — {editingItem.itemName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#334155]">
                  Proposed Specification Override
                </label>
                <textarea
                  rows={5}
                  value={editSpecText}
                  onChange={(e) => setEditSpecText(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] p-2.5 font-mono text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155]">
                  Reviewer Rationale ({activePersona})
                </label>
                <input
                  type="text"
                  value={editComment}
                  onChange={(e) => setEditComment(e.target.value)}
                  placeholder="Document change rationale for audit trail..."
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDecision(editingItem, 'Edited', editComment, editSpecText)}
                className="rounded-md bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E40AF]"
              >
                Save &amp; Mark Edited
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
