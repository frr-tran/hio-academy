import { cn } from "@/lib/utils";
import Image from "next/image";

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("w-full px-4 py-3", className)}>
      <Image
        src="https://firebasestorage.googleapis.com/v0/b/studio-5325256781-a97f2.firebasestorage.app/o/hioacademylogo.png?alt=media&token=11f03421-96e7-4998-9e58-3e1f5486baf9"
        alt="HioAcademy Logo"
        width={600}          // large enough intrinsic width
        height={160}         // keep aspect ratio; adjust to your asset
        className="w-full h-auto"  // fills sidebar width
        priority
        sizes="(max-width: 768px) 100vw, 100vw"
      />
    </div>
  );
}