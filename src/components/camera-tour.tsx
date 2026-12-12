"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef, useState } from "react";
import { cameraTourKey, getCameraTour } from "@/lib/camera-tour";
import { Button } from "./ui/button";

export function CameraTour({ member, ready }: { member: string; ready: boolean }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const attempted = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const key = cameraTourKey(member);
  const steps = getCameraTour(member);
  const current = steps[step]!;
  const isLast = step === steps.length - 1;

  useEffect(() => {
    if (!ready || attempted.current) return;
    attempted.current = true;
    try {
      if (window.localStorage.getItem(key) === "seen") return;
    } catch {
      // A browser that blocks storage can still run the tour.
    }
    setOpen(true);
  }, [key, ready]);

  useEffect(() => {
    if (open) title.current?.focus();
  }, [open, step]);

  function close() {
    try {
      window.localStorage.setItem(key, "seen");
    } catch {}
    setOpen(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => {
      if (!next) return close();
      attempted.current = true;
      setStep(0);
      setOpen(true);
    }}>
      <Dialog.Trigger asChild>
        <Button ref={trigger} variant="outline" className="px-3 py-2">Cara Pakai</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-slate-950/55" />
        <Dialog.Content
          className="fixed top-1/2 left-1/2 z-[70] max-h-[90dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6"
          onOpenAutoFocus={(event) => { event.preventDefault(); title.current?.focus(); }}
          onCloseAutoFocus={(event) => { event.preventDefault(); trigger.current?.focus(); }}
          onPointerDownOutside={(event) => event.preventDefault()}
        >
          <p className="mb-2 text-xs font-semibold text-blue-700">
            Langkah {step + 1} dari {steps.length} · {current.menu}
          </p>
          <Dialog.Title ref={title} tabIndex={-1} className="text-xl font-bold text-slate-900">
            {current.title}
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-relaxed text-slate-600">
            {current.description}
          </Dialog.Description>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
            <Dialog.Close asChild>
              <Button variant="ghost">Lewati</Button>
            </Dialog.Close>
            <div className="flex flex-wrap gap-2">
              {step > 0 && (
                <Button variant="outline" onClick={() => setStep(step - 1)}>
                  Kembali
                </Button>
              )}
              <Button onClick={() => isLast ? close() : setStep(step + 1)}>
                {isLast ? "Selesai" : "Lanjut"}
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
