import { useState } from "react";
import { isKept, keepAnswer, KEEP_NOTICE, type KeptEntry } from "./kept";
import { changeKept, readKept } from "./kept-store";

type Step = "hidden" | "offer" | "explain" | "kept";

function firstStep(profile: string, entry: KeptEntry): Step {
  try {
    const state = readKept(profile);
    if (state.mode === "off") return "hidden";
    return isKept(state, entry) ? "kept" : "offer";
  } catch {
    // The growth page explains unreadable data. Practice goes on without this button.
    return "hidden";
  }
}

/** Offers to keep one written answer on this device. Give it a key per answer. */
export default function KeepAnswer({
  profile,
  entry,
}: {
  profile: string;
  entry: KeptEntry;
}) {
  const [step, setStep] = useState(() => firstStep(profile, entry));
  const [error, setError] = useState("");
  const keep = () => {
    try {
      const state = changeKept(profile, (latest) => keepAnswer(latest, entry));
      setError("");
      // It may have been switched off in another tab since this page opened.
      setStep(state.mode === "off" ? "hidden" : "kept");
    } catch (cause) {
      setError((cause as Error).message);
      setStep("offer");
    }
  };
  const offer = () => {
    try {
      if (readKept(profile).mode === "ask") return setStep("explain");
    } catch {
      return setStep("hidden");
    }
    keep();
  };
  if (step === "hidden") return null;
  return (
    <div className="keep-answer">
      {step === "kept" && (
        <p role="status" className="lq-note">
          已保留在这台设备，可以在「我的成长」里看。
        </p>
      )}
      {step === "offer" && (
        <button type="button" className="text-button" onClick={offer}>
          保留这次回答
        </button>
      )}
      {step === "explain" && (
        <div role="group" aria-label="保留这次回答">
          <p className="lq-note">{KEEP_NOTICE}</p>
          <div className="lq-actions">
            <button type="button" className="lq-secondary" onClick={keep}>
              保留
            </button>
            <button
              type="button"
              className="lq-secondary"
              onClick={() => setStep("offer")}
            >
              不保留
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
