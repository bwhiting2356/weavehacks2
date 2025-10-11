import * as weave from 'weave';

let weaveClient: weave.WeaveClient | null = null;

export async function initWeave() {
  if (weaveClient) {
    return weaveClient;
  }

  const apiKey = process.env.WANDB_API_KEY;
  const projectName = process.env.WEAVE_PROJECT_NAME;

  if (!apiKey || !projectName) {
    console.warn('Weave not initialized: Missing WANDB_API_KEY or WEAVE_PROJECT_NAME');
    return null;
  }

  try {
    weaveClient = await weave.init(projectName);
    console.log(`Weave initialized for project: ${projectName}`);
    return weaveClient;
  } catch (error) {
    console.error('Failed to initialize Weave:', error);
    return null;
  }
}

export function getWeaveClient() {
  return weaveClient;
}
