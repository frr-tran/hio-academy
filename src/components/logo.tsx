import { Workflow } from 'lucide-react';

export function Logo({ className }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <Workflow className="h-8 w-8 text-primary" />
      <h1 className="text-2xl font-bold">
        <span className="text-primary">Hio</span>
        <span className="text-foreground">Academy</span>
      </h1>
    </div>
  );
}
