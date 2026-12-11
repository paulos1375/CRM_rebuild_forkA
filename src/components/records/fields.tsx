"use client";

import { hasLogos, OptionLabel } from "@/components/company/company-logo";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { text } from "@/lib/text";

/** The message for one field, or nothing. */
export function FieldError({ id, message }: { id: string; message?: string | null }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

interface TextFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  required?: boolean;
  type?: string;
  autoFocus?: boolean;
  /** The id of a datalist with suggestions for the field. */
  list?: string;
  /** Extra content under the input, such as a duplicate warning. */
  children?: React.ReactNode;
}

export function TextField({ id, label, value, onChange, error, required, type = "text", autoFocus, list, children }: TextFieldProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {required && <span aria-hidden className="text-destructive"> *</span>}
      </Label>
      <Input
        id={id}
        name={id}
        type={type}
        value={value}
        required={required}
        autoFocus={autoFocus}
        list={list}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      <FieldError id={`${id}-error`} message={error} />
      {children}
    </div>
  );
}

interface SelectFieldProps {
  id: string;
  label: string;
  value: string | null;
  options: { value: string; label: string; /** A company option: shows its logo. */ website?: string | null }[];
  onChange: (value: string) => void;
  error?: string | null;
  placeholder?: string;
}

export function SelectField({ id, label, value, options, onChange, error, placeholder = text.create.choose }: SelectFieldProps) {
  return (
    <div className="space-y-1.5">
      <Label id={`${id}-label`}>{label}</Label>
      <Select
        value={value}
        items={Object.fromEntries(options.map((o) => [o.value, o.label]))}
        onValueChange={(v) => v !== null && onChange(v)}
      >
        <SelectTrigger aria-labelledby={`${id}-label`} aria-invalid={error ? true : undefined} className="w-full">
          {hasLogos(options) ? (
            <SelectValue>
              {(v: string | null) => {
                const o = options.find((x) => x.value === v);
                return o ? <OptionLabel label={o.label} website={o.website} /> : <span className="text-muted-foreground">{placeholder}</span>;
              }}
            </SelectValue>
          ) : (
            <SelectValue placeholder={placeholder} />
          )}
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              <OptionLabel label={o.label} website={o.website} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}
