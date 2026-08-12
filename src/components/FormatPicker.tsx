import type { OutputFormat } from "../ipc";

interface FormatPickerProps {
  value: OutputFormat;
  onChange: (format: OutputFormat) => void;
  formats?: OutputFormat[];
}

export function FormatPicker({ value, onChange, formats = ["jpeg", "png"] }: FormatPickerProps) {
  return (
    <div className="segmented">
      {formats.map((f) => (
        <button key={f} data-on={value === f} onClick={() => onChange(f)}>
          {f.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
