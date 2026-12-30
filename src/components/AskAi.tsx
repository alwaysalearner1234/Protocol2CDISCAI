import React, { useState } from 'react';
import { ArrowRight, Send } from 'lucide-react';
import { PersonaId, StudyBundle } from '../types';
import { askKnowledgeGraphAi, AskAiResponse } from '../api';
import { PERSONAS } from '../personas';

interface AskAiProps {
  bundle: StudyBundle;
  activePersona: PersonaId;
}

interface ChatEntry {
  question: string;
  persona: PersonaId;
  response?: AskAiResponse;
  error?: string;
}

export const AskAi: React.FC<AskAiProps> = ({ bundle, activePersona }) => {
  const [question, setQuestion] = useState('');
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const askQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setQuestion('');

    try {
      const res = await askKnowledgeGraphAi({
        studyId: bundle.protocol.studyId,
        persona: activePersona,
        question: trimmed,
      });
      setEntries((prev) => [{ question: trimmed, persona: activePersona, response: res }, ...prev]);
    } catch (err) {
      setEntries((prev) => [
        {
          question: trimmed,
          persona: activePersona,
          error: err instanceof Error ? err.message : 'Unable to reach AI assistant.',
        },
        ...prev,
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    askQuestion(question);
  };

  const suggestions = PERSONAS[activePersona].sampleQuestions;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
      <div className="space-y-5">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Graph-Grounded Cited Q&amp;A ({activePersona} Lens)
          </h2>
          <p className="mt-1 text-xs text-[#475569]">
            Ask questions over <span className="font-mono font-medium text-[#0F172A]">{bundle.protocol.protocolNumber} v{bundle.protocol.version}</span>. Answers are strictly grounded in the Study Knowledge Graph and return exact USDM node IDs and ICH M11 section citations.
          </p>

          <form onSubmit={handleSubmit} className="mt-4 flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={`Ask as ${PERSONAS[activePersona].roleTitle}...`}
              className="flex-1 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !question.trim()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {loading ? 'Answering...' : 'Ask'}
            </button>
          </form>
        </div>

        {/* Responses */}
        <div className="space-y-4">
          {entries.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center text-xs text-[#64748B]">
              Select a suggested prompt on the right or type your own question about endpoints, reuse tags, edit checks, SDTM mappings, or amendments.
            </div>
          ) : (
            entries.map((entry, idx) => (
              <article key={idx} className="space-y-4 rounded-lg border border-[#E2E8F0] bg-white p-5">
                <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2.5 text-xs">
                  <span className="font-semibold text-[#0F172A]">{entry.question}</span>
                  <span className="shrink-0 font-mono text-[11px] text-[#64748B]">{entry.persona}</span>
                </div>

                {entry.error ? (
                  <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]">
                    {entry.error}
                  </div>
                ) : entry.response ? (
                  <div className="space-y-4">
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#1E293B]">
                      {entry.response.answer}
                    </p>

                    <div className="rounded-md bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#334155]">
                      <span className="font-semibold text-[#0F172A]">{entry.persona} takeaway: </span>
                      {entry.response.personaNote}
                    </div>

                    {entry.response.citations.length > 0 && (
                      <div className="space-y-1.5 border-t border-[#E2E8F0] pt-3">
                        <div className="text-[11px] font-semibold text-[#475569]">Exact Source Citations</div>
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {entry.response.citations.map((c, ci) => (
                            <div key={ci} className="rounded border border-[#E2E8F0] px-2.5 py-1.5 text-[11px]">
                              <div className="font-mono font-medium text-[#1D4ED8]">
                                {c.usdmNodeId} · M11 §{c.m11Section}
                              </div>
                              <div className="text-[#475569]">{c.reason}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {entry.response.followUps.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {entry.response.followUps.map((f, fi) => (
                          <button
                            key={fi}
                            type="button"
                            onClick={() => askQuestion(f)}
                            className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] text-[#334155] hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
                          >
                            {f}
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : null}
              </article>
            ))
          )}
        </div>
      </div>

      {/* Sidebar Prompts */}
      <aside className="space-y-3 rounded-lg border border-[#E2E8F0] bg-white p-5 self-start">
        <h3 className="text-xs font-semibold text-[#0F172A]">
          Suggested Prompts for {activePersona}
        </h3>
        <div className="space-y-2">
          {suggestions.map((s, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => askQuestion(s)}
              disabled={loading}
              className="flex w-full items-start justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-left text-xs text-[#334155] transition-colors hover:border-[#1D4ED8] hover:bg-white hover:text-[#0F172A] disabled:opacity-50"
            >
              <span>{s}</span>
              <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B]" />
            </button>
          ))}
        </div>
        <div className="border-t border-[#E2E8F0] pt-3 text-[11px] leading-relaxed text-[#64748B]">
          AI responses are draft decision support only. Match-score cut-offs (≥0.85 Reused / 0.60–0.84 Modified / &lt;0.60 New) remain proposed until approved by the CDO Standards Committee.
        </div>
      </aside>
    </div>
  );
};
