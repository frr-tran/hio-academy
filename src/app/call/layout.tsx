'use client';

export default function CallLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="h-screen w-screen bg-background">
      {children}
    </main>
  );
}
