import { act, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { Dialog } from "./dialog";

// jsdom may lack the modal API of <dialog>: give it the minimum the component uses.
beforeAll(() => {
  const proto = HTMLDialogElement.prototype;
  if (!proto.showModal) {
    proto.showModal = function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    };
  }
  if (!proto.close) {
    proto.close = function (this: HTMLDialogElement) {
      if (!this.hasAttribute("open")) return;
      this.removeAttribute("open");
      setTimeout(() => this.dispatchEvent(new Event("close")));
    };
  }
});

describe("Dialog", () => {
  it("stays open under StrictMode (effects run twice in development)", async () => {
    const onClose = vi.fn();
    render(
      <StrictMode>
        <Dialog title="Đẩy tin lên đầu" onClose={onClose}>
          nội dung
        </Dialog>
      </StrictMode>,
    );
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Đẩy tin lên đầu" })).toHaveAttribute("open");
  });

  it("calls onClose from the close button", () => {
    const onClose = vi.fn();
    render(
      <Dialog title="Gia hạn tin" onClose={onClose}>
        nội dung
      </Dialog>,
    );
    act(() => screen.getByRole("button", { name: "Đóng" }).click());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
