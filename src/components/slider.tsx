"use client";

export function Slider({
  value,
  min,
  max,
  step,
  onChange,
  label,
  valueText,
  describedBy,
  className = "",
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  label: string;
  valueText?: string;
  describedBy?: string;
  className?: string;
}) {
  const fill = `${((value - min) / (max - min)) * 100}%`;
  return (
    <input
      type="range"
      aria-label={label}
      aria-valuetext={valueText}
      aria-describedby={describedBy}
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(event) => onChange(Number(event.target.value))}
      className={`slider nodrag nopan ${className}`}
      style={{ "--fill": fill } as React.CSSProperties}
    />
  );
}
