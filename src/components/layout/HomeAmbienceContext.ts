import { createContext } from "react";

// Keep the active Home artwork tint alive when navigating to other app tabs.
export const HomeAmbienceContext = createContext<((accent: string | null) => void) | null>(null);
