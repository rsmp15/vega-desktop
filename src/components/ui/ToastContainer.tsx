import { useEffect } from "react";
import { Toast } from "@heroui/react/toast";
import { isTauriRuntime } from "../../platform/host";
import { observeDownloadNotifications } from "../../lib/downloadNotifications";
import "./ToastContainer.css";

export function ToastContainer() {
  useEffect(() => {
    if (isTauriRuntime()) return observeDownloadNotifications();
  }, []);
  return <Toast.Provider className="vega-toast-region" placement="bottom end"
    width="min(420px, calc(100vw - 32px))" maxVisibleToasts={3} gap={8} isExpanded />;
}
