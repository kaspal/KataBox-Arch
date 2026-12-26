import { cn } from "@/lib/utils";

/** The brand: one lit block. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={cn("size-[38px]", className)}>
      <rect width="48" height="48" rx="13" fill="#2a1d14" />
      <path d="M24 9 37 16.5 24 24 11 16.5Z" fill="#ffcfab" />
      <path d="M11 16.5 24 24V39L11 31.5Z" fill="#f3965b" />
      <path d="M37 16.5 24 24V39L37 31.5Z" fill="#b9602b" />
    </svg>
  );
}
