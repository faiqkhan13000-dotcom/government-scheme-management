"use client";

import { useState } from "react";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { FieldError } from "@/components/management-form";
import { Input } from "@/components/ui/input";

export function PasswordInput() {
  const [show, setShow] = useState(false);
  const Icon = show ? EyeOff : Eye;
  return (
    <div className="grid gap-1.5">
      <label htmlFor="password" className="text-sm font-medium">Password <span aria-hidden="true" className="text-destructive">*</span></label>
      <div className="relative">
        <KeyRound size={17} className="pointer-events-none absolute top-3.5 left-3 text-muted-foreground" aria-hidden="true" />
        <Input className="h-11 px-10" type={show ? "text" : "password"} id="password" name="password" autoComplete="current-password" required />
        <button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground hover:text-foreground"><Icon size={18} /></button>
      </div>
      <FieldError name="password" />
    </div>
  );
}
