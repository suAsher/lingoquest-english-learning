import { Flag } from "lucide-react";

/** Study pages do not know about accounts, so they only announce that something looks wrong. */
export const REPORT_EVENT = "lingoquest:report";
export const reportProblem = (where: string) =>
  window.dispatchEvent(new CustomEvent(REPORT_EVENT, { detail: where }));

/** A quiet link under an answered question. `where` tells the owner which one it was. */
export function ReportLink({ where }: { where: string }) {
  return (
    <button
      type="button"
      className="report-link"
      onClick={() => reportProblem(where.slice(0, 120))}
    >
      <Flag size={14} aria-hidden="true" />
      这题有问题
    </button>
  );
}
