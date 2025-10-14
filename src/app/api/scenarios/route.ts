import { NextResponse } from 'next/server';
import { getAvailableScenarios } from '@/lib/agents/orders-agent';
import { readFileSync } from 'fs';
import { join } from 'path';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const includeMocks = searchParams.get('includeMocks') === 'true';

    if (includeMocks) {
      // Load full scenarios with mock data
      const scenariosPath = join(process.cwd(), 'mocks', 'scenarios.json');
      const scenariosData = JSON.parse(readFileSync(scenariosPath, 'utf-8'));
      
      const scenarios = Object.entries(scenariosData).map(([key, value]: [string, any]) => ({
        key,
        name: value.name,
        description: value.description,
        mocks: Object.keys(value).reduce((acc, k) => {
          // Exclude name and description, everything else is a mock tool
          if (k !== 'name' && k !== 'description') {
            acc[k] = value[k];
          }
          return acc;
        }, {} as Record<string, any>)
      }));
      
      return NextResponse.json({ scenarios });
    } else {
      // Return just scenario names and descriptions
      const scenarios = getAvailableScenarios();
      return NextResponse.json({ scenarios });
    }
  } catch (error) {
    console.error('Error fetching scenarios:', error);
    return NextResponse.json(
      { error: 'Failed to fetch scenarios' },
      { status: 500 }
    );
  }
}
