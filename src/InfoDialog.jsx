import { useDialog } from "./useDialog.js";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export default function InfoDialog({ title, onClose, children }) {
  const { dialogProps } = useDialog({ title, onClose });
  return createPortal(<div onClick={event => { if (event.target === event.currentTarget) onClose(); }} style={{ position: "fixed", inset: 0, zIndex: 1100, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,.65)", boxSizing: "border-box", padding: "max(16px, env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right, 0px)) max(16px, env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px))" }}>
    <div {...dialogProps} className="popup" style={{ boxSizing: "border-box", width: "100%", maxWidth: 440, maxHeight: "calc(100dvh - 64px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))", overflowY: "auto", padding: 16, borderRadius: 6, background: "#13161b", border: "1px solid #222831", color: "#ece8e0", fontFamily: "'JetBrains Mono', monospace", fontSize: 12, lineHeight: 1.6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 12 }}><strong>{title}</strong><button type="button" onClick={onClose} aria-label="Close information" style={{ background: "none", border: 0, color: "#8a8f99", padding: 8, display: "flex" }}><X size={16} /></button></div>
      {children}
    </div>
  </div>, document.body);
}
