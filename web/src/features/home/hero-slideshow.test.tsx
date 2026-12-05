import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HeroSlideshow, SLIDE_INTERVAL_MS } from "./hero-slideshow";

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    const { src, alt, className } = props as { src: string; alt: string; className?: string };
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} className={className} />;
  },
}));

const slides = [1, 2, 3].map((n) => ({
  id: `s${n}`,
  imageUrl: `/hero-samples/${n}.jpg`,
  alt: `Ảnh ${n}`,
  caption: null,
  credit: `Ảnh: Tác giả ${n} / Unsplash`,
  linkUrl: null,
}));

function mockReducedMotion(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: reduce && query.includes("reduce"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

const current = () => screen.getByRole("button", { current: true });

describe("HeroSlideshow", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockReducedMotion(false);
  });
  afterEach(() => vi.useRealTimers());

  it("shows the first slide and its credit", () => {
    render(<HeroSlideshow slides={slides} />);
    expect(screen.getByAltText("Ảnh 1")).toBeInTheDocument();
    expect(screen.getByText("Ảnh: Tác giả 1 / Unsplash")).toBeInTheDocument();
    expect(current()).toHaveAccessibleName("Ảnh nền 1: Ảnh 1");
  });

  it("advances automatically and wraps around", () => {
    render(<HeroSlideshow slides={slides} />);
    act(() => vi.advanceTimersByTime(SLIDE_INTERVAL_MS));
    expect(current()).toHaveAccessibleName("Ảnh nền 2: Ảnh 2");
    act(() => vi.advanceTimersByTime(SLIDE_INTERVAL_MS * 2));
    expect(current()).toHaveAccessibleName("Ảnh nền 1: Ảnh 1");
  });

  it("stops when paused and jumps with the dots", () => {
    render(<HeroSlideshow slides={slides} />);
    fireEvent.click(screen.getByRole("button", { name: "Dừng chạy ảnh nền" }));
    act(() => vi.advanceTimersByTime(SLIDE_INTERVAL_MS * 3));
    expect(current()).toHaveAccessibleName("Ảnh nền 1: Ảnh 1");
    fireEvent.click(screen.getByRole("button", { name: "Ảnh nền 3: Ảnh 3" }));
    expect(current()).toHaveAccessibleName("Ảnh nền 3: Ảnh 3");
    expect(screen.getByRole("button", { name: "Tiếp tục chạy ảnh nền" })).toBeInTheDocument();
  });

  it("does not auto-play with prefers-reduced-motion", () => {
    mockReducedMotion(true);
    render(<HeroSlideshow slides={slides} />);
    act(() => vi.advanceTimersByTime(SLIDE_INTERVAL_MS * 2));
    expect(current()).toHaveAccessibleName("Ảnh nền 1: Ảnh 1");
  });

  it("renders nothing without slides and no controls for one slide", () => {
    const { container, rerender } = render(<HeroSlideshow slides={[]} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<HeroSlideshow slides={slides.slice(0, 1)} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
