import { forwardRef, type ComponentPropsWithoutRef, type ElementRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";

export { Root, Portal, Title, Description, Close, Trigger } from "@radix-ui/react-dialog";

export const Overlay = forwardRef<ElementRef<typeof Dialog.Overlay>, ComponentPropsWithoutRef<typeof Dialog.Overlay>>(
  ({ className, ...props }, ref) => <Dialog.Overlay ref={ref} {...props} className={`glass-scrim ${className ?? ""}`} />
);
export const Content = forwardRef<ElementRef<typeof Dialog.Content>, ComponentPropsWithoutRef<typeof Dialog.Content>>(
  ({ className, ...props }, ref) => <Dialog.Content ref={ref} {...props} className={`glass-pane ${className ?? ""}`} />
);
