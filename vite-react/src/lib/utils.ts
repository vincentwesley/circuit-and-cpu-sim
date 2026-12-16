import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// shadcn's class helper; registry components (Kokonut UI, bklit-ui) import it from "@/lib/utils".
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
