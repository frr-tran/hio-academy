import { cn } from "@/lib/utils";
import Image from "next/image";

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn(`flex items-center gap-3`, className)}>
      <Image 
        src="/logo.png"
        alt="HioAcademy Logo"
        width={36}
        height={36}
        priority
      />
      <h1 className="text-2xl font-bold text-foreground">
        HioAcademy
      </h1>
    </div>
  );
}
