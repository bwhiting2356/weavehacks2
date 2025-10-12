import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MessageBubbleProps {
  role: 'user' | 'assistant';
  content: string;
  useMarkdown?: boolean;
}

export default function MessageBubble({ role, content, useMarkdown = false }: MessageBubbleProps) {
  return (
    <div
      className={`flex flex-col ${
        role === 'user' ? 'items-end' : 'items-start'
      }`}
    >
      <div className="text-xs text-gray-500 dark:text-gray-500 mb-1">
        {role}
      </div>
      <div
        className={`max-w-[80%] rounded-lg px-4 py-2 ${
          role === 'user'
            ? 'bg-blue-500 text-white'
            : 'bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-gray-100'
        }`}
      >
        {useMarkdown ? (
          <div className="prose prose-sm dark:prose-invert max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {content}
            </ReactMarkdown>
          </div>
        ) : (
          <p className="text-sm whitespace-pre-wrap">{content}</p>
        )}
      </div>
    </div>
  );
}
