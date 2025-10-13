import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn(`flex items-center gap-3`, className)}>
      <svg
        width="36"
        height="36"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="12.5" cy="8.5" r="5.5" fill="#1DB4A8" />
        <path
          d="M21 27C21 17.0589 12.9411 9 3 9V27H21Z"
          fill="#F28E85"
        />
        <circle cx="23.5" cy="12.5" r="4.5" fill="#F28E85" />
        <path
          d="M27 33C27 24.1634 20.8366 18 12 18V33H27Z"
          fill="#1DB4A8"
        />
        <path
          d="M12 18C12 21.3137 14.6863 24 18 24C19.933 24 21.6358 23.1119 22.7554 21.7554C21.1119 20.6358 20 18.933 20 17C20 14.6863 21.6863 13 24 13C24.3137 13 24.6218 13.0347 24.9213 13.099C23.0347 10.6218 20.3137 9 17 9C14.0044 9 11.3712 10.8341 10.0416 13.25C10.7483 14.8697 12 16.2764 12 18Z"
          fill="#164879"
        />
      </svg>

      <h1 className="text-2xl font-bold">
        <span className="text-primary">Family</span>
        <span className="text-foreground">Nest</span>
      </h1>
    </div>
  );
}
