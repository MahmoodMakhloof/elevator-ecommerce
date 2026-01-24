"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface SupportTicket {
  id: string;
  title: string;
  message: string;
  status: string;
  category?: string;
  createdAt: string;
  updatedAt: string;
}

export default function TicketDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { t, locale } = useI18n();
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (params.id) {
      fetchTicket(params.id as string);
    }
  }, [params.id]);

  const fetchTicket = async (id: string) => {
    try {
      const data = await apiClient.getTicket(id);
      setTicket(data);
    } catch (e) {
      router.push("/dashboard/support");
    } finally {
      setLoading(false);
    }
  };

  if (loading) return null;
  if (!ticket) return null;

  // Helper to get localized status label
  const getStatusLabel = (status: string) => {
    const statusMap: Record<string, string> = {
      'open': t.support.status.open,
      'inProgress': t.support.status.inProgress,
      'resolved': t.support.status.resolved,
      'closed': t.support.status.closed,
    };
    return statusMap[status] || status;
  };

  return (
    <div className="space-y-6">
      <div>
        <Button variant="outline" size="sm" asChild className="mb-4">
          <Link href="/dashboard/support">
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t.support.backToTickets || t.common.back}
          </Link>
        </Button>
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <p className="text-sm uppercase tracking-[0.3em] text-primary">
              {locale === 'ar' ? `تذكرة #${ticket.id.slice(0, 8)}` : `Ticket #${ticket.id.slice(0, 8)}`}
            </p>
            <h1 className="text-3xl font-semibold">{ticket.title}</h1>
          </div>
          <Badge>{getStatusLabel(ticket.status)}</Badge>
        </div>
      </div>

      <Card className="border-border/70">
        <CardHeader>
          <CardTitle>{t.support.ticketDetails}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-sm text-muted-foreground">{t.support.category || t.listings.category}</p>
              <p className="font-medium">{ticket.category || (locale === 'ar' ? 'عام' : 'General')}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{t.support.createdAt || t.common.date}</p>
              <p className="font-medium">
                {new Date(ticket.createdAt).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}
              </p>
            </div>
          </div>

          <div>
            <p className="text-sm text-muted-foreground mb-2">{t.support.message}</p>
            <div className="bg-muted p-4 rounded-lg">
              <p className="whitespace-pre-wrap">{ticket.message}</p>
            </div>
          </div>

          <div className="pt-4 border-t">
            <p className="text-sm text-muted-foreground">
              {t.support.lastUpdated || (locale === 'ar' ? 'آخر تحديث' : 'Last updated')}: {new Date(ticket.updatedAt).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
