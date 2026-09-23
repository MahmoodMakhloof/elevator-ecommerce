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
import { arabicName } from "@/lib/i18n";

interface CategorySelectProps {
  value?: string;
  onValueChange: (value: string) => void;
  categories: Category[];
  placeholder?: string;
  includeSubcategories?: boolean;
  excludeIds?: string[]; // IDs to exclude (e.g., current category to prevent circular refs)
}

export function CategorySelect({
  value,
  onValueChange,
  categories,
  placeholder = "اختر التصنيف",
  includeSubcategories = true,
  excludeIds = [],
}: CategorySelectProps) {
  const shouldExclude = (categoryId: string): boolean => {
    return excludeIds.includes(categoryId);
  };

  const renderCategory = (category: Category, level: number = 0): React.ReactNode => {
    if (shouldExclude(category.id)) {
      return null;
    }

    const indent = level > 0 ? "  ".repeat(level) : "";
    const prefix = level > 0 ? "└─ " : "";

    return (
      <React.Fragment key={category.id}>
        <SelectItem value={category.id}>
          {indent}
          {prefix}
          {arabicName(category)}
        </SelectItem>
        {includeSubcategories &&
          category.children &&
          category.children.map((child) => renderCategory(child, level + 1))}
      </React.Fragment>
    );
  };

  return (
    <Select value={value || undefined} onValueChange={(val) => onValueChange(val || "")}>
      <SelectTrigger>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__none__">بدون (تصنيف رئيسي)</SelectItem>
        {categories.map((category) => renderCategory(category))}
      </SelectContent>
    </Select>
  );
}

