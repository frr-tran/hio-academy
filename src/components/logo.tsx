import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn(`flex items-center gap-3`, className)}>
      <svg
        width="40"
        height="40"
        viewBox="0 0 100 100"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <clipPath id="clip1">
            <path d="M 10,40 A 40,50 0 0 1 90,40 L 90,95 A 40,50 0 0 1 10,95 Z" />
          </clipPath>
        </defs>
        <g>
          {/* Teal Person */}
          <circle cx="40" cy="15" r="12" fill="#159a81" />
          <path
            d="M 2,60 C 2,30 78,30 78,60 C 78,90 2,90 2,60 Z"
            fill="#159a81"
            transform="rotate(-25 40 60)"
          />

          {/* Pink Person */}
          <circle cx="75" cy="40" r="9" fill="#f89993" />
          <path
            d="M 25,95 C 10,45 80,25 90,65 C 100,105 40,145 25,95 Z"
            fill="#f89993"
          />

          {/* Overlap */}
          <path
            d="M 2,60 C 2,30 78,30 78,60 C 78,90 2,90 2,60 Z"
            fill="#0a3463"
            transform="rotate(-25 40 60)"
            clipPath="url(#clip1)"
          />
        </g>
      </svg>

      <h1 className="text-2xl font-bold text-foreground">HioAcademy</h1>
    </div>
  );
}
