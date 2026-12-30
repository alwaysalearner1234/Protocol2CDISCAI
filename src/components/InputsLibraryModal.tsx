import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, FileText, Play, Upload, X, XCircle } from 'lucide-react';
import { EvaluationSuiteReport, GlobalLibraryWorkbook } from '../types';
import { fetchGlobalLibrary, runEvaluationSuite, triggerFileDownload, uploadProtocolAsset } from '../api';

interface InputsLibraryModalProps {
  open: boolean;
  initialSection?: 'library' | 'upload' | 'eval';
  onClose: () => void;
  onStudyUploaded: (studyId: string) => void;
}

export const InputsLibraryModal: React.FC<InputsLibraryModalProps> = ({
  open,
  initialSection = 'library',
  onClose,
  onStudyUploaded,
}) => {
  const [section, setSection] = useState<'library' | 'upload' | 'eval'>(initialSection);
  const [workbooks, setWorkbooks] = useState<GlobalLibraryWorkbook[]>([]);
  const [activeWbKey, setActiveWbKey] = useState<GlobalLibraryWorkbook['key']>('ecrf');
  const [evalReport, setEvalReport] = useState<EvaluationSuiteReport | null>(null);
  const [evalLoading, setEvalLoading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [docxResult, setDocxResult] = useState<{
    fileName: string;
    wordCount: number;
    detectedSections: Array<{ section: string; heading: string; excerpt: string }>;
  } | null>(null);
  const [xlsxResult, setXlsxResult] = useState<{
    fileName: string;
    sheetNames: string[];
    rowCount: number;
  } | null>(null);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection, open]);

  useEffect(() => {
    if (!open || workbooks.length > 0) return;
    fetchGlobalLibrary().then(setWorkbooks).catch(() => {});
  }, [open, workbooks.length]);

  if (!open) return null;

  const activeWorkbook = workbooks.find((w) => w.key === activeWbKey) ?? workbooks[0];

  const handleRunEval = async () => {
    setEvalLoading(true);
    try {
      const report = await runEvaluationSuite();
      setEvalReport(report);
    } finally {
      setEvalLoading(false);
    }
  };

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
    fileType: 'usdm_json' | 'm11_docx' | 'library_xlsx'
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadStatus(`Parsing ${file.name}...`);
    setUploadError(null);
    setDocxResult(null);
    setXlsxResult(null);

    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const resultStr = String(reader.result || '');
        const base64 = resultStr.includes(',') ? resultStr.split(',')[1] : resultStr;
        try {
          const res = await uploadProtocolAsset({
            fileName: file.name,
            fileType,
            contentBase64: base64,
          });
          if (fileType === 'usdm_json' && typeof res.studyId === 'string') {
            setUploadStatus(`Ingested USDM v4 protocol "${res.studyId}" and rebuilt Knowledge Graph.`);
            onStudyUploaded(res.studyId);
          } else if (fileType === 'm11_docx') {
            setDocxResult({
              fileName: file.name,
              wordCount: Number(res.wordCount || 0),
              detectedSections: (res.detectedSections as Array<{ section: string; heading: string; excerpt: string }>) || [],
            });
            setUploadStatus(`Extracted ${String(res.wordCount || 0)} words from ICH M11 Word file.`);
          } else {
            setXlsxResult({
              fileName: file.name,
              sheetNames: (res.sheetNames as string[]) || [],
              rowCount: Number(res.rowCount || 0),
            });
            setUploadStatus(`Parsed ${String(res.rowCount || 0)} rows from Global Library workbook.`);
          }
        } catch (err) {
          setUploadError(err instanceof Error ? err.message : 'Upload failed');
          setUploadStatus(null);
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not read file');
      setUploadStatus(null);
    }
    event.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-[#CBD5E1] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Inputs, Global Library v1.1 &amp; Evaluation Suite
            </h2>
            <p className="text-xs text-[#64748B]">
              7 synthetic CDISC Global Library templates · Live USDM / M11 / Excel ingestion · 4-pillar verification tests
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-nav */}
        <div className="flex items-center gap-1 border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-2">
          {(
            [
              { id: 'library', label: '7 Global Library Workbooks' },
              { id: 'upload', label: 'Upload Protocol Inputs' },
              { id: 'eval', label: 'Automated Evaluation Suite' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                section === tab.id
                  ? 'bg-white text-[#1D4ED8] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-6">
          {section === 'library' && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-[240px_1fr]">
              <div className="space-y-1">
                {workbooks.map((wb) => (
                  <button
                    key={wb.key}
                    type="button"
                    onClick={() => setActiveWbKey(wb.key)}
                    className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition-colors ${
                      activeWbKey === wb.key
                        ? 'bg-[#EFF6FF] font-medium text-[#1D4ED8]'
                        : 'text-[#334155] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <span className="truncate">{wb.title}</span>
                    <span className="ml-2 font-mono text-[11px] tabular-nums text-[#64748B]">
                      {wb.rowCount}
                    </span>
                  </button>
                ))}
              </div>

              {activeWorkbook && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-3">
                    <div>
                      <div className="font-mono text-xs text-[#64748B]">
                        {activeWorkbook.fileName} · {activeWorkbook.version}
                      </div>
                      <h3 className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                        {activeWorkbook.title}
                      </h3>
                      <p className="mt-1 text-xs text-[#475569]">{activeWorkbook.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => triggerFileDownload(`/api/library/export/${activeWorkbook.key}`)}
                      className="flex shrink-0 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download .xlsx
                    </button>
                  </div>

                  <div className="overflow-x-auto rounded-md border border-[#E2E8F0]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                          {activeWorkbook.columns.map((col) => (
                            <th key={col} className="whitespace-nowrap px-3 py-2 font-medium text-[#475569]">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {activeWorkbook.rows.map((row, idx) => (
                          <tr key={idx} className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#F8FAFC]">
                            {activeWorkbook.columns.map((col) => (
                              <td key={col} className="px-3 py-2 text-[#0F172A]">
                                {String(row[col] ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {section === 'upload' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <label className="flex cursor-pointer flex-col justify-between rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/40">
                  <div>
                    <Upload className="h-5 w-5 text-[#1D4ED8]" />
                    <h3 className="mt-3 text-sm font-semibold text-[#0F172A]">USDM v4 Protocol (.json)</h3>
                    <p className="mt-1 text-xs text-[#475569]">
                      Ingests a CDISC USDM v4 JSON file and builds a live Knowledge Graph, match queue, and exports.
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-medium text-[#1D4ED8]">Select .json file</span>
                  <input
                    type="file"
                    accept=".json"
                    onChange={(e) => handleFileChange(e, 'usdm_json')}
                    className="sr-only"
                  />
                </label>

                <label className="flex cursor-pointer flex-col justify-between rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/40">
                  <div>
                    <FileText className="h-5 w-5 text-[#1D4ED8]" />
                    <h3 className="mt-3 text-sm font-semibold text-[#0F172A]">ICH M11 Word (.docx)</h3>
                    <p className="mt-1 text-xs text-[#475569]">
                      Parses real `.docx` protocol narrative sections and excerpts for citation mapping.
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-medium text-[#1D4ED8]">Select .docx file</span>
                  <input
                    type="file"
                    accept=".docx"
                    onChange={(e) => handleFileChange(e, 'm11_docx')}
                    className="sr-only"
                  />
                </label>

                <label className="flex cursor-pointer flex-col justify-between rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/40">
                  <div>
                    <FileSpreadsheet className="h-5 w-5 text-[#1D4ED8]" />
                    <h3 className="mt-3 text-sm font-semibold text-[#0F172A]">Global Library (.xlsx)</h3>
                    <p className="mt-1 text-xs text-[#475569]">
                      Validates and previews sheets inside any uploaded Global Library Excel workbook.
                    </p>
                  </div>
                  <span className="mt-4 text-xs font-medium text-[#1D4ED8]">Select .xlsx file</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={(e) => handleFileChange(e, 'library_xlsx')}
                    className="sr-only"
                  />
                </label>
              </div>

              {uploadStatus && (
                <div className="rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-xs text-[#065F46]">
                  {uploadStatus}
                </div>
              )}
              {uploadError && (
                <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
                  {uploadError}
                </div>
              )}

              {docxResult && (
                <div className="space-y-2 border-t border-[#E2E8F0] pt-4">
                  <h4 className="text-xs font-semibold text-[#0F172A]">
                    Parsed ICH M11 Sections ({docxResult.fileName} · {docxResult.wordCount} words)
                  </h4>
                  <div className="space-y-2">
                    {docxResult.detectedSections.length > 0 ? (
                      docxResult.detectedSections.map((sec, i) => (
                        <div key={i} className="rounded border border-[#E2E8F0] px-3 py-2 text-xs">
                          <div className="font-mono font-medium text-[#1D4ED8]">
                            §{sec.section} {sec.heading}
                          </div>
                          <p className="mt-0.5 text-[#475569]">{sec.excerpt}</p>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-[#64748B]">
                        Document extracted cleanly. No numbered section headings matched `X.Y Title` format.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {xlsxResult && (
                <div className="border-t border-[#E2E8F0] pt-4 text-xs text-[#334155]">
                  Parsed workbook <span className="font-mono font-medium">{xlsxResult.fileName}</span> · Sheets:{' '}
                  <span className="font-mono">{xlsxResult.sheetNames.join(', ')}</span> ·{' '}
                  <span className="font-mono tabular-nums">{xlsxResult.rowCount}</span> rows in first sheet.
                </div>
              )}
            </div>
          )}

          {section === 'eval' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    4-Pillar Automated Verification Suite
                  </h3>
                  <p className="mt-0.5 text-xs text-[#475569]">
                    Executes deterministic checks for Collation List Match (`PROS-302` &amp; `MAL-203`), Reuse Tag Cut-Offs (`0.85` / `0.60`), Schema &amp; CDISC CT Pass, and Lineage &amp; Diff Recall (`CARD-501 v1.0 → v2.0`).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRunEval}
                  disabled={evalLoading}
                  className="flex shrink-0 items-center gap-2 rounded-md bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5" />
                  {evalLoading ? 'Running tests...' : 'Run Verification Suite'}
                </button>
              </div>

              {evalReport ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-6 border-b border-[#E2E8F0] pb-4 text-xs">
                    <div>
                      <div className="text-[#64748B]">Pass Rate</div>
                      <div className="font-mono text-2xl font-semibold tabular-nums text-[#047857]">
                        {evalReport.passRatePct}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">Assertions Passed</div>
                      <div className="font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
                        {evalReport.passedTests}/{evalReport.totalTests}
                      </div>
                    </div>
                    <div className="text-[#64748B]">
                      Last run: <span className="font-mono">{new Date(evalReport.runAt).toLocaleTimeString()}</span>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-md border border-[#E2E8F0]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                          <th className="px-3 py-2 font-medium text-[#475569]">Suite</th>
                          <th className="px-3 py-2 font-medium text-[#475569]">Assertion</th>
                          <th className="px-3 py-2 font-medium text-[#475569]">Result</th>
                          <th className="px-3 py-2 font-medium text-[#475569]">Metric</th>
                          <th className="px-3 py-2 font-medium text-[#475569]">Details</th>
                        </tr>
                      </thead>
                      <tbody>
                        {evalReport.results.map((r, i) => (
                          <tr key={i} className="border-b border-[#F1F5F9] last:border-0">
                            <td className="whitespace-nowrap px-3 py-2.5 text-[#475569]">{r.suite}</td>
                            <td className="px-3 py-2.5 font-medium text-[#0F172A]">{r.testName}</td>
                            <td className="whitespace-nowrap px-3 py-2.5">
                              {r.passed ? (
                                <span className="inline-flex items-center gap-1 font-medium text-[#047857]">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  PASS
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 font-medium text-[#B91C1C]">
                                  <XCircle className="h-3.5 w-3.5" />
                                  FAIL
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums text-[#334155]">
                              {r.metricLabel}
                            </td>
                            <td className="px-3 py-2.5 text-[#475569]">{r.details}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-12 text-center text-xs text-[#475569]">
                  Click <strong>Run Verification Suite</strong> to execute all automated CDISC, Collation List, threshold boundary, and Amendment Diff checks live.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
