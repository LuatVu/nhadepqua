import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LimitedMarkdown, parseBlocks, safeHref } from "./limited-markdown";

describe("limited Markdown for SEO intros", () => {
  it("splits headings, lists and paragraphs", () => {
    expect(parseBlocks("## Thị trường\n\nNhà riêng\nHà Nội\n\n- Gần chợ\n- Gần trường\n\n1. Một\n2. Hai\n\n### Giá")).toEqual([
      { kind: "h2", text: "Thị trường" },
      { kind: "p", text: "Nhà riêng Hà Nội" },
      { kind: "ul", items: ["Gần chợ", "Gần trường"] },
      { kind: "ol", items: ["Một", "Hai"] },
      { kind: "h3", text: "Giá" },
    ]);
    expect(parseBlocks("# Tiêu đề lớn")).toEqual([{ kind: "p", text: "Tiêu đề lớn" }]);
  });

  it("links only site paths and https addresses", () => {
    expect(safeHref("/mua-ban-nha-rieng-ha-noi")).toBe("/mua-ban-nha-rieng-ha-noi");
    expect(safeHref("https://example.com/a")).toBe("https://example.com/a");
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("//evil.example")).toBeNull();
    expect(safeHref("http://example.com")).toBeNull();
  });

  it("renders text, never markup", () => {
    const { container } = render(
      <LimitedMarkdown source={'Xem **nhà phố** và *biệt thự* tại [đây](/mua-ban-nha-pho). <img src=x onerror="alert(1)"> [xấu](javascript:alert(1))'} />,
    );
    expect(screen.getByText("nhà phố").tagName).toBe("STRONG");
    expect(screen.getByText("biệt thự").tagName).toBe("EM");
    expect(screen.getByRole("link", { name: "đây" })).toHaveAttribute("href", "/mua-ban-nha-pho");
    expect(screen.queryByRole("link", { name: "xấu" })).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror="alert(1)">');
  });
});
