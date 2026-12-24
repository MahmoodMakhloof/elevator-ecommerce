/** The name to retype: a phone keeps its «+» in front, whatever the direction of the text around it. */
export function TargetLabel({ children, className }: { children: string; className?: string }) {
  return (
    <bdi dir={/^\+?[\d\s-]+$/.test(children) ? "ltr" : undefined} className={className}>
      {children}
    </bdi>
  );
}
