import { useState, type ReactNode } from "react";

const KEY = "lingoquest.home.legacy";

function remembered(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "open";
  } catch {
    return false;
  }
}

/** The older practice units, collapsed by default; the choice is remembered on this device. */
export default function LegacyDetails({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(remembered);
  return (
    <details
      className="home-legacy"
      open={open}
      onToggle={(event) => {
        const next = event.currentTarget.open;
        setOpen(next);
        try {
          window.localStorage.setItem(KEY, next ? "open" : "closed");
        } catch {
          /* Private windows may refuse storage; the section then resets each visit. */
        }
      }}
    >
      <summary>生活口语单元与每日对话</summary>
      {children}
    </details>
  );
}
