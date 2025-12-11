"use client";
import { useState, useRef, useCallback } from "react";
import { Item } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Search, Check } from "lucide-react";
import Image from "next/image";

interface ItemPickerProps {
  items: Item[];
  value?: string;
  onSelect: (itemId: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

export function ItemPicker({
  items,
  value,
  onSelect,
  disabled,
  placeholder = "Search items...",
}: ItemPickerProps) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [hoverIndex, setHoverIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Filter items by search (name, brand, category)
  const filtered = items.filter((item) => {
    if (!search) return true;
    const l = search.toLowerCase();
    return [item.name, item.nameAr, item.brand, item.category?.name]
      .filter(Boolean)
      .some((v) => (v as string).toLowerCase().includes(l));
  });

  // Open dropdown on focus
  const handleFocus = () => {
    if (!disabled) setOpen(true);
  };

  const handleBlur = useCallback(() => {
    // Delay blur closing to allow click
    setTimeout(() => {
      if (
        containerRef.current &&
        !containerRef.current.contains(document.activeElement)
      ) {
        setOpen(false);
      }
    }, 100);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open && e.key !== "Tab") setOpen(true);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHoverIndex((prev) => Math.min(prev + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHoverIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === "Enter") {
      if (hoverIndex >= 0 && hoverIndex < filtered.length) {
        const item = filtered[hoverIndex];
        onSelect(item.id);
        setOpen(false);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const selectedItem = items.find((i) => i.id === value);

  return (
    <div ref={containerRef} className="relative w-full" onBlur={handleBlur}>
      <div className="flex flex-col gap-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            disabled={disabled}
            placeholder={placeholder}
            value={search}
            onFocus={handleFocus}
            onChange={(e) => {
              setSearch(e.target.value);
              setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            className="pl-10"
          />
        </div>
        {selectedItem && (
          <div className="flex items-center gap-3 p-2 rounded border bg-muted text-sm">
            <div className="relative h-10 w-10 flex-shrink-0 overflow-hidden rounded">
              <Image
                src={
                  (Array.isArray(selectedItem.images)
                    ? selectedItem.images[0]
                    : undefined) || "/placeholder.png"
                }
                alt={selectedItem.name}
                fill
                sizes="40px"
                className="object-cover"
              />
            </div>
            <div className="flex flex-col">
              <span className="font-medium">{selectedItem.name}</span>
              <span className="text-xs text-muted-foreground">
                {selectedItem.category?.name}
                {selectedItem.brand ? ` • ${selectedItem.brand}` : ""}
              </span>
            </div>
          </div>
        )}
      </div>

      {open && (
        <div
          ref={listRef}
          className="absolute z-40 mt-2 w-full max-h-[380px] overflow-auto rounded-md border bg-popover shadow-lg"
        >
          {filtered.length === 0 && (
            <div className="p-4 text-sm text-muted-foreground">
              No items found.
            </div>
          )}
          {filtered.map((item, idx) => {
            const isSelected = item.id === value;
            const isHover = idx === hoverIndex;
            const imgSrc =
              (Array.isArray(item.images) ? item.images[0] : undefined) ||
              "/placeholder.png";
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setHoverIndex(idx)}
                onClick={() => {
                  onSelect(item.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors ${
                  isHover ? "bg-muted" : ""
                } ${isSelected ? "bg-primary/10" : ""}`}
              >
                <div className="relative h-10 w-10 flex-shrink-0 overflow-hidden rounded">
                  <Image
                    src={imgSrc}
                    alt={item.name}
                    fill
                    sizes="40px"
                    className="object-cover"
                  />
                </div>
                <div className="flex flex-col flex-1">
                  <span className="font-medium line-clamp-1">{item.name}</span>
                  <span className="text-xs text-muted-foreground line-clamp-1">
                    {item.category?.name}
                    {item.brand ? ` • ${item.brand}` : ""}
                  </span>
                </div>
                {isSelected && <Check className="h-4 w-4 text-primary" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
