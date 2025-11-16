import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function slugify(text: string) {
  if (!text) {
    return '';
  }
  return text
    .toString()
    .normalize('NFD') // Normalize to decomposed form
    .replace(/[\u0300-\u036f]/g, '') // Remove diacritics
    .toLowerCase()
    .replace(/\s+/g, '_') // Replace spaces with underscores
    .replace(/[^\w_-]+/g, '') // Remove all non-word chars except underscore
    .replace(/__+/g, '_') // Replace multiple underscores with a single one
    .replace(/^-+/, '')
    .replace(/-+$/, '');
}

export function getInitials(name?: string | null) {
  if (!name) return "??";
  return name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
};
