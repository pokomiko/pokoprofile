"use client";

import { useEffect, useState } from "react";
import { ChevronsRight, Terminal } from "lucide-react";
import { gallerySize } from "@/hooks/useGalleryImages";
import styles from "./BootScreen.module.css";

type BootLine = [label: string, value: string];

function startupLog(): BootLine[] {
  const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  const cores = navigator.hardwareConcurrency;

  return [
    ["Processor", cores ? `${cores} logical cores` : "Browser managed"],
    ["Display", `${window.innerWidth} x ${window.innerHeight} px`],
    ["Memory", heap ? `${Math.round(heap.usedJSHeapSize / 1024 ** 2)} MB JS heap` : "Browser managed"],
    ["Mount", "/home/poko/portfolio"],
    ["Shell", "poko-sh"],
    ["Gallery", `${gallerySize} photos`],
    ["Monitor", "Page metrics"],
    ["Desktop", "PokoOS"]
  ];
}

export function BootScreen({ onComplete }: { onComplete: () => void }) {
  const [lines, setLines] = useState<BootLine[]>([]);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) {
      onComplete();
      return;
    }

    const log = startupLog();
    setLines(log);
    // Schedule from one origin so a background tab can catch up in one pass.
    const lineDelay = 300;
    const fadeAt = log.length * lineDelay + 450;
    const timers = log.map((_, index) =>
      window.setTimeout(() => setStep(index + 1), (index + 1) * lineDelay)
    );
    timers.push(window.setTimeout(() => setStep(log.length + 1), fadeAt));
    timers.push(window.setTimeout(onComplete, fadeAt + 400));

    function skip(event: KeyboardEvent) {
      if (event.key === "Escape" || event.key === "Enter") {
        event.preventDefault();
        onComplete();
      }
    }

    window.addEventListener("keydown", skip);
    reducedMotion.addEventListener("change", onComplete);
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      window.removeEventListener("keydown", skip);
      reducedMotion.removeEventListener("change", onComplete);
    };
  }, [onComplete]);

  const ready = lines.length > 0 && step >= lines.length;
  const progress = lines.length ? Math.round(100 * Math.min(step, lines.length) / lines.length) : 0;

  return (
    <section className={styles.screen} aria-label="PokoOS startup" data-exit={step > lines.length}>
      <div className={styles.console}>
        <header className={styles.header}>
          <div>
            <h1><Terminal aria-hidden="true" /> PokoOS</h1>
            <div className={styles.command}>
              <span>poko@poko-os</span>:~$ boot
            </div>
          </div>
          <img src="/images/poko-mark.webp" width={216} height={115} alt="" fetchPriority="high" />
        </header>
        <div className={styles.log} aria-hidden="true">
          {lines.slice(0, step).map(([label, value]) => (
            <div className={styles.line} key={label}>
              <span>[ <b>OK</b> ]</span>
              <span>{label}</span>
              <span>{value}</span>
            </div>
          ))}
          {ready && <p className={styles.success}>System boot successful.</p>}
        </div>
        <footer className={styles.footer}>
          <div className={styles.status}>
            <span role="status">
              {ready ? "PokoOS ready" : "Starting PokoOS"}
              {!ready && <span className={styles.cursor} />}
            </span>
            <span>{progress}%</span>
          </div>
          <div className={styles.track} role="progressbar" aria-label="Startup sequence" aria-valuenow={progress}>
            <div style={{ transform: `scaleX(${progress / 100})` }} />
          </div>
          <button type="button" onClick={onComplete} aria-label="Skip startup">
            Skip <ChevronsRight size={17} aria-hidden="true" />
          </button>
        </footer>
      </div>
    </section>
  );
}
