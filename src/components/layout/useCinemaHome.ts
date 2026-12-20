import {useSyncExternalStore} from "react";
import {isWebBrowser} from "../../platform/deviceLayout";
import {isWindowsPlatform} from "./WindowControls";

const desktop = window.matchMedia("(min-width: 761px)");
function subscribe(update: () => void) {
  desktop.addEventListener("change", update);
  return () => desktop.removeEventListener("change", update);
}

export function useCinemaHome(tvMode: boolean) {
  const wide = useSyncExternalStore(subscribe, () => desktop.matches);
  return !tvMode && (isWindowsPlatform() || (wide && isWebBrowser()));
}
