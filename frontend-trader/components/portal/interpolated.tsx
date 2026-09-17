import * as React from "react";

/**
 * `interpolate()` for rendered text, wrapping every injected value in `<bdi>`.
 *
 * Arabic is RTL, but a company name, an order number or a bare figure is LTR.
 * Dropped into an Arabic sentence as plain text, the bidi algorithm drags the
 * trailing punctuation to the wrong side:
 *
 *     «أهلاً يا Ahmed Elevator Supplies Co.»   → renders as ".… أهلاً يا"
 *
 * `<bdi>` isolates the value so the sentence around it keeps its own
 * direction and the full stop stays where it was typed. Use this anywhere a
 * name, number, reference or code is interpolated into visible text; plain
 * `interpolate()` stays fine for aria-labels, `alt`, titles and toasts, where
 * there is no markup to isolate with.
 */
export function Interpolated({
  template,
  values,
}: {
  template: string;
  values: Record<string, React.ReactNode>;
}) {
  const keys = Object.keys(values);
  if (keys.length === 0) return <>{template}</>;
  // Capturing split: odd indices are the placeholder names.
  const parts = template.split(new RegExp(`\\{(${keys.join("|")})\\}`, "g"));
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <bdi key={index}>{values[part]}</bdi>
        ) : (
          <React.Fragment key={index}>{part}</React.Fragment>
        ),
      )}
    </>
  );
}
