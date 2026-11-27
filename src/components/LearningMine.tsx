import type { ComponentProps, ReactNode } from "react";
import Growth from "./Growth";
import PracticeProgress from "../practice/PracticeProgress";
import RecordingLibrary from "../recordings/RecordingLibrary";

export default function LearningMine({
  profileId,
  suspended,
  children,
  ...growth
}: ComponentProps<typeof Growth> & {
  profileId: string;
  suspended: boolean;
  children?: ReactNode;
}) {
  return (
    <>
      {children}
      <PracticeProgress progress={growth.progress} />
      <RecordingLibrary
        profileId={profileId}
        notify={growth.notify}
        suspended={suspended}
      />
      <details className="legacy-progress-details">
        <summary>历史学习与设置</summary>
        <Growth {...growth} />
      </details>
    </>
  );
}
