"use client";

import { useState, useEffect } from "react";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, Webhook, Search } from "lucide-react";
import { toast } from "react-hot-toast";

interface WebhookEvent {
  id: string;
  provider: string;
  orderId: string;
  eventType: string;
  payload: any;
  receivedAt: string;
}

export default function WebhooksPage() {
  const [events, setEvents] = useState<WebhookEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [providerFilter, setProviderFilter] = useState<string>("");

  useEffect(() => {
    loadEvents();
  }, []);

  const loadEvents = async () => {
    setLoading(true);
    try {
      const params: any = { limit: 100 };
      if (providerFilter) {
        params.provider = providerFilter;
      }
      const data = await apiClient.getWebhookEvents(params);
      setEvents(data.events || []);
    } catch (error) {
      console.error("Error loading webhook events:", error);
      toast.error("Failed to load webhook events");
    } finally {
      setLoading(false);
    }
  };

  const filteredEvents = events.filter((event) => {
    if (search) {
      const searchLower = search.toLowerCase();
      return (
        event.orderId.toLowerCase().includes(searchLower) ||
        event.provider.toLowerCase().includes(searchLower) ||
        event.eventType.toLowerCase().includes(searchLower)
      );
    }
    return true;
  });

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
          Webhook Events
        </h1>
        <p className="text-muted-foreground text-base md:text-lg mt-2">
          View and monitor webhook events from payment providers
        </p>
      </div>

      <Card className="border-2 shadow-lg">
        <CardContent className="p-4">
          <div className="flex gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by order ID, provider, or event type..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm text-muted-foreground">Provider:</label>
              <select
                value={providerFilter}
                onChange={(e) => {
                  setProviderFilter(e.target.value);
                  loadEvents();
                }}
                className="rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="">All Providers</option>
                <option value="fawry">Fawry</option>
                <option value="paymob">Paymob</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {filteredEvents.length === 0 ? (
        <Card className="border-2 shadow-lg">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <Webhook className="h-16 w-16 text-muted-foreground/50 mb-4" />
            <p className="text-lg text-muted-foreground">No webhook events found</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredEvents.map((event) => (
            <Card key={event.id} className="border-2 hover:shadow-lg transition-all duration-300">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Webhook className="h-5 w-5 text-primary" />
                    <CardTitle className="text-lg">{event.eventType}</CardTitle>
                  </div>
                  <Badge variant="secondary">{event.provider}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="text-sm text-muted-foreground">Order ID</p>
                    <p className="font-medium">{event.orderId}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Received At</p>
                    <p className="font-medium">{new Date(event.receivedAt).toLocaleString()}</p>
                  </div>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground mb-2">Payload</p>
                  <pre className="bg-muted p-4 rounded-lg overflow-auto text-xs">
                    {JSON.stringify(event.payload, null, 2)}
                  </pre>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

