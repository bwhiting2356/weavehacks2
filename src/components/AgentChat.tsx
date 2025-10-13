'use client';

import { useState, useRef, useEffect } from 'react';
import MessageBubble from './MessageBubble';
import { capitalize } from '@/lib/utils/string';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  traceUrl?: string;
  toolCall?: {
    name: string;
    data: any;
  };
}

interface Scenario {
  key: string;
  name: string;
  description: string;
}

export default function AgentChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selectedScenario, setSelectedScenario] = useState('default');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [isLoading]);

  useEffect(() => {
    // Fetch available scenarios on mount
    const fetchScenarios = async () => {
      try {
        const response = await fetch('/api/scenarios');
        const data = await response.json();
        if (data.scenarios) {
          setScenarios(data.scenarios);
        }
      } catch (error) {
        console.error('Failed to fetch scenarios:', error);
      }
    };
    fetchScenarios();
  }, []);

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: input,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    // Create placeholder message for streaming
    const assistantMessageId = crypto.randomUUID();
    const placeholderMessage: Message = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
    };
    setMessages((prev) => [...prev, placeholderMessage]);

    try {
      const response = await fetch('/api/agent/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: input,
          conversationId: crypto.randomUUID(),
          scenario: selectedScenario,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to get response');
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split('\n');

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6);
              try {
                const parsed = JSON.parse(data);
                if (parsed.type === 'text' && parsed.content) {
                  // Update the assistant message in real-time
                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === assistantMessageId
                        ? { ...msg, content: parsed.content }
                        : msg
                    )
                  );
                } else if (parsed.type === 'tool_call') {
                  // Tool call event - update message with tool call data
                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === assistantMessageId
                        ? {
                            ...msg,
                            toolCall: {
                              name: parsed.name,
                              data: parsed.data
                            }
                          }
                        : msg
                    )
                  );
                } else if (parsed.type === 'done') {
                  // Streaming is complete, update trace URL if available
                  if (parsed.traceUrl) {
                    setMessages((prev) =>
                      prev.map((msg) =>
                        msg.id === assistantMessageId
                          ? { ...msg, traceUrl: parsed.traceUrl }
                          : msg
                      )
                    );
                  }
                  break;
                } else if (parsed.type === 'error') {
                  throw new Error(parsed.error || 'Unknown error');
                }
              } catch (e) {
                console.error('Parse error:', e);
              }
            }
          }
        }
      }
    } catch (error) {
      console.error('Error sending message:', error);
      // Update the placeholder message with error
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMessageId
            ? { ...msg, content: 'Sorry, there was an error processing your request.' }
            : msg
        )
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[600px] w-full border border-gray-300 rounded-lg overflow-hidden bg-white dark:bg-gray-900">
      {/* Scenario selector */}
      {scenarios.length > 0 && (
        <div className="border-b border-gray-300 dark:border-gray-700 p-3 bg-gray-50 dark:bg-gray-800">
          <label htmlFor="scenario-select" className="text-xs font-medium text-gray-700 dark:text-gray-300 mr-2">
            Test Scenario:
          </label>
          <select
            id="scenario-select"
            value={selectedScenario}
            onChange={(e) => setSelectedScenario(e.target.value)}
            className="text-sm px-2 py-1 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            disabled={isLoading}
          >
            {scenarios.map((scenario) => (
              <option key={scenario.key} value={scenario.key} title={scenario.description}>
                {scenario.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {/* Messages container */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 && (
          <div className="text-center text-gray-500 mt-8">
            Start a conversation with your AI agent
          </div>
        )}
        {messages.map((message) => (
          <div key={message.id}>
            {message.content || message.toolCall ? (
              <MessageBubble
                role={message.role}
                content={message.content}
                traceUrl={message.traceUrl}
                toolCall={message.toolCall}
              />
            ) : (
              <div className="flex flex-col items-start">
                <div className="text-xs text-gray-500 dark:text-gray-500 mb-1">
                  {capitalize(message.role)}
                </div>
                <div className="max-w-[80%] rounded-lg px-4 py-2 bg-gray-200 dark:bg-gray-700">
                  <div className="flex space-x-2">
                    <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce" />
                    <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce delay-100" />
                    <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce delay-200" />
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input form */}
      <form
        onSubmit={sendMessage}
        className="border-t border-gray-300 dark:border-gray-700 p-4"
      >
        <div className="flex space-x-2">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type your message..."
            className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-800 dark:text-white"
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  );
}
