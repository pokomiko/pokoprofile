"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { compactQuery } from "@/lib/types";

type Bounds = { top: number; left: number; width: number; height: number };
type Gesture = {
  id: number;
  mode: "drag" | "resize";
  startX: number;
  startY: number;
  start: Bounds;
  next: Bounds;
};

const edge = 12;
const top = 64;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

function fit(bounds: Bounds): Bounds {
  const width = Math.min(bounds.width, window.innerWidth - 2 * edge);
  const height = Math.min(bounds.height, window.innerHeight - top - edge);
  return {
    width, height,
    left: clamp(bounds.left, edge, window.innerWidth - width - edge),
    top: clamp(bounds.top, top, window.innerHeight - height - edge)
  };
}

export function useDraggableWindow(visible: boolean) {
  const windowRef = useRef<HTMLElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const frame = useRef<number | null>(null);
  const before = useRef<DOMRect | null>(null);
  const animation = useRef<Animation | null>(null);
  const [maximized, setMaximized] = useState(false);
  // CSS handles the default layout until the user moves a window.
  const [bounds, setBounds] = useState<Bounds>();

  useLayoutEffect(() => {
    function resize() {
      if (!window.matchMedia(compactQuery).matches) {
        setBounds((last) => last && fit(last));
      }
    }
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      animation.current?.cancel();
    };
  }, []);

  useLayoutEffect(() => {
    const node = windowRef.current;
    const from = before.current;
    before.current = null;
    if (!visible || !node) {
      animation.current?.cancel();
      return;
    }
    if (!from || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Lay out once at the destination, then animate only the visual difference.
    const to = node.getBoundingClientRect();
    if (!to.width || !to.height) return;
    const transform = `translate(${from.x - to.x}px,${from.y - to.y}px) scale(${from.width / to.width},${from.height / to.height})`;
    animation.current = node.animate([{ transform }, { transform: "none" }], {
      duration: 310, easing: "cubic-bezier(.22, .85, .2, 1)"
    });
  }, [maximized, visible]);

  function toggleMaximize() {
    if (!windowRef.current || gesture.current) return;
    before.current = windowRef.current.getBoundingClientRect();
    animation.current?.cancel();
    setMaximized((value) => !value);
  }

  function start(event: ReactPointerEvent, mode: Gesture["mode"]) {
    const node = windowRef.current;
    if (!node || maximized || gesture.current || !event.isPrimary || event.button !== 0) return;
    if (mode === "drag" && (event.target as Element).closest("button, a, input")) return;
    if (window.matchMedia(compactQuery).matches) return;

    event.preventDefault();
    animation.current?.cancel();
    const start = { left: node.offsetLeft, top: node.offsetTop, width: node.offsetWidth, height: node.offsetHeight };
    gesture.current = { id: event.pointerId, mode, start, next: start, startX: event.clientX, startY: event.clientY };
    node.dataset.gesture = mode;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: ReactPointerEvent) {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    const { start, mode } = current;
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    current.next = mode === "drag"
      ? fit({ ...start, left: start.left + dx, top: start.top + dy })
      : {
          ...start,
          width: clamp(start.width + dx, 320, window.innerWidth - start.left - edge),
          height: clamp(start.height + dy, 228, window.innerHeight - start.top - edge)
        };

    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const node = windowRef.current;
      if (!node) return;
      const { next } = current;
      if (mode === "drag") {
        node.style.transform = `translate3d(${next.left - start.left}px,${next.top - start.top}px,0)`;
      } else {
        node.style.width = next.width + "px";
        node.style.height = next.height + "px";
      }
    });
  }

  function finish(event: ReactPointerEvent) {
    const current = gesture.current;
    const node = windowRef.current;
    if (!node || !current || current.id !== event.pointerId) return;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    gesture.current = null;
    delete node.dataset.gesture;
    node.style.transform = "";
    if (current.next === current.start) return;
    const next = fit(current.next);
    // Apply the last pointer sample even if pointerup beat the queued frame.
    node.style.width = next.width + "px";
    node.style.height = next.height + "px";
    setBounds(next);
  }

  return {
    windowRef, maximized, toggleMaximize,
    style: maximized ? undefined : bounds,
    onStart: start,
    handlers: { onPointerMove: move, onPointerUp: finish, onPointerCancel: finish, onLostPointerCapture: finish }
  };
}
