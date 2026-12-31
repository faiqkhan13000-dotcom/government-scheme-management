"use client";

import { createContext, useActionState, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormComplete } from "./form-dialog";
import { CircleAlert, LoaderCircle, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";

const FormErrors = createContext<Record<string, string>>({});

export function FieldError({ name }: { name: string }) {
  const errors = useContext(FormErrors);
  return errors[name] ? <span role="alert" className="field-error">{errors[name]}</span> : null;
}

export function ManagementForm({ action, children, submit, destructive = false, login = false }: {
  action: (state: string, form: FormData) => Promise<string>;
  children?: ReactNode;
  submit: string;
  destructive?: boolean;
  login?: boolean;
}) {
  const [error, submitForm, pending] = useActionState(async (state: string, form: FormData) => {
    const result = await action(state, form);
    setSaved(!result);
    return result;
  }, "");
  const [messages, setMessages] = useState<Record<string, string>>({});
  const complete = useFormComplete();
  const [saved, setSaved] = useState(false);
  const [edited, setEdited] = useState(false);
  const submitted = useRef(false);

  useEffect(() => {
    if (pending) submitted.current = true;
    else if (submitted.current) {
      submitted.current = false;
      if (!error) complete?.("Changes saved.");
    }
  }, [pending, error, complete]);

  function validate(form: HTMLFormElement) {
    const errors: Record<string, string> = {};
    for (const input of form.elements) {
      if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement || input instanceof HTMLTextAreaElement)) continue;
      if (!input.validity.valid) errors[input.name] = input.validationMessage;
    }
    setMessages(errors);
  }

  const field = error.includes("scheme code") ? "code" : error.includes("target end date") ? "targetEndDate"
    : error.includes("approved cost") ? "approvedCost" : error.includes("active assignee") ? "assigneeId" : null;

  return (
    <form action={submitForm} className="space-y-5" aria-busy={pending}
      onSubmit={() => { setEdited(false); setSaved(false); }}
      onReset={(event) => {
        // Server validation returns a message. Keep unsaved edits until the redirect or dialog close.
        if (!login) event.preventDefault();
      }}
      onInvalidCapture={(event) => validate(event.currentTarget)}
      onInput={(event) => {
        setSaved(false);
        if (error && !edited) setEdited(true);
        if (Object.keys(messages).length) validate(event.currentTarget);
      }}>
      <FormErrors.Provider value={field && !pending && !edited ? { ...messages, [field]: error } : messages}>
        {children}
      </FormErrors.Provider>
      {saved && !complete && !login && !pending && <p role="status" className="text-sm font-medium text-primary">Changes saved.</p>}
      {error && !field && !pending && !edited && <p role="alert" className="feedback"><CircleAlert size={17} />{error}</p>}
      <Button type="submit" className={login ? "h-11 w-full" : undefined} disabled={pending} variant={destructive ? "destructive" : "default"}>
        {pending ? <><LoaderCircle aria-hidden="true" className="animate-spin" />{login ? "Signing in…" : "Saving…"}</> : <>{login && <LogIn aria-hidden="true" />}{submit}</>}
      </Button>
    </form>
  );
}
