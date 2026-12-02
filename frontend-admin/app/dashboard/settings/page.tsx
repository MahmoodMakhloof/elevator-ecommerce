"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  RegistrySettingsTab,
  type SettingDefinition,
} from "@/components/settings/RegistrySettingsTab";
import { OrderDepositRulesCard } from "@/components/settings/OrderDepositRulesCard";
import { PricingTab } from "@/components/settings/tabs/PricingTab";
import { ShippingTab } from "@/components/settings/tabs/ShippingTab";
import { SystemTab } from "@/components/settings/tabs/SystemTab";
import { CalculatorTab } from "@/components/settings/tabs/CalculatorTab";
import { SystemSettingsGroups } from "@/components/settings/SystemSettingsGroups";
import { UnifiedSettings } from "@/components/settings/UnifiedSettings";
import { PageHeader, LoadingState, ErrorState } from "@/components/admin";
import {
  Phone,
  Building2,
  Percent,
  Receipt,
  Truck,
  Settings as SettingsIcon,
  Wrench,
  GitBranch,
  Calculator,
  BadgeCheck,
  Gavel,
  Recycle,
  Activity,
  LayoutGrid,
} from "lucide-react";

const isAssignmentCategory = (category: string) => category === "assignment";

/** Tab ids double as the ?tab= value, so every tab is linkable. */
const TABS = [
  // The unified registry screen (every business setting, grouped by domain).
  { id: "all", label: "كل الإعدادات", icon: LayoutGrid },
  { id: "contact", label: "التواصل والسوشيال", icon: Phone },
  { id: "company", label: "بيانات الشركة", icon: Building2 },
  { id: "pricing", label: "العمولات والتسعير", icon: Percent },
  { id: "deposits", label: "طريقة الدفع", icon: Receipt },
  { id: "shipping", label: "الشحن", icon: Truck },
  { id: "assignment", label: "الإسناد", icon: GitBranch },
  { id: "services", label: "الخدمات والمعاينات", icon: Wrench },
  { id: "pro", label: "أسعار الفنيين والشركات", icon: BadgeCheck },
  { id: "tenders", label: "المناقصات", icon: Gavel },
  { id: "usedMarket", label: "سوق المستعمل", icon: Recycle },
  { id: "analytics", label: "تتبّع الاستخدام", icon: Activity },
  { id: "calculator", label: "حاسبة الأسعار", icon: Calculator },
  { id: "system", label: "النظام", icon: SettingsIcon },
] as const;

type TabId = (typeof TABS)[number]["id"];

const REGISTRY_TABS: TabId[] = ["contact", "company", "services", "pro", "tenders", "usedMarket", "analytics"];

function SettingsScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const activeTab: TabId = TABS.some((t) => t.id === requestedTab)
    ? (requestedTab as TabId)
    : "all";

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [tabMeta, setTabMeta] = useState<
    Array<{ id: string; label: string; description: string }>
  >([]);
  const [definitions, setDefinitions] = useState<SettingDefinition[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [savedValues, setSavedValues] = useState<Record<string, string>>({});
  const [versions, setVersions] = useState<Record<string, string | null>>({});

  // A tab stays mounted once visited, so switching away and back never drops
  // edits a tab is holding in its own state (pricing, shipping, system).
  const [visited, setVisited] = useState<Set<TabId>>(new Set([activeTab]));
  useEffect(() => {
    setVisited((prev) =>
      prev.has(activeTab) ? prev : new Set(prev).add(activeTab),
    );
  }, [activeTab]);

  const loadRegistry = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiClient.getUnifiedSettings();
      setTabMeta(data.tabs);
      setDefinitions(data.definitions);
      setValues(data.values);
      setSavedValues(data.values);
      setVersions(data.versions ?? {});
    } catch (error) {
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRegistry();
  }, [loadRegistry]);

  const dirtyKeys = useMemo(
    () =>
      Object.keys(values).filter(
        (key) => (values[key] ?? "") !== (savedValues[key] ?? ""),
      ),
    [values, savedValues],
  );

  const isTabDirty = useCallback(
    (tab: TabId) =>
      dirtyKeys.some(
        (key) => definitions.find((d) => d.key === key)?.tab === tab,
      ),
    [dirtyKeys, definitions],
  );

  // Registry edits live in this component, so tab switches are safe; only
  // leaving the page altogether can lose them.
  useEffect(() => {
    if (dirtyKeys.length === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirtyKeys.length]);

  const selectTab = (tab: string) => {
    router.replace(`/dashboard/settings?tab=${tab}`, { scroll: false });
  };

  const setValue = (key: string, value: string) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  const onSaved = (
    updated: Record<string, string>,
    updatedVersions?: Record<string, string | null>,
  ) => {
    if (updatedVersions) setVersions((prev) => ({ ...prev, ...updatedVersions }));
    setValues((prev) => ({ ...prev, ...updated }));
    setSavedValues((prev) => ({ ...prev, ...updated }));
  };

  // The registry only feeds the contact / company / services / pro tabs; the other
  // tabs load their own data, so a failed registry load must not block them.
  const renderRegistryTab = (tab: TabId) => {
    if (loading) return <LoadingState variant="detail" />;
    if (loadError) {
      return <ErrorState error={loadError} onRetry={() => void loadRegistry()} />;
    }
    const meta = tabMeta.find((t) => t.id === tab);
    return (
      <RegistrySettingsTab
        title={meta?.label ?? ""}
        description={meta?.description ?? ""}
        definitions={definitions.filter((d) => d.tab === tab)}
        values={values}
        onChange={setValue}
        onSaved={onSaved}
        versions={versions}
        dirty={isTabDirty(tab)}
      />
    );
  };

  return (
    <div>
      <PageHeader
        title="الإعدادات"
        description="كل قرارات المنصة التجارية في مكان واحد، مجمّعة حسب المجال: النسب والمدد والحدود والرسوم ومفاتيح الربح. التبويبات الأخرى محرّرات متخصصة لبعض الإعدادات."
      />

      <Tabs value={activeTab} onValueChange={selectTab}>
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <TabsTrigger key={id} value={id} className="gap-2">
              <Icon className="h-4 w-4" />
              {label}
              {REGISTRY_TABS.includes(id) && isTabDirty(id) ? (
                <span
                  className="h-2 w-2 rounded-full bg-warning"
                  title="تعديلات غير محفوظة"
                  aria-label="تعديلات غير محفوظة"
                />
              ) : null}
            </TabsTrigger>
          ))}
        </TabsList>

        {visited.has("all") ? (
          <TabsContent value="all" className="mt-6" forceMount>
            <div hidden={activeTab !== "all"}>
              <UnifiedSettings onSaved={onSaved} />
            </div>
          </TabsContent>
        ) : null}

        <TabsContent value="contact" className="mt-6">
          {renderRegistryTab("contact")}
        </TabsContent>

        <TabsContent value="company" className="mt-6">
          {renderRegistryTab("company")}
        </TabsContent>

        <TabsContent value="services" className="mt-6">
          {renderRegistryTab("services")}
        </TabsContent>

        <TabsContent value="pro" className="mt-6">
          {renderRegistryTab("pro")}
        </TabsContent>

        <TabsContent value="tenders" className="mt-6">
          {renderRegistryTab("tenders")}
        </TabsContent>
        <TabsContent value="usedMarket" className="mt-6">
          {renderRegistryTab("usedMarket")}
        </TabsContent>
        <TabsContent value="analytics" className="mt-6">
          {renderRegistryTab("analytics")}
        </TabsContent>

        {/* forceMount keeps a visited tab's unsaved edits alive across switches */}
        {visited.has("pricing") ? (
          <TabsContent value="pricing" className="mt-6" forceMount>
            <div hidden={activeTab !== "pricing"}>
              <PricingTab />
            </div>
          </TabsContent>
        ) : null}

        {visited.has("deposits") ? (
          <TabsContent value="deposits" className="mt-6" forceMount>
            <div hidden={activeTab !== "deposits"}>
              <OrderDepositRulesCard />
            </div>
          </TabsContent>
        ) : null}

        {visited.has("shipping") ? (
          <TabsContent value="shipping" className="mt-6" forceMount>
            <div hidden={activeTab !== "shipping"}>
              <ShippingTab />
            </div>
          </TabsContent>
        ) : null}

        {visited.has("assignment") ? (
          <TabsContent value="assignment" className="mt-6" forceMount>
            <div hidden={activeTab !== "assignment"}>
              <SystemSettingsGroups includeCategory={isAssignmentCategory} />
            </div>
          </TabsContent>
        ) : null}

        {visited.has("calculator") ? (
          <TabsContent value="calculator" className="mt-6" forceMount>
            <div hidden={activeTab !== "calculator"}>
              <CalculatorTab />
            </div>
          </TabsContent>
        ) : null}

        {visited.has("system") ? (
          <TabsContent value="system" className="mt-6" forceMount>
            <div hidden={activeTab !== "system"}>
              <SystemTab />
            </div>
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div>
          <PageHeader title="الإعدادات" />
          <LoadingState variant="detail" />
        </div>
      }
    >
      <SettingsScreen />
    </Suspense>
  );
}
