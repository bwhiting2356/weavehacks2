import { NextResponse } from 'next/server';
import { execSync } from 'child_process';

export async function GET() {
  try {
    // In Vercel deployments, use the VERCEL_GIT_COMMIT_REF environment variable
    // This is available in both build and runtime for preview deployments
    if (process.env.VERCEL_GIT_COMMIT_REF) {
      return NextResponse.json({
        branch: process.env.VERCEL_GIT_COMMIT_REF,
        source: 'vercel'
      });
    }

    // Fallback to git command for local development
    try {
      const branchOutput = execSync('git rev-parse --abbrev-ref HEAD', {
        encoding: 'utf-8'
      });

      const branch = branchOutput?.trim();

      if (!branch) {
        return NextResponse.json(
          { error: 'Unable to determine branch' },
          { status: 500 }
        );
      }

      return NextResponse.json({
        branch,
        source: 'git'
      });
    } catch (gitError) {
      // If git command fails, return error
      return NextResponse.json(
        { error: 'Unable to determine branch' },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error('Error getting branch:', error);
    return NextResponse.json(
      { error: 'Failed to get branch information' },
      { status: 500 }
    );
  }
}
