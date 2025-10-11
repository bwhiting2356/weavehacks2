'use client';

import { useState, useEffect } from 'react';
import { EvalWithFilename, EvalResult } from '@/lib/types/evals';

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

  useEffect(() => {
    fetchBranchAndLoadData();
  }, []);

  const fetchBranchAndLoadData = async () => {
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
  };

  const loadData = async (branchName: string = branch) => {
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
  };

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
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            Evaluations
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            {evals.length} eval{evals.length !== 1 ? 's' : ''} found
          </p>
        </div>
        <button
          onClick={() => loadData(branch)}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors text-sm"
        >
          Refresh
        </button>
      </div>

      {/* CI Results Status */}
      {ciResults?.hasResults && (
        <div className="bg-gray-100 dark:bg-gray-800 rounded-lg p-4 border border-gray-300 dark:border-gray-700">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-gray-900 dark:text-gray-100">
                CI Results for branch: {branch}
              </h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                Status: <span className={`font-medium ${
                  ciResults.status === 'success'
                    ? 'text-green-600 dark:text-green-400'
                    : ciResults.status === 'failure'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-yellow-600 dark:text-yellow-400'
                }`}>
                  {ciResults.status}
                </span>
              </p>
              {ciResults.createdAt && (
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Run at: {new Date(ciResults.createdAt).toLocaleString()}
                </p>
              )}
            </div>
            {ciResults.runUrl && (
              <a
                href={ciResults.runUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600 transition-colors text-sm"
              >
                View on GitHub
              </a>
            )}
          </div>
        </div>
      )}

      {!ciResults?.hasResults && (
        <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4">
          <p className="text-yellow-800 dark:text-yellow-200">
            {ciResults?.message || 'No CI results found for this branch'}
          </p>
        </div>
      )}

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
                      {result ? (
                        result.passed ? (
                          <span className="text-green-600 dark:text-green-400 text-xl">✅</span>
                        ) : (
                          <span className="text-red-600 dark:text-red-400 text-xl">❌</span>
                        )
                      ) : (
                        <span className="text-gray-400 text-xl">⚪</span>
                      )}
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900 dark:text-gray-100">
                        {evalItem.name}
                      </h3>
                      <p className="text-xs text-gray-500 dark:text-gray-500">
                        {evalItem.filename}
                      </p>
                    </div>
                  </div>
                  <div className="text-gray-400">
                    {isExpanded ? '▼' : '▶'}
                  </div>
                </div>
              </div>

              {/* Expanded Content */}
              {isExpanded && (
                <div className="border-t border-gray-300 dark:border-gray-700 p-4 space-y-4 bg-gray-50 dark:bg-gray-800">
                  {/* Messages */}
                  <div>
                    <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                      Messages:
                    </h4>
                    <div className="space-y-2">
                      {evalItem.messages.map((msg, idx) => (
                        <div
                          key={idx}
                          className={`p-2 rounded text-sm ${
                            msg.role === 'user'
                              ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-900 dark:text-blue-100'
                              : 'bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-gray-100'
                          }`}
                        >
                          <span className="font-semibold">{msg.role}:</span> {msg.content}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Criteria */}
                  <div>
                    <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                      Criteria:
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      {evalItem.criteria}
                    </p>
                  </div>

                  {/* CI Results */}
                  {result && (
                    <div className="border-t border-gray-300 dark:border-gray-700 pt-4">
                      <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                        Latest CI Result:
                      </h4>

                      {result.error ? (
                        <div className="bg-red-100 dark:bg-red-900/30 border border-red-300 dark:border-red-800 rounded p-3">
                          <p className="text-sm text-red-800 dark:text-red-200">
                            Error: {result.error}
                          </p>
                        </div>
                      ) : (
                        <>
                          <div className="mb-3">
                            <h5 className="text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1">
                              Actual Response:
                            </h5>
                            <div className="bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded p-3">
                              <p className="text-sm text-gray-800 dark:text-gray-200">
                                {result.actualResponse}
                              </p>
                            </div>
                          </div>

                          <div>
                            <h5 className="text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1">
                              Judge Reasoning:
                            </h5>
                            <div className="bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded p-3">
                              <p className="text-sm text-gray-800 dark:text-gray-200">
                                {result.judgeReasoning}
                              </p>
                            </div>
                          </div>
                        </>
                      )}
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
