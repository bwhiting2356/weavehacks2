'use client';

import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';

interface JsonHighlightProps {
  data: any;
  onCopy?: () => void;
  onDownload?: () => void;
}

export default function JsonHighlight({ data, onCopy, onDownload }: JsonHighlightProps) {
  // Custom theme matching the app's color palette
  const customStyle = {
    'code[class*="language-"]': {
      color: 'rgb(55, 65, 81)',
    },
    'pre[class*="language-"]': {
      color: 'rgb(55, 65, 81)',
    },
    'property': {
      color: 'rgb(17, 24, 39)',
      fontWeight: 600,
    },
    'string': {
      color: 'rgb(22, 163, 74)',
    },
    'number': {
      color: 'rgb(37, 99, 235)',
    },
    'boolean': {
      color: 'rgb(147, 51, 234)',
    },
    'null': {
      color: 'rgb(107, 114, 128)',
    },
    'punctuation': {
      color: 'rgb(107, 114, 128)',
    },
  };

  return (
    <div className="relative group">
      {(onCopy || onDownload) && (
        <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          {onCopy && (
            <button
              onClick={onCopy}
              className="p-1.5 bg-gray-100 hover:bg-gray-200 rounded transition-colors text-gray-600"
              title="Copy JSON"
              aria-label="Copy JSON"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
              </svg>
            </button>
          )}
          {onDownload && (
            <button
              onClick={onDownload}
              className="p-1.5 bg-gray-100 hover:bg-gray-200 rounded transition-colors text-gray-600"
              title="Download JSON"
              aria-label="Download JSON"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="7 10 12 15 17 10"></polyline>
                <line x1="12" y1="15" x2="12" y2="3"></line>
              </svg>
            </button>
          )}
        </div>
      )}
      <SyntaxHighlighter
        language="json"
        style={customStyle}
        customStyle={{
          margin: 0,
          padding: '0.75rem',
          fontSize: '0.75rem',
          borderRadius: '0.375rem',
          border: '1px solid rgb(209, 213, 219)',
          background: 'rgb(255, 255, 255)',
        }}
      >
        {JSON.stringify(data, null, 2)}
      </SyntaxHighlighter>
    </div>
  );
}
