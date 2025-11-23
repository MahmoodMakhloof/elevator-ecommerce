"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import type {
  CreateProjectPayload,
  DoorType,
  MachineType,
  ControlType,
  CabinType,
  OriginPreference
} from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { toast } from "react-hot-toast";

type Step = 1 | 2 | 3;

const doorTypes: { value: DoorType; label: string }[] = [
  { value: "SEMI_AUTOMATIC", label: "Semi-automatic" },
  { value: "AUTOMATIC", label: "Automatic" }
];

const machineTypes: { value: MachineType; label: string }[] = [
  { value: "GEARED", label: "Geared" },
  { value: "GEARLESS", label: "Gearless" }
];

const controlTypes: { value: ControlType; label: string }[] = [
  { value: "PLC", label: "PLC" },
  { value: "MICROPROCESSOR", label: "Microprocessor" }
];

const cabinTypes: { value: CabinType; label: string }[] = [
  { value: "STAINLESS", label: "Stainless" },
  { value: "WOOD", label: "Wood" },
  { value: "CUSTOM", label: "Custom" }
];

const originOptions: { value: OriginPreference; label: string }[] = [
  { value: "EGYPT", label: "Egypt" },
  { value: "TURKEY", label: "Turkey" },
  { value: "CHINA", label: "China" },
  { value: "EUROPE", label: "Europe" },
  { value: "ITALY", label: "Italy" },
  { value: "OTHER", label: "Other" }
];

interface ProjectFormProps {
  defaultValues?: Partial<CreateProjectPayload>;
}

export function ProjectForm({ defaultValues }: ProjectFormProps) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState<CreateProjectPayload>({
    name: defaultValues?.name || "",
    description: defaultValues?.description || "",
    buildingsCount: defaultValues?.buildingsCount ?? 1,
    floorsPerBuilding: defaultValues?.floorsPerBuilding ?? 6,
    elevatorsCount: defaultValues?.elevatorsCount ?? 1,
    spec: {
      capacityKg: defaultValues?.spec?.capacityKg ?? 1000,
      speedMps: defaultValues?.spec?.speedMps ?? 1,
      stops: defaultValues?.spec?.stops ?? 6,
      doorType: defaultValues?.spec?.doorType ?? "SEMI_AUTOMATIC",
      doorOriginPreference: defaultValues?.spec?.doorOriginPreference,
      machineType: defaultValues?.spec?.machineType ?? "GEARED",
      machineOriginPreference: defaultValues?.spec?.machineOriginPreference,
      controlType: defaultValues?.spec?.controlType ?? "PLC",
      features: defaultValues?.spec?.features ?? [],
      cabinType: defaultValues?.spec?.cabinType ?? "STAINLESS",
      notes: defaultValues?.spec?.notes
    }
  });

  const handleSubmit = async () => {
    setLoading(true);
    try {
      const created = await apiClient.createProject(form);
      toast.success("Project created successfully");
      router.push(`/projects/${created.id}`);
    } catch (error: any) {
      const message =
        error?.response?.data?.message || error.message || "Failed to create project";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className={step >= 1 ? "font-semibold text-primary" : ""}>1. Project</span>
        <span>•</span>
        <span className={step >= 2 ? "font-semibold text-primary" : ""}>2. Specs</span>
        <span>•</span>
        <span className={step === 3 ? "font-semibold text-primary" : ""}>3. Review</span>
      </div>

      {step === 1 && (
        <Card className="border border-gray-800 bg-gray-950">
          <CardContent className="space-y-4 p-6">
            <div className="space-y-2">
              <Label htmlFor="name">Project name</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
                placeholder="Residential tower - Zone A"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={form.description}
                onChange={(e) =>
                  setForm((s) => ({ ...s, description: e.target.value }))
                }
                placeholder="Any additional info about the project (site, constraints, etc.)"
              />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>Buildings</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.buildingsCount}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      buildingsCount: Number(e.target.value || 1)
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Floors / Building</Label>
                <Input
                  type="number"
                  min={2}
                  value={form.floorsPerBuilding}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      floorsPerBuilding: Number(e.target.value || 2)
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Elevators</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.elevatorsCount}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      elevatorsCount: Number(e.target.value || 1)
                    }))
                  }
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <Card className="border border-gray-800 bg-gray-950">
          <CardContent className="space-y-4 p-6">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>Capacity (kg)</Label>
                <Input
                  type="number"
                  min={320}
                  value={form.spec.capacityKg}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      spec: { ...s.spec, capacityKg: Number(e.target.value || 320) }
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Speed (m/s)</Label>
                <Input
                  type="number"
                  step={0.1}
                  min={0.5}
                  value={form.spec.speedMps}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      spec: { ...s.spec, speedMps: Number(e.target.value || 1) }
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Stops</Label>
                <Input
                  type="number"
                  min={2}
                  value={form.spec.stops}
                  onChange={(e) =>
                    setForm((s) => ({
                      ...s,
                      spec: { ...s.spec, stops: Number(e.target.value || 2) }
                    }))
                  }
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>Door type</Label>
                <Select
                  value={form.spec.doorType}
                  onValueChange={(value: DoorType) =>
                    setForm((s) => ({
                      ...s,
                      spec: { ...s.spec, doorType: value }
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select door type" />
                  </SelectTrigger>
                  <SelectContent>
                    {doorTypes.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Door origin preference</Label>
                <Select
                  value={form.spec.doorOriginPreference || "__any__"}
                  onValueChange={(value: string) =>
                    setForm((s) => ({
                      ...s,
                      spec: {
                        ...s.spec,
                        doorOriginPreference:
                          value === "__any__"
                            ? (undefined as OriginPreference | undefined)
                            : (value as OriginPreference)
                      }
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Any origin" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__any__">Any</SelectItem>
                    {originOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Cabin type</Label>
                <Select
                  value={form.spec.cabinType}
                  onValueChange={(value: CabinType) =>
                    setForm((s) => ({
                      ...s,
                      spec: { ...s.spec, cabinType: value }
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select cabin type" />
                  </SelectTrigger>
                  <SelectContent>
                    {cabinTypes.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>Machine type</Label>
                <Select
                  value={form.spec.machineType}
                  onValueChange={(value: MachineType) =>
                    setForm((s) => ({
                      ...s,
                      spec: { ...s.spec, machineType: value }
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select machine type" />
                  </SelectTrigger>
                  <SelectContent>
                    {machineTypes.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Machine origin preference</Label>
                <Select
                  value={form.spec.machineOriginPreference || "__any__"}
                  onValueChange={(value: string) =>
                    setForm((s) => ({
                      ...s,
                      spec: {
                        ...s.spec,
                        machineOriginPreference:
                          value === "__any__"
                            ? (undefined as OriginPreference | undefined)
                            : (value as OriginPreference)
                      }
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Any origin" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__any__">Any</SelectItem>
                    {originOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Control type</Label>
                <Select
                  value={form.spec.controlType}
                  onValueChange={(value: ControlType) =>
                    setForm((s) => ({
                      ...s,
                      spec: { ...s.spec, controlType: value }
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select control type" />
                  </SelectTrigger>
                  <SelectContent>
                    {controlTypes.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Notes</Label>
              <Textarea
                value={form.spec.notes || ""}
                onChange={(e) =>
                  setForm((s) => ({
                    ...s,
                    spec: { ...s.spec, notes: e.target.value }
                  }))
                }
                placeholder="Any special requirements or notes for this elevator group."
              />
            </div>
          </CardContent>
        </Card>
      )}

      {step === 3 && (
        <Card className="border border-gray-800 bg-gray-950">
          <CardContent className="space-y-4 p-6 text-sm text-gray-200">
            <div>
              <h3 className="text-base font-semibold text-white">Project summary</h3>
              <p className="mt-1 text-xs text-gray-400">
                Review the data before creating the project.
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <p className="text-[11px] uppercase text-gray-400">Name</p>
                <p className="font-medium">{form.name}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[11px] uppercase text-gray-400">Buildings</p>
                <p className="font-medium">{form.buildingsCount}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[11px] uppercase text-gray-400">Floors / Building</p>
                <p className="font-medium">{form.floorsPerBuilding}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[11px] uppercase text-gray-400">Elevators</p>
                <p className="font-medium">{form.elevatorsCount}</p>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <p className="text-[11px] uppercase text-gray-400">Capacity</p>
                <p className="font-medium">{form.spec.capacityKg} kg</p>
              </div>
              <div className="space-y-1">
                <p className="text-[11px] uppercase text-gray-400">Speed</p>
                <p className="font-medium">{form.spec.speedMps} m/s</p>
              </div>
              <div className="space-y-1">
                <p className="text-[11px] uppercase text-gray-400">Stops</p>
                <p className="font-medium">{form.spec.stops}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex justify-between">
        <Button
          variant="ghost"
          disabled={step === 1 || loading}
          onClick={() => setStep((s) => (s === 1 ? 1 : ((s - 1) as Step)))}
        >
          Back
        </Button>
        {step < 3 ? (
          <Button
            disabled={loading || !form.name}
            onClick={() => setStep((s) => ((s + 1) as Step))}
          >
            Next
          </Button>
        ) : (
          <Button disabled={loading} onClick={handleSubmit}>
            {loading ? "Creating..." : "Create project"}
          </Button>
        )}
      </div>
    </div>
  );
}


