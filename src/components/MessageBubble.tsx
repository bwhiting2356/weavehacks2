import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { capitalize } from '@/lib/utils/string';
import { getToolRenderer } from '@/lib/config/tool-renderers';
import { toast } from 'sonner';


interface MessageBubbleProps {
  role: 'user' | 'assistant';
  content: string;
  traceUrl?: string;
  hideTraceLoading?: boolean;
  toolCall?: {
    name: string;
    data: any;
  };
}

export default function MessageBubble({ role, content, traceUrl, hideTraceLoading = false, toolCall }: MessageBubbleProps) {
  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Trace URL copied to clipboard');
    } catch (err) {
      console.error('Failed to copy:', err);
      toast.error('Failed to copy trace URL');
    }
  };
  return (
    <div
      className={`flex flex-col gap-2 ${
        role === 'user' ? 'items-end' : 'items-start'
      }`}
    >
      {/* Render tool call UI if present - w-[80%] for assistant */}
      {toolCall && (() => {
        const ToolRenderer = getToolRenderer(toolCall.name);
        if (ToolRenderer) {
          return (
            <div className={role === 'assistant' ? 'w-[80%]' : 'max-w-[80%]'}>
              <ToolRenderer data={toolCall.data} />
            </div>
          );
        }
        return null;
      })()}

      {/* Header and content grouped together - max-w-[80%] */}
      {content && (
        <div className="max-w-[80%]">
          {/* Header */}
          <div className="flex items-center justify-between mb-1 text-xs text-gray-500 dark:text-gray-500">
            <div>{capitalize(role)}</div>
            {role === 'assistant' && !hideTraceLoading && (
              <div className="h-5 flex items-center ml-2">
                {traceUrl ? (
                  <div className="flex items-center gap-1">
                    <span>Weave Trace:</span>
                    <div className="flex items-center gap-0">
                      <button
                        onClick={() => copyToClipboard(traceUrl)}
                        className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors"
                        title="Copy trace URL"
                        aria-label="Copy trace URL"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                        </svg>
                      </button>
                      <a
                        href={traceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors"
                        title="Open trace in new tab"
                        aria-label="Open trace in new tab"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                          <polyline points="15 3 21 3 21 9"></polyline>
                          <line x1="10" y1="14" x2="21" y2="3"></line>
                        </svg>
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="w-3 h-3 border-2 border-gray-400 border-t-transparent rounded-full animate-spin"></div>
                )}
              </div>
            )}
          </div>

          {/* Content bubble */}
          <div
            className={`rounded-lg px-4 py-2 ${
              role === 'user'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-gray-100'
            }`}
          >
            <div className={`prose prose-sm max-w-none ${
              role === 'user' ? 'prose-invert' : 'dark:prose-invert'
            }`}>
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {content}
              </ReactMarkdown>
            </div>
          </div>
        </div>
      )}

      {/* Show loading indicator if tool call exists but no content yet */}
      {toolCall && !content && role === 'assistant' && (
        <div className="max-w-[80%]">
          <div className="inline-block rounded-lg px-4 py-2 bg-gray-200 dark:bg-gray-700">
            <div className="flex space-x-2">
              <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce" />
              <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce delay-100" style={{ animationDelay: '0.1s' }} />
              <div className="w-2 h-2 bg-gray-500 rounded-full animate-bounce delay-200" style={{ animationDelay: '0.2s' }} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
