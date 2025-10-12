import OrderCard from '@/components/OrderCard';

/**
 * Registry of tools that have custom UI renderers
 * Add new tools here to automatically render them in chat and evals
 */
export const TOOL_RENDERERS: Record<string, React.ComponentType<{ data: any }>> = {
  getOrderInfo: OrderCard,
  // Add more tool renderers here as needed
  // Example:
  // getWeatherInfo: WeatherCard,
  // getProductInfo: ProductCard,
};

/**
 * Check if a tool has a custom renderer
 */
export function hasToolRenderer(toolName: string): boolean {
  return toolName in TOOL_RENDERERS;
}

/**
 * Get the renderer component for a tool
 */
export function getToolRenderer(toolName: string): React.ComponentType<{ data: any }> | null {
  return TOOL_RENDERERS[toolName] || null;
}
