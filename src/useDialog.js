import { useLayoutEffect, useRef } from "react";

export function useDialog({ open = true, title, onClose, dirty = false, busy = false }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    if (!open) return;
    const trigger = document.activeElement;
    ref.current?.focus({ preventScroll: true });
    return () => {
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open]);

  function requestClose() {
    if (busy) return;
    if (!dirty || window.confirm("Discard unsaved changes and close?")) onClose();
  }

  function onKeyDown(event) {
    // Events from nested dialogs rendered in a React portal also bubble here.
    if (!ref.current?.contains(event.target) || event.defaultPrevented) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      requestClose();
      return;
    }
    if (event.key !== "Tab") return;
    const controls = [...ref.current.querySelectorAll("a[href], button, input, select, textarea, [tabindex]")]
      .filter(node => node.tabIndex >= 0 && !node.matches(":disabled") && node.getClientRects().length);
    const first = controls[0], last = controls.at(-1);
    if (!first || document.activeElement === ref.current || document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  return {
    requestClose,
    dialogProps: { ref, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-label": title, onKeyDown },
  };
}
