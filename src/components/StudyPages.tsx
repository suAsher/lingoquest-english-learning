import type { ContinueTo } from "../home/Starter";
import ReviewList from "../home/ReviewList";
import { scenes } from "../study/starter";
import { nextEpisodeId } from "../listen/state";
import { readerToday } from "../reader/state";
import { localDate } from "../learning/activity-dates";
import {
  lazy,
  useEffect,
  useState,
  Suspense,
  type ComponentProps,
} from "react";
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
import { growthStart, type GrowthPlace } from "../home/GrowthPage";
import LegacyDetails from "../home/LegacyDetails";

const SentenceStudio = lazy(() => import("../sentence/SentenceStudio"));
const RoleplayStudio = lazy(() => import("../roleplay/RoleplayStudio"));
const ReaderStudio = lazy(() => import("../reader/ReaderStudio"));
const VocabStudio = lazy(() => import("../vocab/VocabStudio"));
const GrowthPage = lazy(() => import("../home/GrowthPage"));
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
  const [target, setTarget] = useState<
    (ContinueTo & { profileId: string; page: Page }) | null
  >(null);
  const [growth, setGrowth] = useState<GrowthPlace>(growthStart);
  const open = (item: ContinueTo) => {
    if (item.challenge || item.route || item.month) {
      setGrowth({
        ...growthStart,
        list: item.route ? "route" : item.month ? "month" : "challenge",
      });
      return navigate("progress");
    }
    const page = item.sentence
      ? "sentence"
      : item.script
        ? "scripts"
        : item.passage
          ? "reader"
          : item.exercise
            ? "vocab"
            : "listen";
    setTarget({ ...item, page, profileId });
    navigate(page);
  };
  // A contextual shortcut should not change subsequent visits via the navigation bar.
  useEffect(() => {
    if (target && (target.page !== page || target.profileId !== profileId))
      setTarget(null);
  }, [page, profileId, target]);
  const launch =
    target?.page === page && target.profileId === profileId ? target : null;
  const sceneFor = (episode: string) =>
    scenes.find((s) => s.id + "-1" === episode);
  if (page === "scripts")
    return (
      <ScriptStudio
        initialScene={launch?.script}
        initialText={launch?.scriptText}
        key={profileId}
        profileId={profileId}
        api={scriptsApi}
        suspended={suspended}
        notify={notify}
      />
    );
  if (page === "sentence")
    return (
      <Suspense fallback={<p className="script-note">正在打开中英拆句…</p>}>
        <SentenceStudio
          key={profileId}
          api={scriptsApi}
          notify={notify}
          source={launch?.sentence}
        />
      </Suspense>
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
          accountId={profileId}
          initialPassage={launch?.passage}
          initialRetry={launch?.retry}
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
          accountId={profileId}
          startPlacement={launch?.exercise === "placement"}
          startPractice={launch?.exercise === "practice"}
          onListen={() =>
            open({ episode: nextEpisodeId(progress.listen) ?? undefined })
          }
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
          profileId={profileId}
          initialEpisode={launch?.episode ?? launch?.review?.id}
          initialReview={launch?.review}
          onReadNext={(id: string) =>
            open({
              passage:
                sceneFor(id)?.reader ??
                readerToday(progress.reader, localDate()).id,
            })
          }
          onScriptNext={(id: string) =>
            open({ script: sceneFor(id)?.id ?? "work" })
          }
          key={profileId}
          progress={progress}
          update={updateProgress}
          api={scriptsApi}
          notify={notify}
          suspended={suspended}
        />
      </Suspense>
    );
  if (page === "progress")
    return (
      <Suspense fallback={<p className="script-note">正在整理学习记录…</p>}>
        <GrowthPage
          key={profileId}
          profileId={profileId}
          update={updateProgress}
          progress={progress}
          place={growth}
          setPlace={setGrowth}
          open={open}
          onVocab={() => open({ exercise: "practice" })}
          onStart={() => navigate("today")}
        />
      </Suspense>
    );
  if (page === "today")
    return (
      <HomeToday
        key={profileId}
        update={updateProgress}
        open={open}
        profileId={profileId}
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
        <button
          type="button"
          className="lq-card home-growth"
          onClick={() => navigate("progress")}
        >
          <strong>我的成长</strong>
          <span>看看练了什么、订正了哪些题 ›</span>
        </button>
        <ReviewList progress={progress} open={open} all />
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
