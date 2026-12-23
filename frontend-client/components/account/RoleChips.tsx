"use client";

/** «ما الذي يصفك؟» (User.declaredRole, optional, unverified): it decides which home and account the person gets. */
import type { DeclaredRole } from "@/lib/api/client";
import { useV10 } from "@/lib/i18n/v10";

export function RoleChips({
  value,
  onChange,
  options = ["TECHNICIAN", "COMPANY", "OWNER"],
}: {
  value: DeclaredRole | null;
  onChange: (role: DeclaredRole | null) => void;
  /** `null` is «غير محدد» (the account page, to take the answer back). */
  options?: ReadonlyArray<DeclaredRole | null>;
}) {
  const v10 = useV10();
  return (
    <fieldset className="m-0 space-y-2 border-0 p-0">
      <legend className="text-sm font-medium">
        {v10.role.title} <span className="font-normal text-text-muted">({v10.common.optional})</span>
      </legend>
      <p className="m-0 text-[13px] text-text-muted">{v10.role.hint}</p>
      <div role="radiogroup" aria-label={v10.role.title} data-testid="declared-role" className="flex flex-wrap gap-2 pt-1">
        {options.map((r) => {
          const on = value === r;
          return (
            <button
              key={r ?? "none"}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(r)}
              className={
                "focus-ring press min-h-11 rounded-md px-4 text-sm font-semibold " +
                (on ? "border-2 border-action bg-action-soft text-action-text" : "border-[1.5px] border-border-strong bg-card text-foreground")
              }
            >
              {r ? v10.role[r] : v10.role.none}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
