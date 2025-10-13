import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn(`flex items-center gap-3`, className)}>
      <svg
        width="40"
        height="40"
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M50 0C22.3858 0 0 22.3858 0 50C0 77.6142 22.3858 100 50 100C77.6142 100 100 77.6142 100 50C100 22.3858 77.6142 0 50 0Z"
          fill="#1C448D"
        />
        <path
          d="M50.0001 79.1667C66.1077 79.1667 79.1667 66.1077 79.1667 50C79.1667 33.8924 66.1077 20.8334 50.0001 20.8334C33.8925 20.8334 20.8334 33.8924 20.8334 50C20.8334 66.1077 33.8925 79.1667 50.0001 79.1667Z"
          fill="#FE7E6D"
        />
        <path
          d="M50 50C50 33.4315 36.5686 20 20 20L20 80C36.5685 80 50 66.5685 50 50Z"
          fill="#00BFA5"
        />
      </svg>
      <h1 className="text-2xl font-bold text-foreground">HioAcademy</h1>
    </div>
  );
}
