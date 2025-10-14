'use client';

import { useState, useRef, useEffect } from 'react';

interface Scenario {
  key: string;
  name: string;
  description: string;
}

interface ScenarioDropdownProps {
  scenarios: Scenario[];
  selectedScenario: string;
  onSelect: (scenarioKey: string) => void;
  disabled?: boolean;
}

export default function ScenarioDropdown({
  scenarios,
  selectedScenario,
  onSelect,
  disabled = false,
}: ScenarioDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setSearchQuery('');
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Focus input when dropdown opens
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  // Filter scenarios based on search query
  const filteredScenarios = scenarios.filter(
    (scenario) =>
      scenario.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      scenario.key.toLowerCase().includes(searchQuery.toLowerCase()) ||
      scenario.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectedScenarioData = scenarios.find((s) => s.key === selectedScenario);

  const handleSelect = (scenarioKey: string) => {
    onSelect(scenarioKey);
    setIsOpen(false);
    setSearchQuery('');
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <label className="text-xs font-medium text-gray-700 dark:text-gray-300 mr-2">
        Test Scenario:
      </label>
      
      {/* Selected value display */}
      <button
        type="button"
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        className={`
          inline-flex items-center gap-2 text-sm px-3 py-1.5 border border-gray-300 dark:border-gray-600 
          rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100
          hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors
          ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
        `}
      >
        <span>{selectedScenarioData?.name || 'Select scenario'}</span>
        <span className="px-1.5 py-0.5 text-xs font-mono rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">
          {selectedScenarioData?.key}
        </span>
        <svg
          className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Dropdown menu */}
      {isOpen && (
        <div className="absolute z-50 mt-1 w-[500px] bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg shadow-lg">
          {/* Search input */}
          <div className="p-2 border-b border-gray-200 dark:border-gray-700">
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search scenarios..."
              className="w-full px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Scenario list */}
          <div className="max-h-64 overflow-y-auto">
            {filteredScenarios.length === 0 ? (
              <div className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400 text-center">
                No scenarios found
              </div>
            ) : (
              filteredScenarios.map((scenario) => (
                <button
                  key={scenario.key}
                  type="button"
                  onClick={() => handleSelect(scenario.key)}
                  className={`
                    w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors
                    ${scenario.key === selectedScenario ? 'bg-blue-50 dark:bg-blue-950/30' : ''}
                  `}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                      {scenario.name}
                    </span>
                    <span className="px-1.5 py-0.5 text-xs font-mono rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 flex-shrink-0">
                      {scenario.key}
                    </span>
                  </div>
                  <div className="text-xs text-gray-600 dark:text-gray-400">
                    {scenario.description}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}


