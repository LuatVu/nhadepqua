import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import HomePage from "./page";

describe("HomePage", () => {
  it("renders the main heading", () => {
    render(<HomePage />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Mua bán, cho thuê nhà đất trên toàn quốc" }),
    ).toBeInTheDocument();
  });

  it("links the main navigation to the flat SEO listing URLs", () => {
    render(<HomePage />);
    const nav = screen.getByRole("navigation", { name: "Điều hướng chính" });
    expect(nav.querySelector('a[href="/mua-ban-nha-dat"]')).not.toBeNull();
    expect(nav.querySelector('a[href="/cho-thue-nha-dat"]')).not.toBeNull();
  });
});
