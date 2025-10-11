import { Workflow, Step } from '@mastra/core';

// Define your workflow state type
interface WorkflowState {
  input: string;
  output?: string;
}

// Create a simple example workflow
export const exampleWorkflow = new Workflow<WorkflowState>({
  name: 'example-workflow',
  triggerSchema: {
    input: {
      type: 'string',
      description: 'Input text for the workflow',
    },
  },
});

// Define workflow steps
const processStep = new Step({
  id: 'process',
  execute: async ({ context }) => {
    // Process the input
    const result = context.machineContext.input.toUpperCase();
    return {
      output: result,
    };
  },
});

// Connect the steps
exampleWorkflow.step(processStep).commit();

export default exampleWorkflow;
