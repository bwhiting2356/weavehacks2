'use client';

import { useState, useEffect, useCallback } from 'react';
import { EvalWithFilename, EvalResult } from '@/lib/types/evals';
import MessageBubble from './MessageBubble';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface CIResults {
  hasResults: boolean;
  runUrl?: string;
  status?: string;
  createdAt?: string;
  results?: EvalResult[];
  message?: string;
  error?: string;
}

interface Scenario {
  key: string;
  name: string;
  description: string;
}

interface EvalsProps {
  branch: string;
}

export default function Evals({ branch }: EvalsProps) {
  const [evals, setEvals] = useState<EvalWithFilename[]>([]);
  const [ciResults, setCiResults] = useState<CIResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedEval, setSelectedEval] = useState<EvalWithFilename | null>(null);
  const [selectedTrialIndex, setSelectedTrialIndex] = useState<Record<string, number>>({});
  const [scenarios, setScenarios] = useState<Scenario[]>([]);

  const loadData = useCallback(async (branchName: string) => {
    if (!branchName) return;

    setLoading(true);
    try {
      // Load evals from file system
      const evalsResponse = await fetch('/api/evals/list');
      const evalsData = await evalsResponse.json();
      setEvals(evalsData.evals || []);

      // Load CI results for current branch
      const resultsResponse = await fetch(`/api/evals/results?branch=${branchName}`);
      const resultsData = await resultsResponse.json();
      setCiResults(resultsData);

      // Load available scenarios
      const scenariosResponse = await fetch('/api/scenarios');
      const scenariosData = await scenariosResponse.json();
      setScenarios(scenariosData.scenarios || []);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (branch) {
      loadData(branch);
    }
  }, [branch, loadData]);

  const getResultForEval = (evalName: string): EvalResult | undefined => {
    return ciResults?.results?.find(r => r.name === evalName);
  };

  const openDrawer = (evalItem: EvalWithFilename) => {
    setSelectedEval(evalItem);
  };

  const closeDrawer = () => {
    setSelectedEval(null);
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center p-12">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col">
      {/* Header */}
      <div className="flex justify-between items-center gap-4 p-6 border-b border-gray-300 dark:border-gray-700">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            Evaluations
          </h1>
        </div>
        <div className="flex items-center gap-4">
          {!ciResults?.hasResults ? (
            <p className="text-sm text-yellow-800 dark:text-yellow-200">
              {ciResults?.message || 'No CI results found for this branch'}
            </p>
          ) : (
            <div className="bg-gray-100 dark:bg-gray-800 rounded-lg px-3 py-2 border border-gray-300 dark:border-gray-700">
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-600 dark:text-gray-400">
                  {evals.length} example{evals.length !== 1 ? 's' : ''}
                </span>
                <span className="text-sm text-gray-600 dark:text-gray-400">•</span>
                {ciResults.status === 'success' ? (
                  <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-200">
                    PASS
                  </span>
                ) : ciResults.status === 'failure' ? (
                  <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-200">
                    FAIL
                  </span>
                ) : (
                  <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-200">
                    {ciResults.status?.toUpperCase() || 'UNKNOWN'}
                  </span>
                )}
                {ciResults.createdAt && (
                  <>
                    <span className="text-sm text-gray-600 dark:text-gray-400">•</span>
                    <span className="text-sm text-gray-600 dark:text-gray-400">
                      {new Date(ciResults.createdAt).toLocaleString()}
                    </span>
                  </>
                )}
                {ciResults.runUrl && (
                  <a
                    href={ciResults.runUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-1 p-2 bg-gray-700 text-white rounded hover:bg-gray-600 transition-colors flex items-center"
                    title="View on GitHub"
                    aria-label="View on GitHub"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                      <polyline points="15 3 21 3 21 9"></polyline>
                      <line x1="10" y1="14" x2="21" y2="3"></line>
                    </svg>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto p-6">
        <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-300 dark:border-gray-700 overflow-hidden shadow-sm">
          <table className="w-full border-collapse">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr className="border-b border-gray-300 dark:border-gray-700">
                <th className="text-left px-6 py-4 text-sm font-semibold text-gray-900 dark:text-gray-100 uppercase tracking-wide">
                  Name
                </th>
                <th className="text-left px-6 py-4 text-sm font-semibold text-gray-900 dark:text-gray-100 uppercase tracking-wide">
                  Scenario
                </th>
                <th className="text-center px-6 py-4 text-sm font-semibold text-gray-900 dark:text-gray-100 uppercase tracking-wide">
                  Status
                </th>
                <th className="text-center px-6 py-4 text-sm font-semibold text-gray-900 dark:text-gray-100 uppercase tracking-wide">
                  Pass Rate
                </th>
                <th className="text-center px-6 py-4 text-sm font-semibold text-gray-900 dark:text-gray-100 uppercase tracking-wide">
                  Trials
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
              {evals.map((evalItem, index) => {
                const result = getResultForEval(evalItem.name);
                const scenario = scenarios.find(s => s.key === evalItem.scenario);

                return (
                  <tr
                    key={evalItem.filename}
                    onClick={() => openDrawer(evalItem)}
                    className={`
                      group cursor-pointer transition-all duration-150
                      hover:bg-blue-50 dark:hover:bg-blue-950/30
                      hover:shadow-sm
                      ${selectedEval?.filename === evalItem.filename ? 'bg-blue-50 dark:bg-blue-950/30' : 'bg-white dark:bg-gray-900'}
                    `}
                  >
                    <td className="px-6 py-4 text-sm font-medium text-gray-900 dark:text-gray-100 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                      {evalItem.name}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                      {scenario?.name || evalItem.scenario || '-'}
                    </td>
                    <td className="px-6 py-4 text-center">
                      {result ? (
                        result.passed ? (
                          <span className="inline-flex items-center px-3 py-1 text-xs font-semibold rounded-full bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-200 border border-green-200 dark:border-green-800">
                            PASS
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-3 py-1 text-xs font-semibold rounded-full bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-800">
                            FAIL
                          </span>
                        )
                      ) : (
                        <span className="inline-flex items-center px-3 py-1 text-xs font-semibold rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700">
                          NO RUN
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-center text-sm font-medium">
                      {result && result.trials && result.trials.length > 0 ? (
                        <span className={result.passed ? 'text-green-600 dark:text-green-400 font-semibold' : 'text-red-600 dark:text-red-400 font-semibold'}>
                          {result.passRate.toFixed(1)}%
                        </span>
                      ) : (
                        <span className="text-gray-400 dark:text-gray-500">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-center text-sm text-gray-600 dark:text-gray-400 font-medium">
                      {result && result.trials && result.trials.length > 0 ? (
                        `${result.trials.filter((r: any) => r.passed).length} / ${result.trials.length}`
                      ) : (
                        <span className="text-gray-400 dark:text-gray-500">-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Drawer */}
      {selectedEval && (
        <>
          {/* Overlay */}
          <div
            className="fixed inset-0 bg-black bg-opacity-50 z-40"
            onClick={closeDrawer}
          />

          {/* Drawer Panel */}
          <div className="fixed top-0 right-0 h-full w-2/3 bg-white dark:bg-gray-900 shadow-2xl z-50 overflow-hidden flex flex-col">
            {/* Drawer Header */}
            <div className="flex items-center justify-between p-6 border-b border-gray-300 dark:border-gray-700">
              <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                {selectedEval.name}
              </h2>
              <button
                onClick={closeDrawer}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded transition-colors"
                aria-label="Close drawer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </div>

            {/* Drawer Content */}
            <div className="flex-1 overflow-auto p-6 space-y-6">
              {(() => {
                const result = getResultForEval(selectedEval.name);

                return (
                  <>
                    {/* Pass Rate Summary */}
                    <div className="bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg p-4">
                      <div className="flex items-center gap-6">
                        {result && result.trials && result.trials.length > 0 ? (
                          <>
                            <div>
                              <div className="text-xs text-gray-600 dark:text-gray-400 mb-1">
                                Pass Rate
                              </div>
                              <div className="text-lg font-bold">
                                <span className={result.passed ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}>
                                  {result.passRate.toFixed(1)}%
                                </span>
                              </div>
                            </div>
                            <div className="border-l border-gray-300 dark:border-gray-600 pl-6">
                              <div className="text-xs text-gray-600 dark:text-gray-400 mb-1">
                                Trials Passed
                              </div>
                              <div className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                                {result.trials.filter((r: any) => r.passed).length} / {result.trials.length}
                              </div>
                            </div>
                            <div className="border-l border-gray-300 dark:border-gray-600 pl-6">
                              <div className="text-xs text-gray-600 dark:text-gray-400 mb-1">
                                Threshold
                              </div>
                              <div className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                                {selectedEval.passThreshold ?? 80}%
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            <div>
                              <div className="text-xs text-gray-600 dark:text-gray-400 mb-1">
                                Threshold
                              </div>
                              <div className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                                {selectedEval.passThreshold ?? 80}%
                              </div>
                            </div>
                            <div className="border-l border-gray-300 dark:border-gray-600 pl-6">
                              <div className="text-xs text-gray-600 dark:text-gray-400 mb-1">
                                Num Trials
                              </div>
                              <div className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                                {selectedEval.numTrials ?? 10}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Input & Expected Output - Side by Side */}
                    <div className="grid grid-cols-3 gap-6">
                      {/* Input */}
                      <div className="col-span-2">
                        <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
                          Input:
                        </h4>
                        {/* Test Scenario */}
                        {selectedEval.scenario && scenarios.length > 0 && (
                          <>
                            <div className="flex items-center gap-2 mb-3">
                              <label className="text-xs font-medium text-gray-700 dark:text-gray-300">
                                Test Scenario:
                              </label>
                              <input
                                type="text"
                                value={scenarios.find(s => s.key === selectedEval.scenario)?.name || selectedEval.scenario}
                                readOnly
                                className="text-sm px-2 py-1 border border-gray-300 dark:border-gray-600 rounded bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 cursor-default w-auto"
                                title={scenarios.find(s => s.key === selectedEval.scenario)?.description}
                                size={scenarios.find(s => s.key === selectedEval.scenario)?.name?.length || selectedEval.scenario?.length || 20}
                              />
                            </div>
                            <hr className="border-t border-gray-300 dark:border-gray-600 mb-4" />
                          </>
                        )}
                        <div className="space-y-4">
                          {selectedEval.input.map((msg, idx) => (
                            <MessageBubble
                              key={idx}
                              role={msg.role}
                              content={msg.content}
                              hideTraceLoading={true}
                            />
                          ))}
                        </div>
                      </div>

                      {/* Expected Output */}
                      <div>
                        <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
                          Expected Output:
                        </h4>
                        <div className="bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded p-3">
                          <div className="prose prose-sm dark:prose-invert max-w-none">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {selectedEval.expectedOutput}
                            </ReactMarkdown>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Actual Output & Judge Reasoning with Trial Navigation */}
                    {result && result.trials && result.trials.length > 0 ? (
                      <div className="bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg overflow-hidden shadow-sm">
                        {/* Trial Navigation Header */}
                        <div className="flex items-center justify-between bg-gradient-to-r from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-850 border-b border-gray-300 dark:border-gray-600 px-6 py-4">
                          <div className="flex items-center gap-3">
                            <span className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                              Trial
                            </span>
                            <span className="font-mono font-bold text-gray-900 dark:text-gray-100 text-sm px-3 py-1 bg-white dark:bg-gray-900 rounded border border-gray-300 dark:border-gray-600">
                              {result.trials[selectedTrialIndex[selectedEval.name] ?? 0].seed}
                            </span>
                            {result.trials[selectedTrialIndex[selectedEval.name] ?? 0].passed ? (
                              <span className="inline-flex items-center px-3 py-1 text-xs font-semibold rounded-full bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-200 border border-green-200 dark:border-green-800">
                                PASS
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-3 py-1 text-xs font-semibold rounded-full bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-800">
                                FAIL
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="text-sm font-medium text-gray-600 dark:text-gray-400">
                              {((selectedTrialIndex[selectedEval.name] ?? 0) + 1)} of {result.trials.length}
                            </span>
                            <div className="flex shadow-sm rounded-md overflow-hidden">
                              <button
                                onClick={() => {
                                  const currentIndex = selectedTrialIndex[selectedEval.name] ?? 0;
                                  const newIndex = currentIndex > 0 ? currentIndex - 1 : result.trials.length - 1;
                                  setSelectedTrialIndex({ ...selectedTrialIndex, [selectedEval.name]: newIndex });
                                }}
                                className="px-4 py-2 bg-white dark:bg-gray-800 hover:bg-blue-50 dark:hover:bg-blue-950/30 text-gray-700 dark:text-gray-300 hover:text-blue-700 dark:hover:text-blue-400 border border-r-0 border-gray-300 dark:border-gray-600 text-sm font-medium transition-all"
                                title="Previous trial"
                              >
                                ←
                              </button>
                              <button
                                onClick={() => {
                                  const currentIndex = selectedTrialIndex[selectedEval.name] ?? 0;
                                  const newIndex = currentIndex < result.trials.length - 1 ? currentIndex + 1 : 0;
                                  setSelectedTrialIndex({ ...selectedTrialIndex, [selectedEval.name]: newIndex });
                                }}
                                className="px-4 py-2 bg-white dark:bg-gray-800 hover:bg-blue-50 dark:hover:bg-blue-950/30 text-gray-700 dark:text-gray-300 hover:text-blue-700 dark:hover:text-blue-400 border border-gray-300 dark:border-gray-600 text-sm font-medium transition-all"
                                title="Next trial"
                              >
                                →
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Trial Content */}
                        {(() => {
                          const currentTrial = result.trials[selectedTrialIndex[selectedEval.name] ?? 0];
                          return (
                            <div className="p-6">
                              {currentTrial.error ? (
                                <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-500 dark:border-red-700 rounded-r p-4">
                                  <div className="flex items-start gap-3">
                                    <svg className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
                                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                                    </svg>
                                    <div>
                                      <h5 className="text-sm font-semibold text-red-800 dark:text-red-200 mb-1">Error</h5>
                                      <p className="text-sm text-red-700 dark:text-red-300">
                                        {currentTrial.error}
                                      </p>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <div className="grid grid-cols-3 gap-6">
                                  {/* Actual Output */}
                                  <div className="col-span-2">
                                    <div className="flex items-center gap-2 mb-3">
                                      <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100 uppercase tracking-wide">
                                        Actual Output
                                      </h4>
                                      {currentTrial.agentCacheStatus === 'HIT' && (
                                        <span className="inline-flex items-center px-2.5 py-0.5 text-xs font-medium rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                          Cached
                                        </span>
                                      )}
                                    </div>
                                    <div className="bg-gray-50 dark:bg-gray-850 rounded-lg p-4 border border-gray-200 dark:border-gray-700">
                                      <MessageBubble
                                        role="assistant"
                                        content={currentTrial.actualResponse}
                                        hideTraceLoading={true}
                                        toolCall={currentTrial.toolCalls?.[0]}
                                      />
                                    </div>
                                  </div>

                                  {/* Judge Reasoning */}
                                  <div>
                                    <div className="flex items-center gap-2 mb-3">
                                      <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100 uppercase tracking-wide">
                                        Judge Reasoning
                                      </h4>
                                      {currentTrial.judgeCacheStatus === 'HIT' && (
                                        <span className="inline-flex items-center px-2.5 py-0.5 text-xs font-medium rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                          Cached
                                        </span>
                                      )}
                                    </div>
                                    <div className="bg-gray-50 dark:bg-gray-850 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
                                      <div className="prose prose-sm dark:prose-invert max-w-none">
                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                          {currentTrial.judgeReasoning}
                                        </ReactMarkdown>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    ) : (
                      <div className="bg-gray-50 dark:bg-gray-850 border border-gray-300 dark:border-gray-700 rounded-lg p-6 text-center">
                        <svg className="w-12 h-12 text-gray-400 dark:text-gray-600 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">
                          No eval run available
                        </p>
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                          Run evals to see actual output and judge reasoning
                        </p>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
