"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Camera, Check, CircleHelp, MousePointer2 } from "lucide-react";
import { cameraTourKey, getCameraTour, type CameraTourStep } from "@/lib/camera-tour";
import { Button } from "./ui/button";

function ManualArtwork({ artwork }: { artwork: CameraTourStep["artwork"] }) {
  return (
    <div
      role="img"
      aria-label={`Contoh layar ${artwork.label}. ${artwork.rows.join(". ")}. Sorotan: ${artwork.highlight}.`}
      className="rounded-2xl border border-blue-100 bg-[#eaf2ff] px-3 py-4 sm:px-6"
    >
      <div aria-hidden="true" className="mx-auto max-w-[26rem] overflow-hidden rounded-xl border border-blue-200 bg-white shadow-sm">
        <div className="flex items-center gap-2 bg-[#172844] px-3 py-2 text-xs font-bold text-white">
          <Camera size={14} className="shrink-0" /> Jadwal Kamera
        </div>
        <div className="grid gap-1.5 px-3 py-2.5 text-xs leading-snug">
          <div className="font-bold text-slate-950">{artwork.label}</div>
          {artwork.rows.map((row) => (
            <div key={row} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-slate-700">{row}</div>
          ))}
          <div className="mt-1 inline-flex w-fit max-w-full items-center gap-2 rounded-md bg-[#155eef] px-2 py-1.5 font-semibold text-white ring-2 ring-blue-200 ring-offset-1">
            <MousePointer2 size={13} className="shrink-0" /> {artwork.highlight}
          </div>
        </div>
      </div>
      <p aria-hidden="true" className="mt-2 text-center text-[11px] font-semibold tracking-wide text-blue-900">Contoh tampilan</p>
    </div>
  );
}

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
    if (open) title.current?.focus({ preventScroll: true });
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
        <Button ref={trigger} variant="outline" className="px-3 py-2"><CircleHelp size={15} aria-hidden="true" /> Cara Pakai</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-slate-950/55" />
        <Dialog.Content
          className="fixed inset-0 z-[70] box-border mx-auto flex h-[100dvh] w-[100dvw] max-w-full flex-col overflow-hidden bg-white shadow-xl sm:inset-x-4 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 sm:h-auto sm:max-h-[calc(100dvh_-_3rem)] sm:w-auto sm:max-w-xl sm:rounded-3xl"
          onOpenAutoFocus={(event) => { event.preventDefault(); title.current?.focus({ preventScroll: true }); }}
          onCloseAutoFocus={(event) => { event.preventDefault(); trigger.current?.focus(); }}
          onPointerDownOutside={(event) => event.preventDefault()}
        >
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-4 py-2 sm:px-6">
            <span className="text-sm font-bold text-slate-900">Cara Pakai</span>
            <Dialog.Close asChild>
              <Button variant="ghost" className="min-h-11 px-2">Lewati</Button>
            </Dialog.Close>
          </header>
          <div key={current.menu} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
            <ManualArtwork artwork={current.artwork} />
            <p className="mt-4 text-xs font-semibold text-blue-700">
              Langkah {step + 1} dari {steps.length} · {current.menu}
            </p>
            <Dialog.Title ref={title} tabIndex={-1} className="mt-1 text-xl font-bold leading-tight text-slate-900 focus:outline-none">
              {current.title}
            </Dialog.Title>
            <Dialog.Description className="mt-2 text-sm leading-relaxed text-slate-600">
              {current.description}
            </Dialog.Description>
          </div>
          <footer className="shrink-0 border-t border-slate-100 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
            <div className="mb-3 flex justify-center gap-1.5" aria-hidden="true">
              {steps.map((item, index) => (
                <span key={item.menu} className={index === step ? "h-1.5 w-5 rounded-full bg-blue-600" : "size-1.5 rounded-full bg-slate-300"} />
              ))}
            </div>
            <div className="flex items-center justify-between gap-2">
              {step > 0 ? (
                <Button variant="outline" className="min-h-11 px-3" onClick={() => setStep((i) => i - 1)}>
                  <ArrowLeft size={16} aria-hidden="true" /> Kembali
                </Button>
              ) : <span />}
              <Button className="min-h-11 px-3" onClick={() => isLast ? close() : setStep((i) => i + 1)}>
                {isLast ? "Selesai" : "Lanjut"}
                {isLast ? <Check size={16} aria-hidden="true" /> : <ArrowRight size={16} aria-hidden="true" />}
              </Button>
            </div>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
