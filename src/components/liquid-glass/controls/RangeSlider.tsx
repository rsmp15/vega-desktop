import { Slider } from "@heroui/react/slider";

interface Props {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (next: number) => void;
}

export function RangeSlider({ label, min, max, step, value, onChange }: Props) {
  return <Slider className="glass-range" aria-label={label} minValue={min} maxValue={max}
    step={step} value={value} onChange={next => onChange(Number(next))}>
    <Slider.Track><Slider.Fill /><Slider.Thumb /></Slider.Track>
  </Slider>;
}
