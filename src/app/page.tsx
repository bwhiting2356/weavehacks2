'use client';

import { Suspense, useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import AgentChat from '@/components/AgentChat';
import Evals from '@/components/Evals';
import Scenarios from '@/components/Scenarios';

type Tab = 'chat' | 'evals' | 'scenarios';

function HomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = (searchParams.get('tab') as Tab) || 'chat';
  const [branch, setBranch] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const setActiveTab = (tab: Tab) => {
    router.push(`/?tab=${tab}`);
  };

  useEffect(() => {
    const fetchBranch = async () => {
      setLoading(true);
      try {
        const branchResponse = await fetch('/api/git/branch');
        const branchData = await branchResponse.json();

        if (branchData.branch) {
          setBranch(branchData.branch);
        } else {
          console.error('Failed to get branch:', branchData.error);
        }
      } catch (error) {
        console.error('Error fetching branch:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchBranch();
  }, []);

  return (
    <main className="flex min-h-screen flex-col items-center p-8">
      <div className="z-10 w-full max-w-5xl">
        {/* Tab Navigation with Branch Info */}
        <div className="flex items-center justify-between border-b border-gray-300 dark:border-gray-700 mb-6">
          <div className="flex">
            <button
              onClick={() => setActiveTab('chat')}
              className={`px-6 py-3 font-medium transition-colors ${
                activeTab === 'chat'
                  ? 'border-b-2 border-blue-500 text-blue-600 dark:text-blue-400'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              Chat
            </button>
            <button
              onClick={() => setActiveTab('evals')}
              className={`px-6 py-3 font-medium transition-colors ${
                activeTab === 'evals'
                  ? 'border-b-2 border-blue-500 text-blue-600 dark:text-blue-400'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              Evals
            </button>
            <button
              onClick={() => setActiveTab('scenarios')}
              className={`px-6 py-3 font-medium transition-colors ${
                activeTab === 'scenarios'
                  ? 'border-b-2 border-blue-500 text-blue-600 dark:text-blue-400'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              Scenarios
            </button>
          </div>

          {/* Branch Badge */}
          {!loading && branch && (
            <div className="bg-gray-100 dark:bg-gray-800 rounded-lg px-3 py-1.5 border border-gray-300 dark:border-gray-700">
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-600 dark:text-gray-400">
                  branch:
                </span>
                <span className="text-sm font-mono text-gray-900 dark:text-gray-100">
                  {branch}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Tab Content */}
        <div className="font-mono text-sm">
          {activeTab === 'chat' && <AgentChat />}
          {activeTab === 'evals' && (
            <Suspense fallback={<div className="flex justify-center items-center p-12"><div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div></div>}>
              <Evals branch={branch} />
            </Suspense>
          )}
          {activeTab === 'scenarios' && (
            <Suspense fallback={<div className="flex justify-center items-center p-12"><div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div></div>}>
              <Scenarios />
            </Suspense>
          )}
        </div>
      </div>
    </main>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <HomeContent />
    </Suspense>
  );
}
