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
    shipped: { bg: 'bg-blue-50', text: 'text-blue-700', badge: 'bg-blue-100 text-blue-800' },
    delivered: { bg: 'bg-green-50', text: 'text-green-700', badge: 'bg-green-100 text-green-800' },
    processing: { bg: 'bg-yellow-50', text: 'text-yellow-700', badge: 'bg-yellow-100 text-yellow-800' },
  };

  const colors = statusColors[data.status.toLowerCase()] || {
    bg: 'bg-gray-50',
    text: 'text-gray-700',
    badge: 'bg-gray-100 text-gray-800'
  };

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden bg-white shadow-sm w-full">
      {/* Header */}
      <div className={`${colors.bg} px-4 py-3 border-b border-gray-200`}>
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-gray-900 text-sm">
              Order {data.orderId}
            </h3>
            <p className="text-xs text-gray-600 mt-0.5">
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
          <span className="text-xs text-gray-500">Items:</span>
          <div className="text-sm text-gray-900 font-medium mt-1 break-words">
            {data.items.join(', ')}
          </div>
        </div>

        {/* Details Grid - Responsive */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <div className="text-xs text-gray-500">Total:</div>
            <div className="text-sm font-semibold text-gray-900 mt-0.5">
              ${data.total.toFixed(2)}
            </div>
          </div>

          <div>
            <div className="text-xs text-gray-500">Ordered:</div>
            <div className="text-sm text-gray-900 mt-0.5">
              {new Date(data.orderDate).toLocaleDateString()}
            </div>
          </div>

          {data.estimatedDelivery && (
            <div>
              <div className="text-xs text-gray-500">Delivery:</div>
              <div className="text-sm text-gray-900 mt-0.5">
                {new Date(data.estimatedDelivery).toLocaleDateString()}
              </div>
            </div>
          )}

          {data.deliveredDate && (
            <div>
              <div className="text-xs text-gray-500">Delivered:</div>
              <div className="text-sm text-gray-900 mt-0.5">
                {new Date(data.deliveredDate).toLocaleDateString()}
              </div>
            </div>
          )}
        </div>

        {/* Tracking Number - Full Width if present */}
        {data.trackingNumber && (
          <div>
            <div className="text-xs text-gray-500">Tracking:</div>
            <div className="text-sm font-mono text-gray-900 mt-0.5 break-all">
              {data.trackingNumber}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
