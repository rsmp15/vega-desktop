import * as Select from "@radix-ui/react-select";
import { useCallback, useState } from "react";
import { LuCheck, LuChevronDown } from "react-icons/lu";

interface Props {
  options: { value: string; label: string }[];
  value: string;
  onChange: (next: string) => void;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  align?: "start" | "center" | "end";
}

export function GlassDropdownMenu({ value, onChange, options, placeholder, label, disabled, align = "end" }: Props) {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const attach = useCallback((node: HTMLButtonElement | null) => {
    if (node) setContainer(node.closest<HTMLElement>("dialog, [data-dropdown-root]"));
  }, []);
  // Indexed keys also support providers with an empty-string default option.
  const index = options.findIndex(item => item.value === value);
  return <Select.Root disabled={disabled} value={index < 0 ? "" : String(index)}
    onValueChange={key => onChange(options[Number(key)].value)}>
    <Select.Trigger className="glass-trigger" aria-label={label}
      ref={attach}>
      <Select.Value placeholder={placeholder} />
      <Select.Icon><LuChevronDown size={16} /></Select.Icon>
    </Select.Trigger>
    <Select.Portal container={container}>
      <Select.Content className="glass-options" position="popper" align={align} sideOffset={5}
        collisionBoundary={container ?? undefined} collisionPadding={12}>
        <Select.Viewport>
          {options.map((item, i) => <Select.Item className="glass-option" value={String(i)} key={i}>
            <Select.ItemText>{item.label}</Select.ItemText>
            <Select.ItemIndicator><LuCheck size={16} /></Select.ItemIndicator>
          </Select.Item>)}
        </Select.Viewport>
      </Select.Content>
    </Select.Portal>
  </Select.Root>;
}
