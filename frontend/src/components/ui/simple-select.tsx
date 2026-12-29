import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
}

interface SimpleSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: Array<string | SelectOption>;
  placeholder?: string;
  className?: string;
  id?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

export function SimpleSelect({
  value,
  onValueChange,
  options,
  placeholder = "Select…",
  className,
  id,
  disabled,
  ariaLabel,
}: SimpleSelectProps) {
  const normalized = options.map((opt) => (typeof opt === "string" ? { value: opt, label: opt } : opt));
  return (
    <Select value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger id={id} className={cn("w-full", className)} aria-label={ariaLabel}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {normalized.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
