"use client";

import { Pause, Play } from "lucide-react";
import Image from "next/image";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { HeroSlide } from "@/lib/api/public";

export const SLIDE_INTERVAL_MS = 6000;

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void) {
  const media = window.matchMedia(reducedMotionQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/**
 * Background photos of the home hero, managed by admins (UC-ADMIN-09).
 * - The first photo is in the server HTML (LCP); the others fade in one after another.
 * - Stops when the user pauses, hovers or focuses the hero, when the tab is hidden,
 *   and never auto-plays with prefers-reduced-motion (WCAG 2.2.2).
 * - A solid dark layer keeps the white heading readable (no gradient, ui.md).
 */
export function HeroSlideshow({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(reducedMotionQuery).matches,
    () => false,
  );
  const playing = slides.length > 1 && !paused && !hovered && !reducedMotion;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        setIndex((current) => (current + 1) % slides.length);
      }
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [playing, slides.length]);

  if (slides.length === 0) return null;
  const current = slides[index];

  return (
    <div
      className="absolute inset-0 -z-10"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {slides.map((slide, i) => (
        <Image
          key={slide.id}
          src={slide.imageUrl}
          alt={i === index ? slide.alt : ""}
          aria-hidden={i === index ? undefined : true}
          fill
          sizes="100vw"
          priority={i === 0}
          className={`object-cover transition-opacity duration-1000 ${i === index ? "opacity-100" : "opacity-0"}`}
        />
      ))}
      <div className="absolute inset-0 bg-hero-overlay" />

      {current.credit ? (
        <p className="absolute bottom-3 left-4 text-xs text-surface sm:left-6">{current.credit}</p>
      ) : null}

      {slides.length > 1 ? (
        <div className="absolute bottom-2 right-3 flex items-center gap-1 sm:right-5">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Tiếp tục chạy ảnh nền" : "Dừng chạy ảnh nền"}
            className="inline-flex size-11 items-center justify-center rounded-full text-surface hover:bg-hero-overlay"
          >
            {paused ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
          </button>
          {slides.map((slide, i) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Ảnh nền ${i + 1}: ${slide.alt}`}
              aria-current={i === index ? "true" : undefined}
              className="inline-flex size-8 items-center justify-center"
            >
              <span
                className={`block h-2 rounded-full bg-surface transition-all ${i === index ? "w-6" : "w-2 opacity-60"}`}
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
