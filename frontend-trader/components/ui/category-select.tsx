"use client";

import React from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Category } from "@/lib/types";

interface CategorySelectProps {
  value?: string;
  onValueChange: (value: string) => void;
  categories: Category[];
  placeholder?: string;
  includeSubcategories?: boolean;
}

export function CategorySelect({
  value,
  onValueChange,
  categories,
  placeholder = "Select category",
  includeSubcategories = true,
}: CategorySelectProps) {
  const renderCategory = (category: Category, level: number = 0) => {
    const indent = level > 0 ? "  ".repeat(level) : "";
    const prefix = level > 0 ? "└─ " : "";

    return (
      <div key={category.id}>
        <SelectItem value={category.id}>
          {indent}
          {prefix}
          {category.name}
        </SelectItem>
        {includeSubcategories &&
          category.children &&
          category.children.map((child: Category) =>
            renderCategory(child, level + 1)
          )}
      </div>
    );
  };

  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {categories.map((category) => renderCategory(category))}
      </SelectContent>
    </Select>
  );
}
