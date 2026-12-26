"use client";

import { useEffect, useRef, useState } from "react";
import { BadgeCheck, ChevronLeft, ChevronRight, ImageIcon, LayoutGrid, LoaderCircle, Maximize, Pause, Play, RotateCw } from "lucide-react";
import { PokoWindow } from "@/components/PokoWindow";
import { useGalleryImages } from "@/hooks/useGalleryImages";
import type { AppWindowProps } from "@/lib/types";

type Photo = { src: string; thumb: string; alt: string };
type HdRequest = { src: string; state: "loading" | "full" | "failed" };
const hdControls = {
  preview: { label: "Load full resolution", Icon: Maximize },
  loading: { label: "Cancel HD loading", Icon: LoaderCircle },
  full: { label: "Use preview", Icon: BadgeCheck },
  failed: { label: "Retry full resolution", Icon: RotateCw }
};

function GalleryPhoto({ src, thumb, alt, saving, quality, onResult }: Photo & {
  saving: boolean;
  quality: keyof typeof hdControls;
  onResult: (request: HdRequest) => void;
}) {
  const backdrop = useRef<HTMLImageElement>(null);
  const [large, setLarge] = useState(false);
  const [shown, setShown] = useState({ src: thumb, alt });

  useEffect(() => {
    const stage = backdrop.current;
    if (saving || !stage || typeof ResizeObserver === "undefined") {
      setLarge(false);
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setLarge(Math.max(width, height) > 560);
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [saving]);

  useEffect(() => {
    const hd = saving ? quality === "loading" || quality === "full" : large && quality !== "failed";
    const target = hd ? src : thumb;
    if (target === shown.src || (!saving && shown.src === src)) {
      if (quality === "loading") onResult({ src, state: "full" });
      return;
    }
    const next = new Image();
    let canceled = false;
    next.src = target;
    next.decode().then(() => {
      if (canceled) return;
      setShown({ src: target, alt });
      if (quality === "loading") onResult({ src, state: "full" });
    }).catch(() => {
      if (canceled) return;
      if (target === src) onResult({ src, state: "failed" });
      else setShown({ src: target, alt: "Image unavailable" });
    });
    return () => {
      canceled = true;
      if (!next.complete) next.removeAttribute("src");
    };
  }, [src, thumb, alt, saving, quality, large, shown.src, onResult]);

  return (
    <>
      <img className="gallery-backdrop" ref={backdrop} src={shown.src} alt="" draggable={false} decoding="async" />
      <img className="gallery-photo" key={shown.src} src={shown.src} alt={shown.alt} draggable={false} decoding="async" />
      {quality === "failed" && <span role="status" className="gallery-notice">HD unavailable · Showing preview</span>}
    </>
  );
}

function ThumbnailGrid({ images, currentIndex, select, saving }: {
  images: Photo[]; currentIndex: number; select: (index: number) => void; saving: boolean
}) {
  const perPage = saving ? 6 : images.length;
  const pages = Math.ceil(images.length / perPage);
  const [page, setPage] = useState(() => Math.floor(currentIndex / perPage));
  const start = page * perPage;
  return (
    <div className={saving ? "gallery-view gallery-paged" : "gallery-view"}>
      <div className="gallery-grid" key={page}>
        {images.slice(start, start + perPage).map((image, index) => (
          <button
            key={image.src}
            aria-current={start + index === currentIndex}
            onClick={() => select(start + index)}
            title={image.alt}
          >
            <img src={image.thumb} loading="lazy" decoding="async" alt={image.alt} />
          </button>
        ))}
      </div>
      {saving && <footer className="gallery-pages">
        <button aria-label="Previous page" title="Previous page" disabled={!page}
          onClick={() => setPage(page - 1)}><ChevronLeft size={18} /></button>
        <output>{page + 1} / {pages}</output>
        <button aria-label="Next page" title="Next page" disabled={page + 1 === pages}
          onClick={() => setPage(page + 1)}><ChevronRight size={18} /></button>
      </footer>}
    </div>
  );
}

export function GalleryApp({ paused, saving, ...props }: AppWindowProps & { paused: boolean; saving: boolean }) {
  const { images, currentIndex, grid, playing, step, select, setGrid, setPlaying } =
    useGalleryImages(!paused && props.state === "open", saving);
  const [request, setRequest] = useState<HdRequest | null>(null);
  useEffect(() => setRequest(null), [currentIndex, saving, grid, props.state]);
  const swipeStart = useRef<number | null>(null);
  const gridLabel = grid ? "Show photo" : "Show thumbnails";
  const playLabel = playing ? "Pause slideshow" : "Play slideshow";
  const GridIcon = grid ? ImageIcon : LayoutGrid;
  const PlayIcon = playing ? Pause : Play;
  const current = images[currentIndex];
  const quality = request?.src === current.src ? request.state : "preview";
  const { label: hdLabel, Icon: HdIcon } = hdControls[quality];

  function toggleHd() {
    setPlaying(false);
    setRequest(quality === "full" || quality === "loading" ? null : { src: current.src, state: "loading" });
  }

  useEffect(() => {
    if (!props.active) return;
    function navigate(event: KeyboardEvent) {
      if (event.defaultPrevented || (event.target as Element)?.closest?.(".topbar")) return;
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
        <ThumbnailGrid key={String(saving)} images={images} currentIndex={currentIndex} saving={saving} select={select} />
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
            <GalleryPhoto {...current} saving={saving} quality={quality} onResult={setRequest} />
          </div>
          <footer className="gallery-controls">
            <span>{String(currentIndex + 1).padStart(2, "0")} / {images.length}</span>
            <button title="Previous image" aria-label="Previous image" onClick={() => step(-1)}><ChevronLeft size={19} /></button>
            <button title={playLabel} aria-label={playLabel} onClick={() => setPlaying(!playing)}><PlayIcon size={14} fill="currentColor" /></button>
            <button title="Next image" aria-label="Next image" onClick={() => step(1)}><ChevronRight size={19} /></button>
            {saving && <button className="gallery-full" aria-pressed={quality === "full"} aria-busy={quality === "loading"}
              title={hdLabel} aria-label={hdLabel} onClick={toggleHd}>
              <HdIcon size={16} /> HD
            </button>}
          </footer>
        </div>
      )}
    </PokoWindow>
  );
}
