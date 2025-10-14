'use client';

import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { useEffect, useState } from 'react';

interface JsonHighlightProps {
  data: any;
  onCopy?: () => void;
  onDownload?: () => void;
}

export default function JsonHighlight({ data, onCopy, onDownload }: JsonHighlightProps) {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    // Check if dark mode is enabled
    const checkDarkMode = () => {
      setIsDark(document.documentElement.classList.contains('dark'));
    };

    checkDarkMode();

    // Watch for dark mode changes
    const observer = new MutationObserver(checkDarkMode);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => observer.disconnect();
  }, []);

  // Custom theme matching the app's color palette
  const customStyle = {
    'code[class*="language-"]': {
      color: isDark ? 'rgb(209, 213, 219)' : 'rgb(55, 65, 81)',
    },
    'pre[class*="language-"]': {
      color: isDark ? 'rgb(209, 213, 219)' : 'rgb(55, 65, 81)',
    },
    'property': {
      color: isDark ? 'rgb(243, 244, 246)' : 'rgb(17, 24, 39)',
      fontWeight: 600,
    },
    'string': {
      color: isDark ? 'rgb(74, 222, 128)' : 'rgb(22, 163, 74)',
    },
    'number': {
      color: isDark ? 'rgb(96, 165, 250)' : 'rgb(37, 99, 235)',
    },
    'boolean': {
      color: isDark ? 'rgb(192, 132, 252)' : 'rgb(147, 51, 234)',
    },
    'null': {
      color: isDark ? 'rgb(156, 163, 175)' : 'rgb(107, 114, 128)',
    },
    'punctuation': {
      color: isDark ? 'rgb(156, 163, 175)' : 'rgb(107, 114, 128)',
    },
  };

  return (
    <div className="relative group">
      {(onCopy || onDownload) && (
        <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          {onCopy && (
            <button
              onClick={onCopy}
              className="p-1.5 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors text-gray-600 dark:text-gray-300"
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
              className="p-1.5 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors text-gray-600 dark:text-gray-300"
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
          border: isDark ? '1px solid rgb(55, 65, 81)' : '1px solid rgb(209, 213, 219)',
          background: isDark ? 'rgb(31, 41, 55)' : 'rgb(255, 255, 255)',
        }}
      >
        {JSON.stringify(data, null, 2)}
      </SyntaxHighlighter>
    </div>
  );
}
