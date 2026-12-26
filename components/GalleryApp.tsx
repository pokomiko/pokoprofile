"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImageIcon, LayoutGrid, Pause, Play } from "lucide-react";
import { PokoWindow } from "@/components/PokoWindow";
import { useGalleryImages } from "@/hooks/useGalleryImages";
import type { AppWindowProps } from "@/lib/types";

function GalleryPhoto({ src, thumb, alt }: { src: string; thumb: string; alt: string }) {
  const backdrop = useRef<HTMLImageElement>(null);
  const [large, setLarge] = useState(false);
  const [shown, setShown] = useState({ src: thumb, alt });

  useEffect(() => {
    const stage = backdrop.current;
    if (!stage || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setLarge(Math.max(width, height) > 560);
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const target = large ? src : thumb;
    if (target === shown.src || shown.src === src) return;
    const next = new Image();
    let canceled = false;
    next.src = target;
    next.decode().then(() => {
      if (!canceled) setShown({ src: target, alt });
    }).catch(() => {
      if (!canceled) setShown({ src: target, alt: "Image unavailable" });
    });
    return () => { canceled = true; };
  }, [src, thumb, alt, large, shown.src]);

  return (
    <>
      <img className="gallery-backdrop" ref={backdrop} src={shown.src} alt="" draggable={false} decoding="async" />
      <img className="gallery-photo" key={shown.src} src={shown.src} alt={shown.alt} draggable={false} decoding="async" />
    </>
  );
}

export function GalleryApp({ paused, ...props }: AppWindowProps & { paused: boolean }) {
  const { images, currentIndex, grid, playing, step, select, setGrid, setPlaying } = useGalleryImages(!paused && props.state === "open");
  const swipeStart = useRef<number | null>(null);
  const gridLabel = grid ? "Show photo" : "Show thumbnails";
  const playLabel = playing ? "Pause slideshow" : "Play slideshow";
  const GridIcon = grid ? ImageIcon : LayoutGrid;
  const PlayIcon = playing ? Pause : Play;
  const current = images[currentIndex];

  useEffect(() => {
    if (!props.active) return;
    function navigate(event: KeyboardEvent) {
      if (event.key === "Escape") setGrid(false);
      if (grid) return;
      if (event.key === "ArrowLeft") step(-1);
      if (event.key === "ArrowRight") step(1);
    }
    window.addEventListener("keydown", navigate);
    return () => window.removeEventListener("keydown", navigate);
  }, [props.active, grid, setGrid, step]);

  return (
    <PokoWindow
      key={props.layoutVersion}
      {...props}
      id="gallery"
      title="VRChat Gallery"
      actions={
        <button title={gridLabel} aria-label={gridLabel} onClick={() => setGrid(!grid)}>
          <GridIcon size={16} />
        </button>
      }
    >
      {grid ? (
        <div className="gallery-grid">
          {images.map((image, index) => (
            <button
              key={image.src}
              aria-current={index === currentIndex}
              onClick={() => select(index)}
              title={image.alt}
            >
              <img src={image.thumb} loading="lazy" decoding="async" alt={image.alt} />
            </button>
          ))}
        </div>
      ) : (
        <div className="gallery-view">
          <div
            className="gallery-stage"
            onTouchStart={(event) => { swipeStart.current = event.touches[0].clientX; }}
            onTouchEnd={(event) => {
              if (swipeStart.current === null) return;
              const dx = event.changedTouches[0].clientX - swipeStart.current;
              if (Math.abs(dx) > 45) step(dx > 0 ? -1 : 1);
              swipeStart.current = null;
            }}
          >
            <GalleryPhoto {...current} />
          </div>
          <footer className="gallery-controls">
            <span>{String(currentIndex + 1).padStart(2, "0")} / {images.length}</span>
            <button title="Previous image" aria-label="Previous image" onClick={() => step(-1)}><ChevronLeft size={19} /></button>
            <button title={playLabel} aria-label={playLabel} onClick={() => setPlaying(!playing)}><PlayIcon size={14} fill="currentColor" /></button>
            <button title="Next image" aria-label="Next image" onClick={() => step(1)}><ChevronRight size={19} /></button>
          </footer>
        </div>
      )}
    </PokoWindow>
  );
}
