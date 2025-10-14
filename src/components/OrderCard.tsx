interface OrderData {
  orderId: string;
  customer: string;
  items: string[];
  total: number;
  status: string;
  orderDate: string;
  trackingNumber?: string;
  estimatedDelivery?: string;
  deliveredDate?: string;
}

interface OrderCardProps {
  data: OrderData;
}

export default function OrderCard({ data }: OrderCardProps) {
  const statusColors: Record<string, { bg: string; text: string; badge: string }> = {
    shipped: { bg: 'bg-blue-50 dark:bg-blue-900/20', text: 'text-blue-700 dark:text-blue-300', badge: 'bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200' },
    delivered: { bg: 'bg-green-50 dark:bg-green-900/20', text: 'text-green-700 dark:text-green-300', badge: 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200' },
    processing: { bg: 'bg-yellow-50 dark:bg-yellow-900/20', text: 'text-yellow-700 dark:text-yellow-300', badge: 'bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-200' },
  };

  const colors = statusColors[data.status.toLowerCase()] || {
    bg: 'bg-gray-50 dark:bg-gray-800',
    text: 'text-gray-700 dark:text-gray-300',
    badge: 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200'
  };

  return (
    <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden bg-white dark:bg-gray-800 shadow-sm w-full">
      {/* Header */}
      <div className={`${colors.bg} px-4 py-3 border-b border-gray-200 dark:border-gray-700`}>
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-gray-900 dark:text-gray-100 text-sm">
              Order {data.orderId}
            </h3>
            <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
              {data.customer}
            </p>
          </div>
          <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${colors.badge}`}>
            {data.status.charAt(0).toUpperCase() + data.status.slice(1)}
          </span>
        </div>
      </div>

      {/* Body */}
      <div className="px-4 py-3 space-y-3">
        {/* Items - Full Width */}
        <div>
          <span className="text-xs text-gray-500 dark:text-gray-400">Items:</span>
          <div className="text-sm text-gray-900 dark:text-gray-100 font-medium mt-1 break-words">
            {data.items.join(', ')}
          </div>
        </div>

        {/* Details Grid - Responsive */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <div className="text-xs text-gray-500 dark:text-gray-400">Total:</div>
            <div className="text-sm font-semibold text-gray-900 dark:text-gray-100 mt-0.5">
              ${data.total.toFixed(2)}
            </div>
          </div>

          <div>
            <div className="text-xs text-gray-500 dark:text-gray-400">Ordered:</div>
            <div className="text-sm text-gray-900 dark:text-gray-100 mt-0.5">
              {new Date(data.orderDate).toLocaleDateString()}
            </div>
          </div>

          {data.estimatedDelivery && (
            <div>
              <div className="text-xs text-gray-500 dark:text-gray-400">Delivery:</div>
              <div className="text-sm text-gray-900 dark:text-gray-100 mt-0.5">
                {new Date(data.estimatedDelivery).toLocaleDateString()}
              </div>
            </div>
          )}

          {data.deliveredDate && (
            <div>
              <div className="text-xs text-gray-500 dark:text-gray-400">Delivered:</div>
              <div className="text-sm text-gray-900 dark:text-gray-100 mt-0.5">
                {new Date(data.deliveredDate).toLocaleDateString()}
              </div>
            </div>
          )}
        </div>

        {/* Tracking Number - Full Width if present */}
        {data.trackingNumber && (
          <div>
            <div className="text-xs text-gray-500 dark:text-gray-400">Tracking:</div>
            <div className="text-sm font-mono text-gray-900 dark:text-gray-100 mt-0.5 break-all">
              {data.trackingNumber}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
