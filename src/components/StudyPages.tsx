import { lazy, Suspense, type ComponentProps } from "react";
import type { Page } from "./Dashboard";
import type { Progress } from "../learning/types";
import type { useCoachActions } from "../hooks/useCoachActions";
import type { useConversationActions } from "../hooks/useConversationActions";
import type { usePracticeActions } from "../hooks/usePracticeActions";
import CoachHome from "../coach/CoachHome";
import ExpressionLibrary from "../coach/ExpressionLibrary";
import ConversationHome from "../conversation/ConversationHome";
import ConversationWeek from "../conversation/ConversationWeek";
import PracticeHome from "../practice/PracticeHome";
import PracticeReview from "../practice/PracticeReview";
import LearningMine from "./LearningMine";
import ScriptStudio from "../scripts/ScriptStudio";
import ScriptEntry from "./ScriptEntry";
import type { ApiCall } from "../account/api";
import RoleplayEntry from "../roleplay/RoleplayEntry";
import ReaderEntry from "../reader/ReaderEntry";
import HomeToday from "../home/HomeToday";
import LegacyDetails from "../home/LegacyDetails";

const RoleplayStudio = lazy(() => import("../roleplay/RoleplayStudio"));
const ReaderStudio = lazy(() => import("../reader/ReaderStudio"));
const VocabStudio = lazy(() => import("../vocab/VocabStudio"));
const ListenStudio = lazy(() => import("../listen/ListenStudio"));

export default function StudyPages({
  page,
  progress,
  profileId,
  scriptsApi,
  suspended,
  coach,
  conversation,
  practice,
  navigate,
  update,
  updateProgress,
  notify,
  onManageProfiles,
  importBackup,
}: {
  page: Page;
  progress: Progress;
  profileId: string;
  scriptsApi?: ApiCall;
  suspended: boolean;
  coach: ReturnType<typeof useCoachActions>;
  conversation: ReturnType<typeof useConversationActions>;
  practice: ReturnType<typeof usePracticeActions>;
  navigate: (page: Page) => void;
  update: ComponentProps<typeof LearningMine>["update"];
  updateProgress: (change: (latest: Progress) => Progress) => Promise<boolean>;
  notify: (message: string) => void;
  onManageProfiles: () => void;
  importBackup: (next: Progress) => Promise<boolean>;
}) {
  if (page === "scripts")
    return (
      <ScriptStudio
        key={profileId}
        profileId={profileId}
        api={scriptsApi}
        suspended={suspended}
        notify={notify}
      />
    );
  if (page === "roleplay")
    return (
      <Suspense fallback={<p className="script-note">正在打开职场对练…</p>}>
        <RoleplayStudio
          api={scriptsApi}
          notify={notify}
          suspended={suspended}
        />
      </Suspense>
    );
  if (page === "reader")
    return (
      <Suspense fallback={<p className="script-note">正在打开分级朗读…</p>}>
        <ReaderStudio
          key={profileId}
          progress={progress}
          update={updateProgress}
          api={scriptsApi}
          notify={notify}
          suspended={suspended}
        />
      </Suspense>
    );
  if (page === "vocab")
    return (
      <Suspense fallback={<p className="script-note">正在打开核心词汇…</p>}>
        <VocabStudio
          key={profileId}
          progress={progress}
          update={updateProgress}
          notify={notify}
        />
      </Suspense>
    );
  if (page === "listen")
    return (
      <Suspense fallback={<p className="script-note">正在打开听力剧集…</p>}>
        <ListenStudio
          key={profileId}
          progress={progress}
          update={updateProgress}
          api={scriptsApi}
          notify={notify}
          suspended={suspended}
        />
      </Suspense>
    );
  if (page === "today")
    return (
      <HomeToday
        progress={progress}
        navigate={navigate}
        more={
          <>
            <ScriptEntry onOpen={() => navigate("scripts")} />
            <RoleplayEntry onOpen={() => navigate("roleplay")} />
            <LegacyDetails>
              <PracticeHome
                progress={progress}
                leading={
                  <>
                    <CoachHome
                      progress={progress}
                      onMinutes={coach.minutes}
                      onStartExpression={(id) => void coach.start(id)}
                      onResumeExpression={coach.resume}
                      onStartConversation={(id) => void conversation.start(id)}
                      onResumeConversation={conversation.resume}
                      onLibrary={() => navigate("practice")}
                    />
                    <ConversationHome
                      compact
                      state={progress.conversation}
                      onStart={(scene, kind) =>
                        void conversation.start(scene, kind)
                      }
                      onResume={conversation.resume}
                      onWeek={() => navigate("growth")}
                    />
                  </>
                }
                onStart={(unitId, mode) => void practice.start(unitId, mode)}
                onResume={practice.resume}
                onReview={() => navigate("practice")}
              />
            </LegacyDetails>
          </>
        }
      />
    );
  if (page === "practice")
    return (
      <>
        <ExpressionLibrary
          progress={progress}
          onStart={(id) => void coach.start(id)}
          onResume={coach.resume}
        />
        <details className="practice-foundation">
          <summary>基础单元的到期复习</summary>
          <PracticeReview
            progress={progress}
            onStart={(unit, mode, key) => void practice.start(unit, mode, key)}
          />
        </details>
      </>
    );
  if (page === "growth")
    return (
      <LearningMine
        profileId={profileId}
        suspended={suspended}
        progress={progress}
        update={update}
        notify={notify}
        onManageProfiles={onManageProfiles}
        importBackup={importBackup}
      >
        <ReaderEntry
          state={progress.reader}
          onOpen={() => navigate("reader")}
        />
        <ScriptEntry onOpen={() => navigate("scripts")} />
        <RoleplayEntry onOpen={() => navigate("roleplay")} />
        <ConversationWeek
          state={progress.conversation}
          profileId={profileId}
          suspended={suspended}
          onStart={(scene, kind) => void conversation.start(scene, kind)}
          onResume={conversation.resume}
        />
      </LearningMine>
    );
  return null;
}
