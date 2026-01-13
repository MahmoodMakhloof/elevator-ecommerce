"use client";

import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiClient } from "@/lib/api/client";
import { isAxiosError } from "axios";
import { toast } from "react-hot-toast";
import { Loader2, Save, Calculator, TrendingUp, Timer } from "lucide-react";

interface PricingSettings {
  commissionRate: number;
  commissionRatePercent: number;
  commissionMaxCap: number;
  minimumMarginRate?: number;
  minimumMarginRatePercent?: number;
  currency: string;
  examples: Array<{
    supplierPrice: number;
    commission: number;
    minimumRequired?: number;
    finalPrice: number;
  }>;
  updatedAt?: string;
}

type ApiErrorPayload = {
  message?: string;
};

export default function PricingSettingsPage() {
  const [settings, setSettings] = useState<PricingSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [commissionRate, setCommissionRate] = useState("");
  const [commissionMaxCap, setCommissionMaxCap] = useState("");
  const [minimumMarginRate, setMinimumMarginRate] = useState("");
  const [supplierTimeoutMinutes, setSupplierTimeoutMinutes] = useState("");
  const [savingTimeout, setSavingTimeout] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const [pricing, system] = await Promise.all([
        apiClient.getAdminPricingSettings(),
        apiClient.getSystemSettings(),
      ]);

      setSettings(pricing);
      setCommissionRate((pricing.commissionRatePercent || 3).toString());
      setCommissionMaxCap((pricing.commissionMaxCap || 1000).toString());
      setMinimumMarginRate((pricing.minimumMarginRatePercent || 1).toString());

      try {
        const ordersSettings: Array<{
          key: string;
          value: string;
          label?: string;
          description?: string;
        }> = system?.orders || [];
        const timeoutSetting = ordersSettings.find(
          (s) => s.key === "supplier_accept_timeout_minutes"
        );
        setSupplierTimeoutMinutes(timeoutSetting?.value || "30");
      } catch {
        setSupplierTimeoutMinutes("30");
      }
    } catch (error: unknown) {
      console.error("Error fetching pricing settings:", error);
      let message = "Failed to load settings";
      if (isAxiosError(error)) {
        const data = (error.response?.data as ApiErrorPayload) || {};
        message = data.message || message;
      }
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);

      const rateValue = parseFloat(commissionRate);
      const capValue = parseFloat(commissionMaxCap);
      const marginValue = parseFloat(minimumMarginRate);

      if (isNaN(rateValue) || rateValue < 0 || rateValue > 100) {
        toast.error("Commission rate must be between 0 and 100");
        return;
      }

      if (isNaN(capValue) || capValue < 0) {
        toast.error("Commission max cap must be greater than 0");
        return;
      }

      if (isNaN(marginValue) || marginValue < 0 || marginValue > 100) {
        toast.error("Minimum margin rate must be between 0 and 100");
        return;
      }

      await apiClient.updateAdminPricingSettings({
        commissionRate: rateValue / 100, // Convert percentage to decimal
        commissionMaxCap: capValue,
        minimumMarginRate: marginValue / 100, // Convert percentage to decimal
      });

      toast.success("Pricing settings updated successfully");
      await fetchSettings();
    } catch (error: unknown) {
      console.error("Error saving pricing settings:", error);
      let message = "Failed to save settings";
      if (isAxiosError(error)) {
        const data = (error.response?.data as ApiErrorPayload) || {};
        message = data.message || message;
      }
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTimeout = async () => {
    try {
      setSavingTimeout(true);
      const minutes = parseInt(supplierTimeoutMinutes, 10);
      if (isNaN(minutes) || minutes <= 0) {
        toast.error("Timeout must be a positive number of minutes");
        return;
      }

      await apiClient.updateSystemSettings([
        {
          key: "supplier_accept_timeout_minutes",
          value: String(minutes),
        },
      ]);

      toast.success("Supplier timeout updated successfully");
      await fetchSettings();
    } catch (error: unknown) {
      console.error("Error saving supplier timeout:", error);
      let message = "Failed to save setting";
      if (isAxiosError(error)) {
        const data = (error.response?.data as ApiErrorPayload) || {};
        message = data.message || message;
      }
      toast.error(message);
    } finally {
      setSavingTimeout(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Pricing Settings</h1>
        <p className="text-muted-foreground mt-2">
          Configure commission rates and pricing rules for the platform
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Settings Form */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calculator className="h-5 w-5" />
              Commission Configuration
            </CardTitle>
            <CardDescription>
              Set the platform commission rate and maximum cap per item
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="commissionRate">Commission Rate (%)</Label>
              <Input
                id="commissionRate"
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={commissionRate}
                onChange={(e) => setCommissionRate(e.target.value)}
                placeholder="3.0"
              />
              <p className="text-xs text-muted-foreground">
                Percentage of supplier price charged as commission (e.g., 3 for
                3%)
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="commissionMaxCap">
                Maximum Commission Cap (EGP)
              </Label>
              <Input
                id="commissionMaxCap"
                type="number"
                step="1"
                min="0"
                value={commissionMaxCap}
                onChange={(e) => setCommissionMaxCap(e.target.value)}
                placeholder="1000"
              />
              <p className="text-xs text-muted-foreground">
                Maximum commission amount per item unit in Egyptian Pounds
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="minimumMarginRate">
                Minimum Margin Rate (%)
              </Label>
              <Input
                id="minimumMarginRate"
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={minimumMarginRate}
                onChange={(e) => setMinimumMarginRate(e.target.value)}
                placeholder="1.0"
              />
              <p className="text-xs text-muted-foreground">
                Minimum margin rate to ensure selling price is always greater than supplier price (e.g., 1 for 1%)
              </p>
            </div>

            <Button onClick={handleSave} disabled={saving} className="w-full">
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 mr-2" />
                  Save Settings
                </>
              )}
            </Button>

            {settings?.updatedAt && (
              <p className="text-xs text-muted-foreground text-center">
                Last updated: {new Date(settings.updatedAt).toLocaleString()}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Current Settings Display */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Current Configuration
            </CardTitle>
            <CardDescription>
              Active commission settings applied to all pricing calculations
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">
                  Commission Rate
                </p>
                <p className="text-2xl font-bold text-primary">
                  {settings?.commissionRatePercent}%
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">
                  Max Cap
                </p>
                <p className="text-2xl font-bold text-primary">
                  {settings?.commissionMaxCap} EGP
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">
                  Min Margin
                </p>
                <p className="text-2xl font-bold text-primary">
                  {settings?.minimumMarginRatePercent || 1}%
                </p>
              </div>
            </div>

            <div className="pt-4 border-t">
              <p className="text-sm font-medium mb-2">Pricing Formula:</p>
              <div className="bg-muted p-3 rounded-md space-y-1 text-sm font-mono">
                <div>Commission = min(</div>
                <div className="pl-4">
                  Supplier Price × {settings?.commissionRatePercent}%,
                </div>
                <div className="pl-4">{settings?.commissionMaxCap} EGP</div>
                <div>)</div>
                <div className="pt-2 border-t border-border mt-2">
                  Initial Price = Supplier Price + Commission
                </div>
                <div className="pt-2 border-t border-border mt-2">
                  Minimum Required = Supplier Price × (1 + {settings?.minimumMarginRatePercent || 1}%)
                </div>
                <div className="pt-2 border-t border-border mt-2 font-bold">
                  Final Price = max(Initial Price, Minimum Required)
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Supplier Assignment Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Timer className="h-5 w-5" />
            Supplier Assignment Timeout
          </CardTitle>
          <CardDescription>
            Configure how long a supplier has to accept an order assignment
            before fallback to the next supplier
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2 max-w-md">
            <Label htmlFor="supplierTimeoutMinutes">Timeout (minutes)</Label>
            <Input
              id="supplierTimeoutMinutes"
              type="number"
              min="1"
              step="1"
              value={supplierTimeoutMinutes}
              onChange={(e) => setSupplierTimeoutMinutes(e.target.value)}
              placeholder="30"
            />
            <p className="text-xs text-muted-foreground">
              After this time, pending assignments will timeout and the system
              will automatically try the next best supplier.
            </p>
          </div>

          <Button
            onClick={handleSaveTimeout}
            disabled={savingTimeout}
            className="w-full max-w-md"
          >
            {savingTimeout ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                Save Timeout
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Examples */}
      <Card>
        <CardHeader>
          <CardTitle>Pricing Examples</CardTitle>
          <CardDescription>
            See how commission is calculated for different supplier prices
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-2 font-medium">Supplier Price</th>
                  <th className="text-left p-2 font-medium">
                    Commission ({settings?.commissionRatePercent}%)
                  </th>
                  <th className="text-left p-2 font-medium">Min Required</th>
                  <th className="text-left p-2 font-medium">Final Price</th>
                  <th className="text-left p-2 font-medium">Your Profit</th>
                </tr>
              </thead>
              <tbody>
                {settings?.examples.map((example, idx) => {
                  const isCapped =
                    example.commission >= (settings?.commissionMaxCap || 0);
                  const initialPrice = example.supplierPrice + example.commission;
                  const isMinimumApplied = example.finalPrice > initialPrice;
                  const profit = example.finalPrice - example.supplierPrice;
                  return (
                    <tr key={idx} className="border-b hover:bg-muted/50">
                      <td className="p-2 font-medium">
                        {example.supplierPrice.toLocaleString()} EGP
                      </td>
                      <td className="p-2">
                        {example.commission.toLocaleString()} EGP
                        {isCapped && (
                          <span className="text-orange-600 ml-1">⚠️</span>
                        )}
                      </td>
                      <td className="p-2">
                        {example.minimumRequired ? (
                          <span className={isMinimumApplied ? "text-blue-600 font-medium" : "text-muted-foreground"}>
                            {example.minimumRequired.toLocaleString()} EGP
                            {isMinimumApplied && " ✓"}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>
                      <td className="p-2 font-bold">
                        {example.finalPrice.toLocaleString()} EGP
                      </td>
                      <td className="p-2 text-primary font-bold">
                        {profit.toLocaleString()} EGP
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground mt-4">
            ⚠️ = Commission capped at maximum limit | ✓ = Minimum margin applied to guarantee profit
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
