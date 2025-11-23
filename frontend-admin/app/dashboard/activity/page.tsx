"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Activity, Search, Filter } from "lucide-react";
import { toast } from "react-hot-toast";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";

interface ActivityLog {
  id: string;
  type: string;
  entityType: string;
  entityId?: string;
  action: string;
  description: string;
  user?: {
    id: string;
    name: string;
    email: string;
  };
  trader?: {
    id: string;
    companyName: string;
  };
  metadata?: any;
  createdAt: string;
}

export default function ActivityPage() {
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  useEffect(() => {
    loadActivities();
  }, [typeFilter]);

  const loadActivities = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getActivityLogs({
        limit: 100,
        offset: 0,
        ...(typeFilter !== "all" && { entityType: typeFilter }),
      });
      setActivities(data.logs || []);
    } catch (error) {
      console.error("Error loading activities:", error);
      toast.error("Failed to load activity logs");
    } finally {
      setLoading(false);
    }
  };

  const filteredActivities = activities.filter((activity) => {
    const matchesSearch =
      !search ||
      activity.description.toLowerCase().includes(search.toLowerCase()) ||
      activity.user?.name?.toLowerCase().includes(search.toLowerCase()) ||
      activity.trader?.companyName?.toLowerCase().includes(search.toLowerCase());
    const matchesType = typeFilter === "all" || activity.entityType === typeFilter;
    return matchesSearch && matchesType;
  });

  const getActivityLink = (activity: ActivityLog) => {
    if (!activity.entityId) return null;
    switch (activity.entityType) {
      case "order":
        return `/dashboard/orders/${activity.entityId}`;
      case "product":
        return `/dashboard/products/${activity.entityId}`;
      case "user":
        return `/dashboard/users/${activity.entityId}`;
      case "trader":
        return `/dashboard/traders/${activity.entityId}`;
      case "category":
        return `/dashboard/categories/${activity.entityId}`;
      default:
        return null;
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case "order":
        return "default";
      case "product":
        return "secondary";
      case "user":
        return "outline";
      case "trader":
        return "default";
      case "category":
        return "secondary";
      default:
        return "outline";
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
          Activity Logs
        </h1>
        <p className="text-muted-foreground text-base md:text-lg mt-2">
          View recent activities and changes on the platform
        </p>
      </div>

      <Card className="border-2 shadow-lg">
        <CardContent className="p-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search activities..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger>
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="order">Orders</SelectItem>
                <SelectItem value="product">Products</SelectItem>
                <SelectItem value="user">Users</SelectItem>
                <SelectItem value="trader">Traders</SelectItem>
                <SelectItem value="category">Categories</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {filteredActivities.length === 0 ? (
        <Card className="border-2 shadow-lg">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <Activity className="h-16 w-16 text-muted-foreground/50 mb-4" />
            <p className="text-lg text-muted-foreground">No activities found</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredActivities.map((activity) => {
            const link = getActivityLink(activity);
            return (
              <Card key={activity.id} className="border-2 shadow-lg">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <Badge variant={getTypeColor(activity.entityType)}>
                          {activity.entityType}
                        </Badge>
                        <Badge variant="outline">{activity.action}</Badge>
                      </div>
                      <p className="font-medium">{activity.description}</p>
                      {(activity.user || activity.trader) && (
                        <p className="text-sm text-muted-foreground mt-1">
                          By: {activity.user?.name || activity.trader?.companyName || "System"}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground mt-2">
                        {new Date(activity.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {link && (
                      <Button variant="outline" size="sm" asChild>
                        <Link href={link}>View</Link>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

