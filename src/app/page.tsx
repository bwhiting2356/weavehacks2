'use client';

import { Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import AgentChat from '@/components/AgentChat';
import Evals from '@/components/Evals';

type Tab = 'chat' | 'evals';

function HomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = (searchParams.get('tab') as Tab) || 'chat';

  const setActiveTab = (tab: Tab) => {
    router.push(`/?tab=${tab}`);
  };

  return (
    <main className="flex min-h-screen flex-col items-center p-8">
      <div className="z-10 w-full max-w-5xl">
        {/* Tab Navigation */}
        <div className="flex border-b border-gray-300 dark:border-gray-700 mb-6">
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
        </div>

        {/* Tab Content */}
        <div className="font-mono text-sm">
          {activeTab === 'chat' && <AgentChat />}
          {activeTab === 'evals' && <Evals />}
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
