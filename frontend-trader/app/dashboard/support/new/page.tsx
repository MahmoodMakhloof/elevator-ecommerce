"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft } from "lucide-react";
import { toast } from "react-hot-toast";
import { useI18n } from "@/lib/i18n";

export default function NewTicketPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    category: "",
    message: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiClient.createTicket(formData);
      toast.success(t.support.ticketCreated);
      router.push("/dashboard/support");
    } catch (error: any) {
      toast.error(error.response?.data?.message || t.support.createTicketError || t.common.error);
    } finally {
      setLoading(false);
    }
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
        <h1 className="text-3xl font-semibold">{t.support.createTicket}</h1>
      </div>

      <Card className="border-border/70">
        <CardHeader>
          <CardTitle>{t.support.ticketDetails}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="title">{t.support.subject} *</Label>
              <Input
                id="title"
                placeholder={t.support.subjectPlaceholder}
                value={formData.title}
                onChange={(e) =>
                  setFormData({ ...formData, title: e.target.value })
                }
                required
              />
            </div>
            <div>
              <Label htmlFor="category">{t.support.category || t.listings.category}</Label>
              <Input
                id="category"
                placeholder={t.support.categoryPlaceholder || ''}
                value={formData.category}
                onChange={(e) =>
                  setFormData({ ...formData, category: e.target.value })
                }
              />
            </div>
            <div>
              <Label htmlFor="message">{t.support.message} *</Label>
              <Textarea
                id="message"
                placeholder={t.support.messagePlaceholder}
                value={formData.message}
                onChange={(e) =>
                  setFormData({ ...formData, message: e.target.value })
                }
                rows={8}
                required
              />
            </div>
            <div className="flex gap-3">
              <Button type="submit" disabled={loading}>
                {loading ? t.support.creating || t.common.loading : t.support.createTicket}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => router.push("/dashboard/support")}
              >
                {t.common.cancel}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
