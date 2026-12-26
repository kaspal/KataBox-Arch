/** The version of KataBox Arch Preview, the private test build installed beside the real app
 * (`pnpm preview:build`); null in the real app. */
export const PREVIEW: string | null = import.meta.env.VITE_KATABOX_PREVIEW || null;
export const APP_TITLE = PREVIEW ? "KataBox Arch Preview" : "KataBox Arch";
