"use client";

import { useCallback, useEffect, useState } from "react";

export type GalleryImage = {
  src: string;
  thumb: string;
  alt: string;
  source: "classic" | "vrchat";
};

const classicImages: GalleryImage[] = Array.from({ length: 10 }, (_, index) => {
  const file = `slide${index + 1}.webp`;

  return {
    src: `/images/${file}`,
    thumb: `/images/${file}`,
    alt: `Classic Poko gallery ${index + 1}`,
    source: "classic"
  };
});

const vrchatImages: GalleryImage[] = Array.from({ length: 25 }, (_, index) => {
  const file = `vrchat-${String(index + 1).padStart(2, "0")}.webp`;

  return {
    src: `/images/vrchat/${file}`,
    thumb: `/images/vrchat/thumbs/${file}`,
    alt: `Poko VRChat gallery ${index + 1}`,
    source: "vrchat"
  };
});

const images = [...classicImages, ...vrchatImages];

export function useGalleryImages() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isSlideshowPlaying, setIsSlideshowPlaying] = useState(true);
  const currentImage = images[currentIndex] ?? images[0];

  const showImage = useCallback((index: number) => {
    setCurrentIndex((index + images.length) % images.length);
  }, []);
  const nextImage = useCallback(() => {
    setCurrentIndex((index) => (index + 1) % images.length);
  }, []);
  const previousImage = useCallback(() => {
    setCurrentIndex((index) => (index - 1 + images.length) % images.length);
  }, []);
  const startSlideshow = useCallback(() => setIsSlideshowPlaying(true), []);
  const stopSlideshow = useCallback(() => setIsSlideshowPlaying(false), []);
  const toggleSlideshow = useCallback(() => setIsSlideshowPlaying((playing) => !playing), []);

  useEffect(() => {
    if (!isSlideshowPlaying) {
      return undefined;
    }

    let interval: number | undefined;

    function stopTimer() {
      if (interval !== undefined) {
        window.clearInterval(interval);
        interval = undefined;
      }
    }

    function syncTimer() {
      if (document.visibilityState === "visible" && interval === undefined) {
        interval = window.setInterval(() => {
          setCurrentIndex((index) => (index + 1) % images.length);
        }, 6500);
      } else if (document.visibilityState !== "visible") {
        stopTimer();
      }
    }

    syncTimer();
    document.addEventListener("visibilitychange", syncTimer);

    return () => {
      stopTimer();
      document.removeEventListener("visibilitychange", syncTimer);
    };
  }, [isSlideshowPlaying]);

  return {
    images,
    currentIndex,
    currentImage,
    isSlideshowPlaying,
    showImage,
    nextImage,
    previousImage,
    startSlideshow,
    stopSlideshow,
    toggleSlideshow
  };
}
