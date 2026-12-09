import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

/** Tailwind のクラスを条件付きで連結し、衝突するものは後勝ちでまとめる(shadcn/ui の慣習)。 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
