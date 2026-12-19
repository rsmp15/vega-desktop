import { Switch as HeroSwitch } from "@heroui/react/switch";
import type { ComponentProps, ReactNode } from "react";

export function Switch({ label, children, className = "", ...props }: Omit<ComponentProps<typeof HeroSwitch>, "children" | "className"> & {children?: ReactNode; label: string; className?: string}) {
  return <HeroSwitch {...props} className={`glass-switch ${className}`} aria-label={label}>
    <HeroSwitch.Content>
      {children}
      <HeroSwitch.Control><HeroSwitch.Thumb /></HeroSwitch.Control>
    </HeroSwitch.Content>
  </HeroSwitch>;
}
