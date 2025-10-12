'use client';

import { useState, useEffect, useCallback } from 'react';
import { EvalWithFilename, EvalResult } from '@/lib/types/evals';
import MessageBubble from './MessageBubble';
import OrderCard from './OrderCard';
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

export default function Evals() {
  const [evals, setEvals] = useState<EvalWithFilename[]>([]);
  const [ciResults, setCiResults] = useState<CIResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [branch, setBranch] = useState<string>('');
  const [expandedEval, setExpandedEval] = useState<string | null>(null);
  const [selectedTrialIndex, setSelectedTrialIndex] = useState<Record<string, number>>({});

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
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchBranchAndLoadData = useCallback(async () => {
    setLoading(true);
    try {
      // First, get the current branch
      const branchResponse = await fetch('/api/git/branch');
      const branchData = await branchResponse.json();

      if (branchData.branch) {
        setBranch(branchData.branch);
        // Then load data with the branch
        await loadData(branchData.branch);
      } else {
        console.error('Failed to get branch:', branchData.error);
      }
    } catch (error) {
      console.error('Error fetching branch:', error);
    } finally {
      setLoading(false);
    }
  }, [loadData]);

  useEffect(() => {
    fetchBranchAndLoadData();
  }, [fetchBranchAndLoadData]);

  const getResultForEval = (evalName: string): EvalResult | undefined => {
    return ciResults?.results?.find(r => r.name === evalName);
  };

  const toggleExpanded = (evalName: string) => {
    setExpandedEval(expandedEval === evalName ? null : evalName);
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center p-12">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-start gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            Evaluations
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            {evals.length} eval example{evals.length !== 1 ? 's' : ''}
          </p>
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
                  branch:
                </span>
                <span className="text-sm font-mono text-gray-900 dark:text-gray-100">
                  {branch}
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
          <button
            onClick={() => loadData(branch)}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors text-sm whitespace-nowrap flex items-center gap-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="23 4 23 10 17 10"></polyline>
              <polyline points="1 20 1 14 7 14"></polyline>
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
            </svg>
            Refresh
          </button>
        </div>
      </div>

      {/* Evals List */}
      <div className="space-y-4">
        {evals.map((evalItem) => {
          const result = getResultForEval(evalItem.name);
          const isExpanded = expandedEval === evalItem.name;

          return (
            <div
              key={evalItem.filename}
              className="border border-gray-300 dark:border-gray-700 rounded-lg overflow-hidden bg-white dark:bg-gray-900"
            >
              {/* Eval Header */}
              <div
                className="p-4 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                onClick={() => toggleExpanded(evalItem.name)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div>
                      <h3 className="font-semibold text-gray-900 dark:text-gray-100">
                        {evalItem.name}
                      </h3>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {result ? (
                      result.passed ? (
                        <span className="px-3 py-1 text-xs font-semibold rounded-full bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-200">
                          PASS
                        </span>
                      ) : (
                        <span className="px-3 py-1 text-xs font-semibold rounded-full bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-200">
                          FAIL
                        </span>
                      )
                    ) : (
                      <span className="px-3 py-1 text-xs font-semibold rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">
                        NO RUN
                      </span>
                    )}
                    <div className="text-gray-400">
                      {isExpanded ? '▼' : '▶'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Expanded Content */}
              {isExpanded && (
                <div className="border-t border-gray-300 dark:border-gray-700 p-4 bg-gray-50 dark:bg-gray-800 space-y-6">
                  {/* Pass Rate Summary */}
                  <div className="bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded-lg p-4">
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
                              {evalItem.passThreshold ?? 80}%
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
                              {evalItem.passThreshold ?? 80}%
                            </div>
                          </div>
                          <div className="border-l border-gray-300 dark:border-gray-600 pl-6">
                            <div className="text-xs text-gray-600 dark:text-gray-400 mb-1">
                              Num Trials
                            </div>
                            <div className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                              {evalItem.numTrials ?? 10}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* First Row: Input & Expected Output */}
                  <div className="grid grid-cols-2 gap-6">
                    {/* Input */}
                    <div>
                      <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                        Input:
                      </h4>
                      <div className="space-y-4">
                        {evalItem.input.map((msg, idx) => (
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
                      <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                        Expected Output:
                      </h4>
                      <div className="bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded p-3">
                        <div className="prose prose-sm dark:prose-invert max-w-none">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {evalItem.expectedOutput}
                          </ReactMarkdown>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Actual Output & Judge Reasoning with Trial Navigation */}
                  {result && result.trials && result.trials.length > 0 ? (
                    <>
                      {/* Trial Navigation and Content - Fused Together */}
                      <div className="border-2 border-gray-300 dark:border-gray-600 rounded-lg overflow-hidden">
                        {/* Trial Navigation Header */}
                        <div className="flex items-center justify-between bg-gray-100 dark:bg-gray-800 border-b-2 border-gray-300 dark:border-gray-600 px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="text-sm text-gray-700 dark:text-gray-300">
                              Seed: <span className="font-mono font-semibold">{result.trials[selectedTrialIndex[evalItem.name] ?? 0].seed}</span>
                            </span>
                            {result.trials[selectedTrialIndex[evalItem.name] ?? 0].passed ? (
                              <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-200">
                                PASS
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-200">
                                FAIL
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="text-sm text-gray-600 dark:text-gray-400">
                              Trial {((selectedTrialIndex[evalItem.name] ?? 0) + 1)} of {result.trials.length}
                            </span>
                            <div className="flex border border-gray-300 dark:border-gray-600 rounded-md overflow-hidden">
                              <button
                                onClick={() => {
                                  const currentIndex = selectedTrialIndex[evalItem.name] ?? 0;
                                  const newIndex = currentIndex > 0 ? currentIndex - 1 : result.trials.length - 1;
                                  setSelectedTrialIndex({ ...selectedTrialIndex, [evalItem.name]: newIndex });
                                }}
                                className="px-3 py-1.5 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 border-r border-gray-300 dark:border-gray-600 text-sm font-medium transition-colors"
                                title="Previous trial"
                              >
                                ←
                              </button>
                              <button
                                onClick={() => {
                                  const currentIndex = selectedTrialIndex[evalItem.name] ?? 0;
                                  const newIndex = currentIndex < result.trials.length - 1 ? currentIndex + 1 : 0;
                                  setSelectedTrialIndex({ ...selectedTrialIndex, [evalItem.name]: newIndex });
                                }}
                                className="px-3 py-1.5 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 text-sm font-medium transition-colors"
                                title="Next trial"
                              >
                                →
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Trial Content */}
                        {(() => {
                          const currentTrial = result.trials[selectedTrialIndex[evalItem.name] ?? 0];
                          return (
                            <div className="p-4">
                            {currentTrial.error ? (
                              <div className="bg-red-100 dark:bg-red-900/30 border border-red-300 dark:border-red-800 rounded p-3">
                                <p className="text-sm text-red-800 dark:text-red-200">
                                  Error: {currentTrial.error}
                                </p>
                              </div>
                            ) : (
                              <div className="grid grid-cols-2 gap-6">
                                {/* Actual Output */}
                                <div>
                                  <div className="flex items-center gap-2 mb-2">
                                    <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                                      Actual Output:
                                    </h4>
                                    {currentTrial.agentCacheStatus === 'HIT' && (
                                      <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
                                        Cached
                                      </span>
                                    )}
                                  </div>
                                  <div className="space-y-4">
                                    {/* Render tool calls if present */}
                                    {currentTrial.toolCalls && currentTrial.toolCalls.length > 0 && (
                                      <div className="space-y-3">
                                        {currentTrial.toolCalls.map((toolCall, idx) => {
                                          if (toolCall.name === 'getOrderInfo') {
                                            return (
                                              <div key={idx} className="max-w-[80%]">
                                                <OrderCard data={toolCall.data} />
                                              </div>
                                            );
                                          }
                                          return null;
                                        })}
                                      </div>
                                    )}
                                    {/* Render text content */}
                                    {currentTrial.actualResponse && (
                                      <MessageBubble
                                        role="assistant"
                                        content={currentTrial.actualResponse}
                                        hideTraceLoading={true}
                                      />
                                    )}
                                  </div>
                                </div>

                                {/* Judge Reasoning */}
                                <div>
                                  <div className="flex items-center gap-2 mb-2">
                                    <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                                      Judge Reasoning:
                                    </h4>
                                    {currentTrial.judgeCacheStatus === 'HIT' && (
                                      <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
                                        Cached
                                      </span>
                                    )}
                                  </div>
                                  <div className="bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded p-3">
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
                    </>
                  ) : (
                    <div className="bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded p-3">
                      <p className="text-sm text-gray-500 dark:text-gray-500 italic">
                        No eval run available. Run evals to see actual output and judge reasoning.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
