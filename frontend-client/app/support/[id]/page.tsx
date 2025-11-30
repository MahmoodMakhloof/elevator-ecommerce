"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import type { SupportTicket } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  MessageSquare,
  Clock,
  CheckCircle,
  XCircle,
} from "lucide-react";

const statusConfig = {
  OPEN: { label: "Open", color: "bg-blue-500", icon: MessageSquare },
  PENDING: { label: "Pending", color: "bg-yellow-500", icon: Clock },
  RESOLVED: { label: "Resolved", color: "bg-green-500", icon: CheckCircle },
  CLOSED: { label: "Closed", color: "bg-gray-500", icon: XCircle },
};

export default function TicketDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { user } = useAuthStore();
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      router.push("/login?redirect=/support");
      return;
    }
    if (params.id) {
      fetchTicket(params.id as string);
    }
  }, [user, params.id, router]);

  const fetchTicket = async (id: string) => {
    try {
      const data = await apiClient.getTicket(id);
      setTicket(data);
    } catch (error) {
      console.error("Failed to fetch ticket:", error);
      router.push("/support");
    } finally {
      setLoading(false);
    }
  };

  if (!user || loading) return null;

  if (!ticket) {
    return (
      <div className="text-center py-12">
        <p>Ticket not found</p>
        <Button asChild className="mt-4">
          <Link href="/support">Back to Tickets</Link>
        </Button>
      </div>
    );
  }

  const StatusIcon = statusConfig[ticket.status].icon;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <Button variant="outline" size="sm" asChild className="mb-4">
          <Link href="/support">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Tickets
          </Link>
        </Button>
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <p className="text-sm uppercase tracking-[0.3em] text-primary">
              Ticket #{ticket.id.slice(0, 8)}
            </p>
            <h1 className="text-3xl font-semibold">{ticket.title}</h1>
          </div>
          <Badge className={`${statusConfig[ticket.status].color} text-white`}>
            <StatusIcon className="mr-1 h-4 w-4" />
            {statusConfig[ticket.status].label}
          </Badge>
        </div>
      </div>

      <Card className="border-border/70">
        <CardHeader>
          <CardTitle>Ticket Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-sm text-muted-foreground">Category</p>
              <p className="font-medium">{ticket.category || "General"}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Created</p>
              <p className="font-medium">
                {new Date(ticket.createdAt).toLocaleString()}
              </p>
            </div>
          </div>

          <div>
            <p className="text-sm text-muted-foreground mb-2">Message</p>
            <div className="bg-muted p-4 rounded-lg">
              <p className="whitespace-pre-wrap">{ticket.message}</p>
            </div>
          </div>

          {ticket.attachments && (
            <div>
              <p className="text-sm text-muted-foreground mb-2">Attachments</p>
              <div className="text-sm">
                {JSON.parse(ticket.attachments).map(
                  (url: string, idx: number) => (
                    <a
                      key={idx}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline block"
                    >
                      Attachment {idx + 1}
                    </a>
                  )
                )}
              </div>
            </div>
          )}

          <div className="pt-4 border-t">
            <p className="text-sm text-muted-foreground">
              Last updated: {new Date(ticket.updatedAt).toLocaleString()}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
