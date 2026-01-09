"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/lib/utils";
import { toast } from "react-hot-toast";
import {
  ArrowLeft,
  CheckCircle,
  XCircle,
  Clock,
  Download,
  User,
  Calendar,
  FileText,
} from "lucide-react";
import Link from "next/link";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface FinancialTransfer {
  id: string;
  direction: "PAYOUT" | "PAYIN";
  amount: number;
  currency: string;
  method: string;
  status: "PENDING_CONFIRMATION" | "CONFIRMED" | "REJECTED";
  initiatedBy: "ADMIN" | "TRADER";
  referenceNote?: string;
  attachmentUrl?: string;
  fromUser: {
    id: string;
    name: string;
    email: string;
  };
  toUser: {
    id: string;
    name: string;
    email: string;
  };
  confirmedAt?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export default function TransferDetailsPage() {
  const router = useRouter();
  const params = useParams();
  const transferId = params.id as string;

  const [transfer, setTransfer] = useState<FinancialTransfer | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [confirmNotes, setConfirmNotes] = useState("");

  const { user } = useAuthStore();

  useEffect(() => {
    loadTransfer();
  }, [transferId]);

  const loadTransfer = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getTransfer(transferId);
      setTransfer(data);
    } catch (error) {
      toast.error("Failed to load transfer");
      router.push("/dashboard/financial-transfers");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    if (!transfer) return;

    // Check if user is the receiver
    const isReceiver = transfer.toUser.id === user?.id;
    if (!isReceiver && user?.role !== "ADMIN") {
      toast.error("Only the receiver can confirm this transfer");
      return;
    }

    setConfirming(true);
    try {
      await apiClient.confirmTransfer(transferId, confirmNotes || undefined);
      toast.success("Transfer confirmed successfully");
      loadTransfer();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to confirm transfer");
    } finally {
      setConfirming(false);
    }
  };

  const handleReject = async () => {
    if (!transfer) return;

    if (!rejectionReason.trim()) {
      toast.error("Please provide a rejection reason");
      return;
    }

    // Check if user is the receiver
    const isReceiver = transfer.toUser.id === user?.id;
    if (!isReceiver && user?.role !== "ADMIN") {
      toast.error("Only the receiver can reject this transfer");
      return;
    }

    setRejecting(true);
    try {
      await apiClient.rejectTransfer(transferId, rejectionReason);
      toast.success("Transfer rejected");
      loadTransfer();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to reject transfer");
    } finally {
      setRejecting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const config: Record<
      string,
      { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: any }
    > = {
      PENDING_CONFIRMATION: {
        label: "Pending Confirmation",
        variant: "secondary",
        icon: Clock,
      },
      CONFIRMED: {
        label: "Confirmed",
        variant: "default",
        icon: CheckCircle,
      },
      REJECTED: {
        label: "Rejected",
        variant: "destructive",
        icon: XCircle,
      },
    };

    const statusConfig = config[status] || config.PENDING_CONFIRMATION;
    const Icon = statusConfig.icon;

    return (
      <Badge variant={statusConfig.variant} className="flex items-center gap-1 w-fit">
        <Icon className="h-3 w-3" />
        {statusConfig.label}
      </Badge>
    );
  };

  const canConfirmOrReject = () => {
    if (!transfer || !user) return false;
    if (transfer.status !== "PENDING_CONFIRMATION") return false;
    const isReceiver = transfer.toUser.id === user.id;
    return isReceiver;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <Clock className="h-8 w-8 animate-spin mx-auto mb-4 text-muted-foreground" />
          <p className="text-muted-foreground">Loading transfer details...</p>
        </div>
      </div>
    );
  }

  if (!transfer) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground">Transfer not found</p>
        <Link href="/dashboard/financial-transfers">
          <Button variant="outline" className="mt-4">
            Back to Transfers
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard/financial-transfers">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold sm:text-3xl">Transfer Details</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Transfer ID: {transfer.id}
          </p>
        </div>
        {getStatusBadge(transfer.status)}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Transfer Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="text-muted-foreground">Direction</Label>
              <div className="mt-1">
                {transfer.direction === "PAYOUT" ? (
                  <Badge className="bg-blue-500">Platform → You</Badge>
                ) : (
                  <Badge className="bg-green-500">You → Platform</Badge>
                )}
              </div>
            </div>

            <div>
              <Label className="text-muted-foreground">Amount</Label>
              <div className="mt-1 text-2xl font-bold">
                {formatCurrency(transfer.amount, transfer.currency)}
              </div>
            </div>

            <div>
              <Label className="text-muted-foreground">Payment Method</Label>
              <div className="mt-1">
                <Badge variant="outline">{transfer.method}</Badge>
              </div>
            </div>

            <div>
              <Label className="text-muted-foreground">Initiated By</Label>
              <div className="mt-1">
                <Badge variant="outline">{transfer.initiatedBy}</Badge>
              </div>
            </div>

            {transfer.referenceNote && (
              <div>
                <Label className="text-muted-foreground">Reference Note</Label>
                <p className="mt-1 text-sm">{transfer.referenceNote}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Parties</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="text-muted-foreground flex items-center gap-2">
                <User className="h-4 w-4" />
                From
              </Label>
              <div className="mt-1">
                <div className="font-medium">{transfer.fromUser.name}</div>
                <div className="text-sm text-muted-foreground">{transfer.fromUser.email}</div>
              </div>
            </div>

            <div>
              <Label className="text-muted-foreground flex items-center gap-2">
                <User className="h-4 w-4" />
                To
              </Label>
              <div className="mt-1">
                <div className="font-medium">{transfer.toUser.name}</div>
                <div className="text-sm text-muted-foreground">{transfer.toUser.email}</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Timeline</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <div>
                <Label className="text-muted-foreground">Created</Label>
                <div className="text-sm">
                  {new Date(transfer.createdAt).toLocaleString()}
                </div>
              </div>
            </div>

            {transfer.confirmedAt && (
              <div className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-green-500" />
                <div>
                  <Label className="text-muted-foreground">Confirmed</Label>
                  <div className="text-sm">
                    {new Date(transfer.confirmedAt).toLocaleString()}
                  </div>
                </div>
              </div>
            )}

            {transfer.rejectedAt && (
              <div className="flex items-center gap-2">
                <XCircle className="h-4 w-4 text-red-500" />
                <div>
                  <Label className="text-muted-foreground">Rejected</Label>
                  <div className="text-sm">
                    {new Date(transfer.rejectedAt).toLocaleString()}
                  </div>
                </div>
              </div>
            )}

            {transfer.rejectionReason && (
              <div>
                <Label className="text-muted-foreground">Rejection Reason</Label>
                <p className="mt-1 text-sm text-red-600">{transfer.rejectionReason}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {transfer.attachmentUrl && (
          <Card>
            <CardHeader>
              <CardTitle>Attachment</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <a
                  href={transfer.attachmentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-blue-600 hover:underline flex items-center gap-2"
                >
                  View Attachment
                  <Download className="h-3 w-3" />
                </a>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {canConfirmOrReject() && (
        <Card>
          <CardHeader>
            <CardTitle>Actions</CardTitle>
            <CardDescription>
              {transfer.direction === "PAYOUT"
                ? "Confirm that you received the payment from the platform"
                : "This transfer is waiting for platform confirmation"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {transfer.direction === "PAYOUT" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="confirmNotes">Confirmation Notes (Optional)</Label>
                  <Textarea
                    id="confirmNotes"
                    value={confirmNotes}
                    onChange={(e) => setConfirmNotes(e.target.value)}
                    placeholder="Add any notes about the confirmation..."
                    rows={3}
                  />
                </div>

                <div className="flex gap-4">
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button disabled={confirming || rejecting}>
                        <CheckCircle className="h-4 w-4 mr-2" />
                        Confirm Transfer
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Confirm Transfer</AlertDialogTitle>
                        <AlertDialogDescription>
                          Are you sure you want to confirm this transfer? This will create ledger
                          entries and update balances. This action cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleConfirm} disabled={confirming}>
                          {confirming ? "Confirming..." : "Confirm"}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>

                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="destructive" disabled={confirming || rejecting}>
                        <XCircle className="h-4 w-4 mr-2" />
                        Reject Transfer
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Reject Transfer</AlertDialogTitle>
                        <AlertDialogDescription>
                          Please provide a reason for rejecting this transfer. This action cannot be
                          undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Label htmlFor="rejectionReason">Rejection Reason *</Label>
                          <Textarea
                            id="rejectionReason"
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            placeholder="Enter the reason for rejection..."
                            rows={3}
                            required
                          />
                        </div>
                      </div>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={handleReject}
                          disabled={rejecting || !rejectionReason.trim()}
                          className="bg-red-600 hover:bg-red-700"
                        >
                          {rejecting ? "Rejecting..." : "Reject"}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </>
            )}
            {transfer.direction === "PAYIN" && (
              <div className="p-4 bg-muted rounded-lg">
                <p className="text-sm text-muted-foreground">
                  This transfer is waiting for platform confirmation. You will be notified once it's confirmed.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}





