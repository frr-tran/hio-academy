import { cn } from "@/lib/utils";
import Image from "next/image";

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn(`flex items-center gap-3`, className)}>
      <Image
        src="https://firebasestorage.googleapis.com/v0/b/studio-5325256781-a97f2.firebasestorage.app/o/hioacademylogo.png?alt=media&token=11f03421-96e7-4998-9e58-3e1f5486baf9"
        alt="HioAcademy Logo"
        width={40}
        height={40}
        className="rounded-full"
      />
      <h1 className="text-2xl font-bold text-foreground">HioAcademy</h1>
    </div>
  );
}
