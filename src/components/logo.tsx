import { cn } from "@/lib/utils";
import Image from "next/image";

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("relative h-12 w-full", className)}>
      <Image
        src="https://firebasestorage.googleapis.com/v0/b/studio-5325256781-a97f2.firebasestorage.app/o/academy_2.png?alt=media&token=5c361994-561b-44a6-b396-cb59f30fe8ee"
        alt="HioAcademy Logo"
        fill
        className="object-contain"
      />
    </div>
  );
}
