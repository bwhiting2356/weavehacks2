import * as weave from 'weave';

let weaveClient: weave.WeaveClient | null = null;

export async function initWeave() {
  if (weaveClient) {
    console.log('Weave already initialized, returning existing client');
    return weaveClient;
  }

  const apiKey = process.env.WANDB_API_KEY?.trim();
  const projectName = process.env.WEAVE_PROJECT_NAME?.trim();
  const wandbEntity = process.env.WANDB_ENTITY?.trim();

  console.log('Weave initialization attempt:', {
    hasApiKey: !!apiKey,
    hasProjectName: !!projectName,
    hasWandbEntity: !!wandbEntity,
    projectName,
    wandbEntity,
  });

  if (!apiKey || !projectName) {
    console.warn('Weave not initialized: Missing WANDB_API_KEY or WEAVE_PROJECT_NAME', {
      hasApiKey: !!apiKey,
      hasProjectName: !!projectName,
    });
    return null;
  }

  try {
    weaveClient = await weave.init(projectName);
    console.log(`✓ Weave initialized successfully for project: ${projectName}`);
    return weaveClient;
  } catch (error) {
    console.error('✗ Failed to initialize Weave:', error);
    if (error instanceof Error) {
      console.error('Error details:', {
        message: error.message,
        stack: error.stack,
      });
    }
    return null;
  }
}

export function getWeaveClient() {
  return weaveClient;
}
