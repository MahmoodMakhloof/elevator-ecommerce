"use client";

import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import {
  Boxes,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  EyeOff,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { apiClient } from "@/lib/api/client";

/**
 * The standard cabin catalog.
 *
 * Everything here is defined once by the platform and priced by every factory,
 * which is what makes their quotes comparable and lets the system pick one
 * automatically. Adding a whole new kind of choice — handrails, lighting,
 * ventilation — is a group added here, not a code change.
 */

type PricingBasis =
  | "FLAT"
  | "PER_SQM_WALL"
  | "PER_SQM_CEILING"
  | "PER_SQM_FLOOR"
  | "PER_DOOR"
  | "PER_CBM";

const BASIS_LABEL: Record<PricingBasis, string> = {
  FLAT: "Flat — charged once",
  PER_SQM_WALL: "Per m² of wall area",
  PER_SQM_CEILING: "Per m² of ceiling",
  PER_SQM_FLOOR: "Per m² of floor",
  PER_DOOR: "Per door",
  PER_CBM: "Per m³ of cabin volume",
};

const BASIS_SHORT: Record<PricingBasis, string> = {
  FLAT: "flat",
  PER_SQM_WALL: "/m² wall",
  PER_SQM_CEILING: "/m² ceiling",
  PER_SQM_FLOOR: "/m² floor",
  PER_DOOR: "/door",
  PER_CBM: "/m³",
};

interface CabinOption {
  id: string;
  groupId: string;
  code: string;
  name: string;
  nameAr?: string | null;
  image?: string | null;
  sortOrder: number;
  isActive: boolean;
}

interface OptionGroup {
  id: string;
  code: string;
  name: string;
  nameAr?: string | null;
  pricingBasis: PricingBasis;
  selectionMode: "SINGLE" | "MULTI";
  isRequired: boolean;
  sortOrder: number;
  isActive: boolean;
  options: CabinOption[];
}

export default function CabinCatalogPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex items-center gap-2">
          <Boxes className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">Cabin Catalog</h1>
        </div>
        <p className="max-w-3xl text-sm text-muted-foreground">
          The options every customer designs with and every factory prices against. One shared
          catalog is what makes factory quotes comparable, so the system can rank them and assign a
          job on its own.
        </p>
      </header>

      <Tabs defaultValue="groups">
        <TabsList>
          <TabsTrigger value="groups">Options</TabsTrigger>
          <TabsTrigger value="models">Standard models</TabsTrigger>
        </TabsList>
        <TabsContent value="groups">
          <OptionGroups />
        </TabsContent>
        <TabsContent value="models">
          <StandardModels />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ───────────────────────── option groups ─────────────────────────

function OptionGroups() {
  const [groups, setGroups] = useState<OptionGroup[] | null>(null);
  const [editingGroup, setEditingGroup] = useState<OptionGroup | "new" | null>(null);
  const [editingOption, setEditingOption] = useState<
    { group: OptionGroup; option: CabinOption | null } | null
  >(null);

  const load = () => {
    apiClient
      .getCabinOptionGroups()
      .then(setGroups)
      .catch(() => toast.error("Could not load the catalog"));
  };

  useEffect(load, []);

  const removeOption = async (option: CabinOption) => {
    if (!confirm(`Delete "${option.name}"?`)) return;
    try {
      await apiClient.deleteCabinOption(option.id);
      toast.success("Option deleted");
      load();
    } catch (e: any) {
      // The API refuses when a model or saved design still uses it, and explains
      // that deactivating is the safe alternative. Show that, not a generic error.
      toast.error(e?.response?.data?.message ?? "Could not delete this option");
    }
  };

  const removeGroup = async (group: OptionGroup) => {
    if (!confirm(`Delete the "${group.name}" group?`)) return;
    try {
      await apiClient.deleteCabinOptionGroup(group.id);
      toast.success("Group deleted");
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? "Could not delete this group");
    }
  };

  if (!groups) return <p className="mt-4 text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="mt-4 space-y-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setEditingGroup("new")}>
          <Plus className="h-4 w-4" />
          Add group
        </Button>
      </div>

      {groups.length === 0 && (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium">No option groups yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            A group is a category of choice — wall material, ceiling design, handrail. Add one, then
            add the options customers pick from.
          </p>
          <Button className="mt-4" size="sm" onClick={() => setEditingGroup("new")}>
            <Plus className="h-4 w-4" />
            Add the first group
          </Button>
        </Card>
      )}

      {groups.map((group) => (
        <Card key={group.id} className="overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/30 p-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{group.name}</h3>
                {group.nameAr && (
                  <span className="text-sm text-muted-foreground" dir="rtl">
                    {group.nameAr}
                  </span>
                )}
                {group.isRequired && <Badge variant="secondary">Required</Badge>}
                {group.selectionMode === "MULTI" && <Badge variant="outline">Multi-select</Badge>}
                {!group.isActive && (
                  <Badge variant="outline">
                    <EyeOff className="h-3 w-3" /> Hidden
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Priced {BASIS_LABEL[group.pricingBasis].toLowerCase()} ·{" "}
                <code className="font-mono">{group.code}</code>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setEditingOption({ group, option: null })}>
                <Plus className="h-4 w-4" />
                Add option
              </Button>
              <button
                onClick={() => setEditingGroup(group)}
                className="rounded p-1.5 hover:bg-muted"
                aria-label={`Edit ${group.name}`}
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                onClick={() => removeGroup(group)}
                className="rounded p-1.5 text-destructive hover:bg-destructive/10"
                aria-label={`Delete ${group.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {group.options.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No options yet. Customers cannot complete a design while a required group is empty.
            </p>
          ) : (
            <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3">
              {group.options.map((option) => (
                <div
                  key={option.id}
                  className="flex items-center gap-3 rounded-lg border p-2.5"
                >
                  <span
                    className="h-9 w-9 shrink-0 rounded border bg-cover bg-center"
                    style={
                      option.image
                        ? { backgroundImage: `url(${option.image})` }
                        : { backgroundColor: swatchColor(option.name) }
                    }
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{option.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {option.nameAr || <code className="font-mono">{option.code}</code>}
                    </p>
                  </div>
                  {!option.isActive && <Badge variant="outline">Hidden</Badge>}
                  <button
                    onClick={() => setEditingOption({ group, option })}
                    className="rounded p-1.5 hover:bg-muted"
                    aria-label={`Edit ${option.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => removeOption(option)}
                    className="rounded p-1.5 text-destructive hover:bg-destructive/10"
                    aria-label={`Delete ${option.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>
      ))}

      {editingGroup && (
        <GroupForm
          group={editingGroup === "new" ? null : editingGroup}
          onClose={() => setEditingGroup(null)}
          onSaved={() => {
            setEditingGroup(null);
            load();
          }}
        />
      )}

      {editingOption && (
        <OptionForm
          group={editingOption.group}
          option={editingOption.option}
          onClose={() => setEditingOption(null)}
          onSaved={() => {
            setEditingOption(null);
            load();
          }}
        />
      )}
    </div>
  );
}

/** Thin wrapper over the Radix dialog so the three forms below stay readable. */
function FormDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

function swatchColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h}, 20%, 60%)`;
}

const field = "h-10 w-full rounded-md border bg-background px-3 text-sm";

function GroupForm({
  group,
  onClose,
  onSaved,
}: {
  group: OptionGroup | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<any>(
    group ?? {
      code: "",
      name: "",
      nameAr: "",
      pricingBasis: "FLAT",
      selectionMode: "SINGLE",
      isRequired: false,
      sortOrder: 0,
      isActive: true,
    },
  );
  const [saving, setSaving] = useState(false);
  const set = (patch: any) => setForm((f: any) => ({ ...f, ...patch }));

  const basisChanged = !!group && form.pricingBasis !== group.pricingBasis;

  const submit = async () => {
    if (!form.name.trim() || !form.code.trim()) {
      toast.error("Name and code are both required");
      return;
    }
    setSaving(true);
    const payload = {
      code: form.code.trim(),
      name: form.name.trim(),
      nameAr: form.nameAr || undefined,
      pricingBasis: form.pricingBasis,
      selectionMode: form.selectionMode,
      isRequired: !!form.isRequired,
      sortOrder: Number(form.sortOrder) || 0,
      isActive: !!form.isActive,
    };
    try {
      if (group) await apiClient.updateCabinOptionGroup(group.id, payload);
      else await apiClient.createCabinOptionGroup(payload);
      toast.success("Group saved");
      onSaved();
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? "Could not save this group");
      setSaving(false);
    }
  };

  return (
    <FormDialog title={group ? "Edit group" : "Add group"} onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">Name</span>
            <input className={field} value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">Arabic name</span>
            <input
              className={field}
              value={form.nameAr ?? ""}
              onChange={(e) => set({ nameAr: e.target.value })}
              dir="rtl"
            />
          </label>
        </div>

        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">
            Code — used in the API, cannot be two groups the same
          </span>
          <input
            className={`${field} font-mono`}
            value={form.code}
            onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/\s+/g, "_") })}
            placeholder="HANDRAIL"
            dir="ltr"
            disabled={!!group}
          />
        </label>

        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">How factories price this</span>
          <select
            className={field}
            value={form.pricingBasis}
            onChange={(e) => set({ pricingBasis: e.target.value })}
          >
            {Object.entries(BASIS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        {basisChanged && (
          <p className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Every price factories already entered here is expressed in the old unit. Saving is
              refused while any exist — create a new group instead.
            </span>
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">Customer may pick</span>
            <select
              className={field}
              value={form.selectionMode}
              onChange={(e) => set({ selectionMode: e.target.value })}
            >
              <option value="SINGLE">One option</option>
              <option value="MULTI">Several options</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">Order in the configurator</span>
            <input
              type="number"
              className={field}
              value={form.sortOrder}
              onChange={(e) => set({ sortOrder: Number(e.target.value) })}
              dir="ltr"
            />
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!!form.isRequired}
            onChange={(e) => set({ isRequired: e.target.checked })}
          />
          Every design must choose from this group
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!!form.isActive}
            onChange={(e) => set({ isActive: e.target.checked })}
          />
          Show to customers
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save group
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}

function OptionForm({
  group,
  option,
  onClose,
  onSaved,
}: {
  group: OptionGroup;
  option: CabinOption | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<any>(
    option ?? { code: "", name: "", nameAr: "", image: "", sortOrder: 0, isActive: true },
  );
  const [saving, setSaving] = useState(false);
  const set = (patch: any) => setForm((f: any) => ({ ...f, ...patch }));

  const submit = async () => {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    setSaving(true);
    const payload = {
      groupId: group.id,
      code: (form.code || form.name).trim().toUpperCase().replace(/\s+/g, "_"),
      name: form.name.trim(),
      nameAr: form.nameAr || undefined,
      image: form.image || undefined,
      sortOrder: Number(form.sortOrder) || 0,
      isActive: !!form.isActive,
    };
    try {
      if (option) await apiClient.updateCabinOption(option.id, payload);
      else await apiClient.createCabinOption(payload);
      toast.success("Option saved");
      onSaved();
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? "Could not save this option");
      setSaving(false);
    }
  };

  return (
    <FormDialog title={`${option ? "Edit" : "Add"} option — ${group.name}`} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Factories will price this {BASIS_SHORT[group.pricingBasis]}.
        </p>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">Name</span>
            <input className={field} value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">Arabic name</span>
            <input
              className={field}
              value={form.nameAr ?? ""}
              onChange={(e) => set({ nameAr: e.target.value })}
              dir="rtl"
            />
          </label>
        </div>

        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">Swatch or photo URL</span>
          <input
            className={field}
            value={form.image ?? ""}
            onChange={(e) => set({ image: e.target.value })}
            dir="ltr"
          />
        </label>

        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">
            Order within the group
          </span>
          <input
            type="number"
            className={field}
            value={form.sortOrder}
            onChange={(e) => set({ sortOrder: Number(e.target.value) })}
            dir="ltr"
          />
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!!form.isActive}
            onChange={(e) => set({ isActive: e.target.checked })}
          />
          Show to customers
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save option
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}

// ───────────────────────── standard models ─────────────────────────

/**
 * Presets a customer can start from instead of a blank configurator. A model has
 * no price of its own — it is priced from the options it selects, like any design.
 */
function StandardModels() {
  const [models, setModels] = useState<any[] | null>(null);
  const [groups, setGroups] = useState<OptionGroup[] | null>(null);
  const [editing, setEditing] = useState<any | "new" | null>(null);

  const load = () => {
    apiClient
      .getCabinModels()
      .then(setModels)
      .catch(() => toast.error("Could not load the models"));
    apiClient.getCabinOptionGroups().then(setGroups).catch(() => setGroups([]));
  };

  useEffect(load, []);

  const remove = async (model: any) => {
    if (!confirm(`Delete "${model.name}"?`)) return;
    try {
      await apiClient.deleteCabinModel(model.id);
      toast.success("Model deleted");
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? "Could not delete this model");
    }
  };

  if (!models) return <p className="mt-4 text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="mt-4 space-y-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setEditing("new")} disabled={!groups?.length}>
          <Plus className="h-4 w-4" />
          Add model
        </Button>
      </div>

      {models.length === 0 && (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium">No standard models yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Without one, every customer starts from an empty configurator. A model gives them a
            finished cabin to adjust instead.
          </p>
        </Card>
      )}

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {models.map((model) => (
          <Card key={model.id} className="overflow-hidden p-0">
            <div
              className="h-32 bg-cover bg-center"
              style={
                model.heroImage
                  ? { backgroundImage: `url(${model.heroImage})` }
                  : { backgroundColor: swatchColor(model.name) }
              }
              aria-hidden
            />
            <div className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{model.name}</p>
                  {model.nameAr && (
                    <p className="truncate text-sm text-muted-foreground" dir="rtl">
                      {model.nameAr}
                    </p>
                  )}
                </div>
                {!model.isActive && <Badge variant="outline">Hidden</Badge>}
              </div>

              <p className="text-xs text-muted-foreground" dir="ltr">
                {model.widthMm}×{model.depthMm}×{model.heightMm} mm
                {model.capacityKg ? ` · ${model.capacityKg} kg` : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                {model.modelOptions?.length ?? 0} option
                {(model.modelOptions?.length ?? 0) === 1 ? "" : "s"} preselected
              </p>

              <div className="flex justify-end gap-1 pt-1">
                <button
                  onClick={() => setEditing(model)}
                  className="rounded p-1.5 hover:bg-muted"
                  aria-label={`Edit ${model.name}`}
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  onClick={() => remove(model)}
                  className="rounded p-1.5 text-destructive hover:bg-destructive/10"
                  aria-label={`Delete ${model.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {editing && groups && (
        <ModelForm
          model={editing === "new" ? null : editing}
          groups={groups}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function ModelForm({
  model,
  groups,
  onClose,
  onSaved,
}: {
  model: any | null;
  groups: OptionGroup[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<any>(
    model
      ? {
          ...model,
          optionIds: (model.modelOptions ?? []).map((m: any) => m.optionId),
        }
      : {
          code: "",
          name: "",
          nameAr: "",
          heroImage: "",
          widthMm: 1000,
          depthMm: 1300,
          heightMm: 2200,
          capacityKg: 630,
          personCount: 8,
          optionIds: [] as string[],
          sortOrder: 0,
          isActive: true,
        },
  );
  const [saving, setSaving] = useState(false);
  const set = (patch: any) => setForm((f: any) => ({ ...f, ...patch }));

  const pick = (groupId: string, optionId: string, multi: boolean) => {
    const groupOptionIds = new Set(
      groups.find((g) => g.id === groupId)?.options.map((o) => o.id) ?? [],
    );
    setForm((f: any) => {
      const kept = multi
        ? f.optionIds
        : f.optionIds.filter((id: string) => !groupOptionIds.has(id));
      return {
        ...f,
        optionIds: kept.includes(optionId)
          ? kept.filter((id: string) => id !== optionId)
          : [...kept, optionId],
      };
    });
  };

  const submit = async () => {
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    setSaving(true);
    const payload: any = {
      code: (form.code || form.name).trim().toUpperCase().replace(/\s+/g, "_"),
      name: form.name.trim(),
      nameAr: form.nameAr || undefined,
      heroImage: form.heroImage || undefined,
      widthMm: Number(form.widthMm),
      depthMm: Number(form.depthMm),
      heightMm: Number(form.heightMm),
      capacityKg: Number(form.capacityKg) || undefined,
      personCount: Number(form.personCount) || undefined,
      // A model needs at least one door, same as any real cabin.
      defaultDoorPlacements: model?.defaultDoorPlacements ?? [
        { wall: "FRONT", offsetMm: Math.round(Number(form.widthMm) / 2) - 400, widthMm: 800 },
      ],
      optionIds: form.optionIds,
      sortOrder: Number(form.sortOrder) || 0,
      isActive: !!form.isActive,
    };
    try {
      if (model) await apiClient.updateCabinModel(model.id, payload);
      else await apiClient.createCabinModel(payload);
      toast.success("Model saved");
      onSaved();
    } catch (e: any) {
      toast.error(e?.response?.data?.message ?? "Could not save this model");
      setSaving(false);
    }
  };

  return (
    <FormDialog title={model ? "Edit model" : "Add model"} onClose={onClose}>
      <div className="max-h-[70vh] space-y-3 overflow-y-auto pe-1">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">Name</span>
            <input className={field} value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">Arabic name</span>
            <input
              className={field}
              value={form.nameAr ?? ""}
              onChange={(e) => set({ nameAr: e.target.value })}
              dir="rtl"
            />
          </label>
        </div>

        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">Photo URL</span>
          <input
            className={field}
            value={form.heroImage ?? ""}
            onChange={(e) => set({ heroImage: e.target.value })}
            dir="ltr"
          />
        </label>

        <div className="grid grid-cols-3 gap-3">
          {[
            ["Width (mm)", "widthMm"],
            ["Depth (mm)", "depthMm"],
            ["Height (mm)", "heightMm"],
          ].map(([label, key]) => (
            <label key={key} className="text-sm">
              <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
              <input
                type="number"
                className={field}
                value={form[key]}
                onChange={(e) => set({ [key]: Number(e.target.value) })}
                dir="ltr"
              />
            </label>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">Capacity (kg)</span>
            <input
              type="number"
              className={field}
              value={form.capacityKg}
              onChange={(e) => set({ capacityKg: Number(e.target.value) })}
              dir="ltr"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">People</span>
            <input
              type="number"
              className={field}
              value={form.personCount}
              onChange={(e) => set({ personCount: Number(e.target.value) })}
              dir="ltr"
            />
          </label>
        </div>

        <div className="space-y-3 rounded-md border p-3">
          <p className="text-sm font-medium">Preselected options</p>
          {groups.map((group) => (
            <div key={group.id}>
              <p className="mb-1.5 text-xs text-muted-foreground">
                {group.name}
                {group.selectionMode === "MULTI" && " — pick any"}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {group.options.map((option) => {
                  const on = form.optionIds.includes(option.id);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => pick(group.id, option.id, group.selectionMode === "MULTI")}
                      className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                        on
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {option.name}
                    </button>
                  );
                })}
                {group.options.length === 0 && (
                  <span className="text-xs text-muted-foreground">No options in this group yet</span>
                )}
              </div>
            </div>
          ))}
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!!form.isActive}
            onChange={(e) => set({ isActive: e.target.checked })}
          />
          Show to customers
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save model
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}
