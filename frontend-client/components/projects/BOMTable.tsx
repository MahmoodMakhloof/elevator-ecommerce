"use client";

import type { BillOfMaterialItem } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";

interface BOMTableProps {
  items: BillOfMaterialItem[];
}

export function BOMTable({ items }: BOMTableProps) {
  if (!items.length) {
    return (
      <Card className="border border-gray-800 bg-gray-950">
        <CardContent className="py-10 text-center text-sm text-gray-400">
          No bill of materials generated yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border border-gray-800 bg-gray-950">
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs text-gray-200">
            <thead className="border-b border-gray-800 bg-gray-900/80 text-[11px] uppercase tracking-wide text-gray-400">
              <tr>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Quantity</th>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3">Attributes</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr
                  key={item.id}
                  className="border-b border-gray-800/60 bg-gray-950/40 last:border-0"
                >
                  <td className="px-4 py-3 text-[11px] font-medium">
                    {item.category.toLowerCase()}
                  </td>
                  <td className="px-4 py-3 text-[11px] text-gray-300">
                    {item.productRole}
                  </td>
                  <td className="px-4 py-3 text-[11px]">
                    {item.quantity}
                  </td>
                  <td className="px-4 py-3 text-[11px]">
                    {item.unit}
                  </td>
                  <td className="px-4 py-3 text-[11px] text-gray-400">
                    <pre className="whitespace-pre-wrap break-words text-[10px] text-gray-500">
                      {JSON.stringify(item.requiredAttributes || {}, null, 0)}
                    </pre>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}


