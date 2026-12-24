import { type ReactElement } from "react";
import { FieldError } from "./management-form";

export function FormField({ label, children, required = children.props.required }: {
  label: string;
  required?: boolean;
  children: ReactElement<{ name?: string; required?: boolean }>;
}) {
  const { name } = children.props;
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-medium">
      <span>{label}{required && <span className="text-destructive" aria-hidden="true"> *</span>}</span>
      {children}
      {name && <FieldError name={name} />}
    </label>
  );
}

export const selectClassName = "h-10 w-full min-w-0 max-w-full rounded-lg border border-input bg-white px-3 text-base font-normal focus:border-ring md:text-sm";
