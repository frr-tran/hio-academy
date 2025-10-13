import { cn } from "@/lib/utils";
import Image from "next/image";

export function Logo({ className }: { className?: string }) {
  const logoDataUri = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAYIAAAGCCAMAAAB46EsGAAAAIGNIUk0AAHomAACAhAAA+gAAAIDoAAB1MAAA6mAAADqYAAAXcJy6UTwAAAKAUExURQAAAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAD/lAP/lAD/lAD/lAP/lAD/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAP/lAD/lAD/lAP/lAP/lAD/lAP/lAD/lAD/lAP/lAD/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAD/lAP/lAD/lAD/lAP/lAD/lAD/lAD/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAD/lAD/lAD/lAP/lAD/lAD/lAD/lAD/lAD/lAP/lAD/lAP/lAD/lAD/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAD/lAD/lAP/lAD/lAD/lAD/lAD/lAP/lAD/lAP/lAD/lAD/lAP/lAD/lAP/lAD/lAD/lAD/lAD/lAD/lAD/lAP/lAD/lAP/lAD/lAD/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAD/lAD/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAD/lAD/lAP/lAD/lAD/lAD/lAP/lAD/lAD/lAD/lAD/lAD/lAP/lAD/lAP/lAP/lAD/lAD/lAD/lAD/lAD/lAD/lAD/lAD/lAP/lAD/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAD/lAP/lAP/lAD/lAD/lAP/lAD/lAP/lAP/lAD/lAP/lAP/lAP/lAP/lAP/lAD/lAP/lAP/lAD/lAP/lAP/lAP/lAD/lAP/lAP/lAP/lAD/lAD/lAD/lAP/lAP/lAD/lAD/lAD/lAP/lAD/lAD/lAP/lAD/lAD/lAP/lAD/lAP/lAP/lAP/lAP/lAD/lAD/lAD/lAD/lAP/lAD/lAFjFq9EAAAAllKOEAAAAAABJRU5ErkJggg==";

  return (
    <div className={cn(`flex items-center gap-3`, className)}>
      <Image
        src={logoDataUri}
        alt="HioAcademy Logo"
        width={40}
        height={40}
      />
      <h1 className="text-2xl font-bold text-foreground">HioAcademy</h1>
    </div>
  );
}
