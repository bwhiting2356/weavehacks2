'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import JsonHighlight from './JsonHighlight';
import { toast } from 'sonner';

interface ScenarioWithMocks {
  key: string;
  name: string;
  description: string;
  mocks: Record<string, any>;
}

export default function Scenarios() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [scenarios, setScenarios] = useState<ScenarioWithMocks[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedScenario, setSelectedScenario] = useState<ScenarioWithMocks | null>(null);

  useEffect(() => {
    const loadScenarios = async () => {
      setLoading(true);
      try {
        const response = await fetch('/api/scenarios?includeMocks=true');
        const data = await response.json();
        setScenarios(data.scenarios || []);
      } catch (error) {
        console.error('Error loading scenarios:', error);
      } finally {
        setLoading(false);
      }
    };

    loadScenarios();
  }, []);

  // Sync URL param with selected scenario
  useEffect(() => {
    const scenarioParam = searchParams.get('scenario');
    if (scenarioParam && scenarios.length > 0) {
      const scenarioToSelect = scenarios.find(s => s.key === scenarioParam);
      if (scenarioToSelect) {
        setSelectedScenario(scenarioToSelect);
      }
    }
  }, [searchParams, scenarios]);

  const openDrawer = (scenario: ScenarioWithMocks) => {
    setSelectedScenario(scenario);
    const params = new URLSearchParams(searchParams.toString());
    params.set('scenario', scenario.key);
    router.push(`?${params.toString()}`);
  };

  const closeDrawer = () => {
    setSelectedScenario(null);
    const params = new URLSearchParams(searchParams.toString());
    params.delete('scenario');
    router.push(`?${params.toString()}`);
  };

  const copyMockJson = async (toolName: string, mockData: any) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(mockData, null, 2));
      toast.success(`${toolName} JSON copied to clipboard`);
    } catch (err) {
      console.error('Failed to copy:', err);
      toast.error('Failed to copy JSON');
    }
  };

  const downloadMockJson = (scenarioKey: string, toolName: string, mockData: any) => {
    try {
      const blob = new Blob([JSON.stringify(mockData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${scenarioKey}-${toolName}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('JSON downloaded');
    } catch (err) {
      console.error('Failed to download:', err);
      toast.error('Failed to download JSON');
    }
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
            Test Scenarios
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Mock tool configurations for testing
          </p>
        </div>
        <div className="bg-gray-100 dark:bg-gray-800 rounded-lg px-3 py-2 border border-gray-300 dark:border-gray-700">
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-600 dark:text-gray-400">
              {scenarios.length} scenario{scenarios.length !== 1 ? 's' : ''}
            </span>
          </div>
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
                  Tags
                </th>
                <th className="text-left px-6 py-4 text-sm font-semibold text-gray-900 dark:text-gray-100 uppercase tracking-wide">
                  Description
                </th>
                <th className="text-left px-6 py-4 text-sm font-semibold text-gray-900 dark:text-gray-100 uppercase tracking-wide">
                  Mocked Tools
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
              {scenarios.map((scenario) => {
                const toolNames = Object.keys(scenario.mocks);

                return (
                  <tr
                    key={scenario.key}
                    onClick={() => openDrawer(scenario)}
                    className={`
                      group cursor-pointer transition-all duration-150
                      hover:bg-blue-50 dark:hover:bg-blue-950/30
                      hover:shadow-sm
                      ${selectedScenario?.key === scenario.key ? 'bg-blue-50 dark:bg-blue-950/30' : 'bg-white dark:bg-gray-900'}
                    `}
                  >
                    <td className="px-6 py-4 text-sm font-medium text-gray-900 dark:text-gray-100 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                      {scenario.name}
                    </td>
                    <td className="px-6 py-4 text-sm font-mono font-medium text-gray-900 dark:text-gray-100">
                      <span className="px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                        {scenario.key}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                      {scenario.description}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400 font-medium">
                      {toolNames.join(', ')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Drawer */}
      {selectedScenario && (
        <>
          {/* Overlay */}
          <div
            className="fixed inset-0 bg-black bg-opacity-50 z-40"
            onClick={closeDrawer}
          />

          {/* Drawer Panel */}
          <div className="fixed top-0 right-0 h-full w-2/3 bg-white dark:bg-gray-900 shadow-2xl z-50 overflow-hidden flex flex-col">
            {/* Drawer Header */}
            <div className="p-6 border-b border-gray-300 dark:border-gray-700">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                      {selectedScenario.name}
                    </h2>
                    <span className="px-2.5 py-1 text-xs font-mono font-medium rounded bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                      {selectedScenario.key}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {selectedScenario.description}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative group">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        // TODO: implement edit functionality
                      }}
                      className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded transition-colors text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                      aria-label="Edit scenario"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                      </svg>
                    </button>
                    <div className="absolute right-0 top-full mt-2 px-3 py-2 bg-gray-900 dark:bg-gray-700 text-white text-xs rounded shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 whitespace-nowrap z-10 pointer-events-none">
                      Editing not available yet
                      <div className="absolute -top-1 right-3 w-2 h-2 bg-gray-900 dark:bg-gray-700 transform rotate-45"></div>
                    </div>
                  </div>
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
              </div>
            </div>

            {/* Drawer Content */}
            <div className="flex-1 overflow-auto p-6">
              <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4">
                Mocked Tools:
              </h4>
              <div className="space-y-4">
                {Object.entries(selectedScenario.mocks).map(([toolName, mockData]) => (
                  <div
                    key={toolName}
                    className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden"
                  >
                    {/* Tool Name */}
                    <div className="bg-gray-100 dark:bg-gray-800 px-4 py-3 border-b border-gray-200 dark:border-gray-700">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                          Tool:
                        </span>
                        <code className="px-2.5 py-1 text-sm font-mono rounded bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200">
                          {toolName}
                        </code>
                      </div>
                    </div>
                    
                    {/* Mock Response JSON */}
                    <div className="bg-gray-50 dark:bg-gray-900 p-4">
                      <div className="text-xs text-gray-600 dark:text-gray-400 mb-2 font-medium uppercase tracking-wide">
                        Returns:
                      </div>
                      <JsonHighlight 
                        data={mockData}
                        onCopy={() => copyMockJson(toolName, mockData)}
                        onDownload={() => downloadMockJson(selectedScenario.key, toolName, mockData)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

