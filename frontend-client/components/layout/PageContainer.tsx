export function PageContainer({ children }: { children: React.ReactNode }) {
  return (
    <div className="container mx-auto px-3 py-4 sm:px-5 sm:py-6 lg:px-8 lg:py-8">
      {children}
    </div>
  );
}
