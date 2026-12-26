"use client";

import { useLayoutEffect, useState } from "react";
import type { ReactNode } from "react";
import { Maximize2, Minus, Minimize2, X } from "lucide-react";
import { useDraggableWindow } from "@/hooks/useDraggableWindow";
import type { AppId, AppWindowProps } from "@/lib/types";
import { cx } from "@/lib/cx";

type PokoWindowProps = AppWindowProps & {
  id: AppId;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
};

export function PokoWindow({
  id, state, title, actions, active, zIndex, maximized, onFocus, onHide, onMaximize, children
}: PokoWindowProps) {
  const visible = state === "open";
  const [mounted, setMounted] = useState(visible);
  const { windowRef, toggleMaximize, style, onStart, handlers } = useDraggableWindow(visible, maximized, onMaximize);

  useLayoutEffect(() => {
    const node = windowRef.current;
    if (visible) {
      setMounted(true);
      return;
    }
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setMounted(false);
      return;
    }
    const transform = state === "minimized"
      ? `translate(${100 - node.offsetLeft}px, ${30 - node.offsetTop}px) scale(.12)`
      : "translateY(8px) scale(.97)";
    const exit = node.animate([{ opacity: 1 }, { opacity: 0, transform }], {
      duration: state === "minimized" ? 235 : 150,
      easing: "cubic-bezier(.4,0,.3,1)",
      fill: "forwards"
    });
    exit.onfinish = () => setMounted(false);
    return () => {
      exit.onfinish = null;
      exit.cancel();
    };
  }, [state, visible, windowRef]);

  if (!mounted && !visible) return null;

  const maximizeLabel = maximized ? "Restore window" : "Maximize window";
  const SizeIcon = maximized ? Minimize2 : Maximize2;
  return (
    <section
      ref={windowRef}
      aria-label={title}
      inert={!visible}
      className={cx("poko-window", `window-${id}`, active && "active", maximized && "maximized")}
      style={{ ...style, zIndex }}
      onPointerDownCapture={onFocus}
      onFocusCapture={onFocus}
      {...handlers}
    >
      <header
        className="window-titlebar"
        onPointerDown={(event) => onStart(event, "drag")}
        onDoubleClick={(event) => {
          if (!(event.target as Element).closest("button")) toggleMaximize();
        }}
      >
        <div className="traffic-lights">
          <button title="Close" aria-label="Close window" onClick={() => onHide("closed")}><X /></button>
          <button title="Minimize" aria-label="Minimize window" onClick={() => onHide("minimized")}><Minus /></button>
          <button title={maximizeLabel} aria-label={maximizeLabel} onClick={toggleMaximize}><SizeIcon /></button>
        </div>
        <h2>{title}</h2>
        <div className="window-actions">{actions}</div>
      </header>
      <div className="window-content">{children}</div>
      {!maximized && <div className="resize-handle" title="Resize" onPointerDown={(event) => onStart(event, "resize")} />}
    </section>
  );
}
