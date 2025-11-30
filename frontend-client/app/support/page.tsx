"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import type { SupportTicket } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, MessageSquare, Clock, CheckCircle, XCircle } from "lucide-react";

const statusConfig = {
  OPEN: { label: "Open", color: "bg-blue-500", icon: MessageSquare },
  PENDING: { label: "Pending", color: "bg-yellow-500", icon: Clock },
  RESOLVED: { label: "Resolved", color: "bg-green-500", icon: CheckCircle },
  CLOSED: { label: "Closed", color: "bg-gray-500", icon: XCircle },
};

export default function SupportPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      router.push("/login?redirect=/support");
      return;
    }
    fetchTickets();
  }, [user, router]);

  const fetchTickets = async () => {
    try {
      const data = await apiClient.getTickets();
      setTickets(data);
    } catch (error) {
      console.error("Failed to fetch tickets:", error);
    } finally {
      setLoading(false);
    }
  };

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.3em] text-primary">
            Support
          </p>
          <h1 className="text-3xl font-semibold">My Tickets</h1>
        </div>
        <Button asChild>
          <Link href="/support/new">
            <Plus className="mr-2 h-4 w-4" />
            New Ticket
          </Link>
        </Button>
      </div>

      {loading ? (
        <div className="grid gap-4">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="border-border/70">
              <CardContent className="p-6">
                <div className="h-20 bg-muted animate-pulse rounded" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : tickets.length === 0 ? (
        <Card className="border-border/70">
          <CardContent className="p-12 text-center">
            <MessageSquare className="mx-auto h-12 w-12 text-muted-foreground" />
            <h3 className="mt-4 text-lg font-semibold">No tickets yet</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Create your first support ticket to get help from our team
            </p>
            <Button asChild className="mt-4">
              <Link href="/support/new">Create Ticket</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {tickets.map((ticket) => {
            const StatusIcon = statusConfig[ticket.status].icon;
            return (
              <Link key={ticket.id} href={`/support/${ticket.id}`}>
                <Card className="border-border/70 hover:shadow-md transition-shadow">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="font-semibold text-lg truncate">
                            {ticket.title}
                          </h3>
                          <Badge
                            className={`${
                              statusConfig[ticket.status].color
                            } text-white`}
                          >
                            <StatusIcon className="mr-1 h-3 w-3" />
                            {statusConfig[ticket.status].label}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground line-clamp-2">
                          {ticket.message}
                        </p>
                        <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
                          {ticket.category && (
                            <span className="bg-muted px-2 py-1 rounded">
                              {ticket.category}
                            </span>
                          )}
                          <span>
                            {new Date(ticket.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
