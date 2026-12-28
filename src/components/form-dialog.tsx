"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { CircleCheck, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";

const Complete = createContext<((message: string) => void) | null>(null);
export const useFormComplete = () => useContext(Complete);

export function FormDialog({ title, description, children, icon, variant = "outline", wide = false, iconOnly = false }: {
  title: string; description?: string; children: ReactNode; icon?: ReactNode;
  variant?: "default" | "outline" | "ghost" | "destructive";
  wide?: boolean;
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 4500);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger aria-label={iconOnly ? title : undefined} title={iconOnly ? title : undefined}
        className={buttonVariants({ variant, size: iconOnly ? "icon-sm" : variant === "default" || variant === "outline" ? "default" : "sm" })}>
        {icon}{!iconOnly && title}
      </DialogTrigger>
      <DialogContent className={`max-h-[90dvh] gap-5 overflow-y-auto p-5 sm:p-7 ${wide ? "sm:max-w-3xl" : "sm:max-w-xl"}`}>
        <header className="space-y-1 pr-6">
          <DialogTitle className="text-xl font-semibold">{title}</DialogTitle>
          {description && <DialogDescription className="wrap-anywhere">{description}</DialogDescription>}
        </header>
        <Complete.Provider value={(notice) => { setOpen(false); setMessage(notice); }}>
          {children}
        </Complete.Provider>
      </DialogContent>
      {message && <div role="status" className="fixed right-4 bottom-4 z-40 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-lg bg-foreground px-4 py-3 text-sm text-white shadow-lg">
        <CircleCheck size={18} />{message}
        <button aria-label="Dismiss confirmation" onClick={() => setMessage("")}><X size={16} /></button>
      </div>}
    </Dialog>
  );
}
