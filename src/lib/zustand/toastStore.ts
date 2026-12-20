import { toast as heroToast } from "@heroui/react/toast";
import { createElement } from "react";
import { LuCircleAlert, LuCircleCheck, LuInfo, LuTriangleAlert } from "react-icons/lu";

export type ToastType = "info" | "success" | "error" | "warning";

export interface ToastItem {
  title?: string;
  message: string;
  type?: ToastType;
  duration?: number;
}

const variants = { info: "default", success: "success", error: "danger", warning: "warning" } as const;
const icons = { info: LuInfo, success: LuCircleCheck, error: LuCircleAlert, warning: LuTriangleAlert };

export function toast(input: ToastItem | string) {
  const item = typeof input === "string" ? {message: input} : input;
  const type = item.type ?? "info";
  const id = heroToast(item.title || item.message, {
    description: item.title ? item.message : undefined,
    indicator: createElement(icons[type], {size: 18, "aria-hidden": true}),
    variant: variants[type],
    timeout: item.duration ?? (type === "error" ? 6500 : 4200),
    actionProps: {children: "Dismiss", onPress: () => heroToast.close(id), variant: "tertiary"},
  });
  return id;
}
