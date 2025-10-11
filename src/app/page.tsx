'use client';

import { useState } from 'react';
import AgentChat from '@/components/AgentChat';

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-between p-24">
      <div className="z-10 w-full max-w-5xl items-center justify-between font-mono text-sm">
        <h1 className="text-4xl font-bold text-center mb-8">
          AG-UI + Mastra Agent
        </h1>
        <p className="text-center mb-8">
          Chat with your AI agent powered by Google Gemini
        </p>
        <AgentChat />
      </div>
    </main>
  );
}
