import { NextResponse } from 'next/server';
import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import { EvalWithFilename } from '@/lib/types/evals';

export async function GET() {
  try {
    const evalsDir = join(process.cwd(), 'evals');
    const files = await readdir(evalsDir);
    const evalFiles = files.filter(f => f.endsWith('.json') && f !== 'schema.json');

    const evals: EvalWithFilename[] = [];
    for (const file of evalFiles) {
      const content = await readFile(join(evalsDir, file), 'utf-8');
      const evalData = JSON.parse(content);
      evals.push({
        ...evalData,
        filename: file,
      });
    }

    return NextResponse.json({ evals });
  } catch (error) {
    console.error('Error loading evals:', error);
    return NextResponse.json(
      { error: 'Failed to load evals' },
      { status: 500 }
    );
  }
}
