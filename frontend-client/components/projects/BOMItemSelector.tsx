"use client";

import { useState, useEffect } from "react";
import { apiClient } from "@/lib/api/client";
import type { Item } from "@/lib/types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, Package } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface BOMItemSelectorProps {
  value?: string;
  onChange: (itemId: string, item: Item) => void;
  categoryFilter?: string;
  excludeItemIds?: string[]; // Items already in BOM to exclude
}

export function BOMItemSelector({
  value,
  onChange,
  categoryFilter,
  excludeItemIds = [],
}: BOMItemSelectorProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);

  useEffect(() => {
    loadItems();
  }, [categoryFilter]);

  useEffect(() => {
    if (value && items.length > 0) {
      const item = items.find((i) => i.id === value);
      if (item) {
        setSelectedItem(item);
      }
    }
  }, [value, items]);

  const loadItems = async () => {
    setLoading(true);
    try {
      console.log('BOMItemSelector: Fetching items from API...');
      const response = await apiClient.getItems({
        limit: 1000,
        ...(categoryFilter && { categoryId: categoryFilter }),
      });
      console.log('BOMItemSelector: Raw API response:', response);
      
      // Handle multiple response formats
      let itemsData: Item[] = [];
      
      if (Array.isArray(response)) {
        // Direct array response
        itemsData = response;
      } else if (response?.items && Array.isArray(response.items)) {
        // Response with items array (from client-items service)
        itemsData = response.items;
      } else if (response?.data && Array.isArray(response.data)) {
        // Paginated response with data array
        itemsData = response.data;
      } else {
        console.warn('BOMItemSelector: Unexpected response format:', response);
      }
      
      console.log('BOMItemSelector: Loaded items:', itemsData.length);
      console.log('BOMItemSelector: First 3 items:', itemsData.slice(0, 3));
      
      setItems(itemsData);
    } catch (error: any) {
      console.error("BOMItemSelector: Failed to load items:", error);
      console.error("BOMItemSelector: Error details:", {
        message: error?.message,
        response: error?.response?.data,
        status: error?.response?.status,
      });
      setItems([]); // Set empty array on error
    } finally {
      setLoading(false);
    }
  };

  const filteredItems = Array.isArray(items) 
    ? items.filter((item) => {
        // Exclude items already in BOM (unless it's the currently selected item for editing)
        if (excludeItemIds.includes(item.id) && item.id !== value) {
          return false;
        }
        
        // Apply search filter
        if (search) {
          return item.name.toLowerCase().includes(search.toLowerCase()) ||
                 item.description?.toLowerCase().includes(search.toLowerCase());
        }
        
        return true;
      })
    : [];

  // Debug logging
  useEffect(() => {
    console.log('BOMItemSelector state:', {
      totalItems: items.length,
      filteredItems: filteredItems.length,
      excludedCount: excludeItemIds.length,
      searchTerm: search,
    });
  }, [items, filteredItems, excludeItemIds, search]);

  const handleSelect = (itemId: string) => {
    const item = items.find((i) => i.id === itemId);
    if (item) {
      setSelectedItem(item);
      onChange(itemId, item);
    }
  };

  if (loading) {
    return <Skeleton className="h-10 w-full" />;
  }

  return (
    <div className="space-y-2">
      <Select value={value} onValueChange={handleSelect}>
        <SelectTrigger className="h-10 bg-gray-800/50 border-gray-700/50 text-white">
          <SelectValue placeholder="Select an item...">
            {selectedItem ? (
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-primary" />
                <span className="truncate">{selectedItem.name}</span>
              </div>
            ) : (
              "Select an item..."
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="bg-gray-800 border-gray-700 max-h-[300px]">
          <div className="sticky top-0 z-10 bg-gray-800 p-2 border-b border-gray-700">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                placeholder="Search items..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-8 bg-gray-900 border-gray-700 text-white"
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          </div>
          {filteredItems.length === 0 ? (
            <div className="p-4 text-center space-y-3">
              <p className="text-sm text-gray-400">
                {items.length === 0 ? (
                  <>No items available in catalog</>
                ) : excludeItemIds.length > 0 && items.length === excludeItemIds.length ? (
                  <>All items already added to BOM</>
                ) : search ? (
                  <>No items match "{search}"</>
                ) : (
                  <>No items found</>
                )}
              </p>
              {items.length === 0 && (
                <div className="text-xs text-gray-500 space-y-2">
                  <p>Check browser console for details</p>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      loadItems();
                    }}
                    className="px-3 py-1 bg-primary/20 text-primary rounded hover:bg-primary/30 text-xs"
                  >
                    Retry Loading Items
                  </button>
                </div>
              )}
            </div>
          ) : (
            filteredItems.map((item) => (
              <SelectItem
                key={item.id}
                value={item.id}
                className="text-white focus:bg-gray-700 cursor-pointer"
              >
                <div className="flex flex-col gap-1 py-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{item.name}</span>
                    <Badge
                      variant="outline"
                      className="text-[10px] border-gray-600 text-gray-400"
                    >
                      {item.category.name}
                    </Badge>
                  </div>
                  {item.description && (
                    <span className="text-xs text-gray-400 line-clamp-1">
                      {item.description}
                    </span>
                  )}
                </div>
              </SelectItem>
            ))
          )}
        </SelectContent>
      </Select>
    </div>
  );
}
