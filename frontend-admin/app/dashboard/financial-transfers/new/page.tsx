"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "react-hot-toast";
import { ArrowLeft, Upload, X } from "lucide-react";
import Link from "next/link";
import { useAuthStore } from "@/lib/store/auth.store";

interface Trader {
  id: string;
  companyName: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
}

export default function NewTransferPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const isAdmin = user?.role === "ADMIN";
  
  const [direction, setDirection] = useState<"PAYOUT" | "PAYIN">("PAYOUT");
  const [traderId, setTraderId] = useState("");
  const [traders, setTraders] = useState<Trader[]>([]);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"BANK_TRANSFER" | "CASH" | "MOBILE_WALLET" | "OTHER">("BANK_TRANSFER");
  const [referenceNote, setReferenceNote] = useState("");
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadTraders();
  }, []);

  const loadTraders = async () => {
    try {
      const data = await apiClient.getTraders();
      setTraders(data);
    } catch (error) {
      toast.error("Failed to load traders");
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
      toast.error("Please upload an image or PDF file");
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error("File size must be less than 5MB");
      return;
    }

    setAttachmentFile(file);
    toast.success("File selected");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!amount || parseFloat(amount) <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    if (!traderId) {
      toast.error("Please select a trader");
      return;
    }

    if (!attachmentFile) {
      toast.error("Please upload a receipt or invoice");
      return;
    }

    setSubmitting(true);
    try {
      if (direction === "PAYOUT") {
        await apiClient.createPayoutTransfer({
          traderId,
          amount: parseFloat(amount),
          currency: "EGP",
          method,
          referenceNote: referenceNote || undefined,
          file: attachmentFile,
        });
        toast.success("PAYOUT transfer created successfully");
      } else {
        await apiClient.createPayinTransfer({
          traderId,
          amount: parseFloat(amount),
          currency: "EGP",
          method,
          referenceNote: referenceNote || undefined,
          file: attachmentFile,
        });
        toast.success("PAYIN transfer created successfully");
      }
      router.push("/dashboard/financial-transfers");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to create transfer");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard/financial-transfers">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Create Financial Transfer</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Create a new financial transfer between platform and trader
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Transfer Details</CardTitle>
          <CardDescription>
            {direction === "PAYOUT"
              ? "Platform will pay the trader (PAYOUT)"
              : "Trader will pay the platform (PAYIN)"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="direction">Direction</Label>
              <Select
                value={direction}
                onValueChange={(value: "PAYOUT" | "PAYIN") => setDirection(value)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PAYOUT">PAYOUT (Platform → Trader)</SelectItem>
                  <SelectItem value="PAYIN">PAYIN (Trader → Platform)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="trader">
                Trader * 
                {direction === "PAYOUT" && " (Platform will pay this trader)"}
                {direction === "PAYIN" && " (This trader will pay the platform)"}
              </Label>
              <Select value={traderId} onValueChange={setTraderId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a trader" />
                </SelectTrigger>
                <SelectContent>
                  {traders.map((trader) => (
                    <SelectItem key={trader.id} value={trader.id}>
                      {trader.companyName} - {trader.user.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="amount">Amount (EGP) *</Label>
              <Input
                id="amount"
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="method">Payment Method *</Label>
              <Select
                value={method}
                onValueChange={(value: "BANK_TRANSFER" | "CASH" | "MOBILE_WALLET" | "OTHER") =>
                  setMethod(value)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BANK_TRANSFER">Bank Transfer</SelectItem>
                  <SelectItem value="CASH">Cash</SelectItem>
                  <SelectItem value="MOBILE_WALLET">Mobile Wallet</SelectItem>
                  <SelectItem value="OTHER">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="referenceNote">Reference Note</Label>
              <Textarea
                id="referenceNote"
                value={referenceNote}
                onChange={(e) => setReferenceNote(e.target.value)}
                placeholder="Optional reference note or description"
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="attachment">Receipt/Invoice *</Label>
              <div className="space-y-2">
                <Input
                  id="attachment"
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleFileUpload}
                  disabled={uploading}
                />
                {attachmentFile && (
                  <div className="flex items-center gap-2 p-2 bg-muted rounded-md">
                    <span className="text-sm text-muted-foreground flex-1 truncate">
                      {attachmentFile.name} ({(attachmentFile.size / 1024 / 1024).toFixed(2)} MB)
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setAttachmentFile(null)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">
                  Upload a receipt or invoice (Image or PDF, max 5MB)
                </p>
              </div>
            </div>

            <div className="flex gap-4">
              <Button type="submit" disabled={submitting || uploading}>
                {submitting ? "Creating..." : "Create Transfer"}
              </Button>
              <Link href="/dashboard/financial-transfers">
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

