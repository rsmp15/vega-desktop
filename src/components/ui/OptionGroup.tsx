import { Accordion } from "@heroui/react/accordion";
import type { ReactNode } from "react";
import { settingsStorage } from "../../lib/storage";
import "./OptionGroup.css";

export function OptionGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  // The TV remote needs the original, always-mounted spatial focus targets.
  if (settingsStorage.isTvModeEnabled()) return <>{children}</>;
  return (
    <Accordion className="option-group">
      <Accordion.Item id="options">
        <Accordion.Heading>
          <Accordion.Trigger>
            {title}
            <Accordion.Indicator />
          </Accordion.Trigger>
        </Accordion.Heading>
        <Accordion.Panel>{children}</Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}
