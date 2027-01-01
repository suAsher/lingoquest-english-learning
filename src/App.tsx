import ConversationSession from "./conversation/ConversationSession";
import ExpressionSession from "./coach/ExpressionSession";
import StudyPages from "./components/StudyPages";
import { useCoachActions } from "./hooks/useCoachActions";
import { useConversationActions } from "./hooks/useConversationActions";
import { useDiscoveryActions } from "./hooks/useDiscoveryActions";
import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { AppSidebar, AppTopbar } from "./components/AppChrome";
import PracticeSession from "./practice/PracticeSession";
import { usePracticeActions } from "./hooks/usePracticeActions";
import { flushPendingLearning } from "./learning/flush-pending";
import { createPracticeState, getDuePractice } from "./practice/engine";
import {
  exposePracticeActivity,
  findPracticeForPhrase,
} from "./practice/bridge";
import "./styles/practice-integration.css";
import { type Page } from "./components/Dashboard";
import ExperienceHub from "./components/ExperienceHub";
import PracticeShortcuts from "./components/PracticeShortcuts";
import HarborChapter from "./harbor/HarborChapter";
import { useHarborActions } from "./hooks/useHarborActions";
import ScenarioPlayer from "./components/ScenarioPlayer";
import MicroCoursePlayer from "./components/MicroCoursePlayer";
import {
  allScenarios as scenarios,
  allMicroCourses as microCourses,
} from "./learning/content-registry";
import LearningPath from "./components/LearningPath";
import type { ActivityFeedback, ActivityId } from "./experience/types";
import { lessons } from "./learning/curriculum";
import {
  restartActivity,
  setCourseSlide,
  setLastClip,
  submitActivityAnswer,
} from "./learning/experience";
import AdventureMap from "./components/AdventureMap";
import LessonPlayer from "./components/LessonPlayer";
import Review from "./components/Review";
import Speaking from "./components/Speaking";
import Install, { type InstallPrompt } from "./components/Install";
import {
  completeLesson,
  getDueWords,
  localDate,
  reviewWord,
} from "./learning/engine";
import ProfileManager from "./components/ProfileManager";
import { useLearningProgress } from "./hooks/useLearningProgress";
import {
  createProfile,
  rememberProfile,
  loadProfileDirectoryWithStatus,
} from "./learning/profiles";
import type { Lesson, Word } from "./learning/types";
import DailyJourney from "./components/DailyJourney";
import GamePlayer from "./components/GamePlayer";
import { useArcadeActions } from "./hooks/useArcadeActions";
import DefenseGame from "./components/DefenseGame";
import { useDefenseActions } from "./hooks/useDefenseActions";
import {
  useAdventureActions,
  type EncounterContext,
} from "./hooks/useAdventureActions";
import EncounterPlayer from "./components/EncounterPlayer";
import AppUpdateNotice from "./components/AppUpdateNotice";
import {
  confirmDailySpeaking,
  ensureDailyPlan,
  recordDailyLearning,
  setDailyMinutes,
} from "./learning/daily-journey";
export { default } from "./account/cloud-app-root";
const PAGES: Page[] = [
  "scripts",
  "roleplay",
  "sentence",
  "reader",
  "vocab",
  "listen",
  "practice",
  "legacy",
  "feed",
  "today",
  "daily",
  "path",
  "map",
  "review",
  "speak",
  "growth",
  "progress",
];
function pageFromHash(hash: string): Page | null {
  const name = hash.replace(/^#\//, "").split(/[?/]/)[0];
  return (PAGES as string[]).includes(name) ? (name as Page) : null;
}
import type { ApiCall } from "./account/api";
import { canLeaveScripts } from "./learning/leave-scripts";
export function LearningApp({
  profileId,
  entryNotice,
  onChangeProfile,
  onOpenAccount,
  onOpenSignIn,
  scriptsApi,
}: {
  profileId: string;
  onOpenAccount?: () => void;
  /** Guests: the top-bar avatar opens sign-in, like it opens the account page when signed in. */
  onOpenSignIn?: () => void;
  scriptsApi?: ApiCall;
  entryNotice: string | null;
  onChangeProfile: (id: string, notice: string | null) => void;
}) {
  const {
    progress,
    update,
    notice,
    setNotice,
    saveError,
    canSwitch,
    retrySave,
  } = useLearningProgress(profileId);
  const [profilesOpen, setProfilesOpen] = useState(false);
  const [directory, setDirectory] = useState(loadProfileDirectoryWithStatus);
  useEffect(() => {
    if (entryNotice) setNotice(entryNotice);
  }, [entryNotice]);
  // Short confirmations go away by themselves so they never sit on top of the next question;
  // longer messages (usually problems to act on) stay a while longer.
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(
      () => setNotice((current) => (current === notice ? null : current)),
      notice.length <= 30 ? 3500 : 9000,
    );
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (!profilesOpen) return;
    const refresh = () => setDirectory(loadProfileDirectoryWithStatus());
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [profilesOpen]);
  const openProfiles = () => {
    if (!canLeaveScripts()) return;
    if (onOpenAccount) {
      onOpenAccount();
      return;
    }
    setDirectory(loadProfileDirectoryWithStatus());
    setProfilesOpen(true);
  };
  const selectProfile = async (id: string) => {
    if (!canLeaveScripts()) return false;
    if (!canSwitch()) {
      setNotice(
        "当前还有未保存的学习记录。请先重试保存；若仍失败，请确认备份已下载后重新打开应用。",
      );
      return false;
    }
    try {
      const remembered = rememberProfile(id);
      window.speechSynthesis?.cancel();
      if (id === profileId) {
        setProfilesOpen(false);
        return true;
      }
      onChangeProfile(
        id,
        remembered.rememberedForNewTabs
          ? null
          : "已切换档案；新窗口的默认选择暂未保存，本标签页可以继续使用。",
      );
      return true;
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "档案暂时无法切换，请重试。",
      );
      return false;
    }
  };
  const addProfile = async (name: string) => {
    if (!canLeaveScripts()) return false;
    if (!canSwitch()) {
      setNotice(
        "请先重试保存当前记录；若仍失败，请确认备份已下载后重新打开应用，再建立新档案。",
      );
      return false;
    }
    try {
      const id = await createProfile(name);
      setDirectory(loadProfileDirectoryWithStatus());
      return selectProfile(id);
    } catch (error) {
      setDirectory(loadProfileDirectoryWithStatus());
      setNotice(
        error instanceof Error ? error.message : "新档案暂时未能建立，请重试。",
      );
      return false;
    }
  };
  const [page, setPage] = useState<Page>(
    () =>
      pageFromHash(window.location.hash) ??
      (new URLSearchParams(window.location.search).get("view") === "feed"
        ? "feed"
        : "today"),
  );
  // Every page has its own address (#/today, #/growth …), so Back and Forward move between them.
  useEffect(() => {
    const follow = () => {
      const target = pageFromHash(window.location.hash);
      if (!target) return;
      if (!canLeaveScripts()) return;
      setPage(target);
    };
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, []);
  const [selectedPathUnit, setSelectedPathUnit] = useState<
    string | undefined
  >();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [selectedActivity, setSelectedActivity] = useState<{
    kind: "scenario" | "course";
    id: string;
  } | null>(null);
  const [speakingPhrase, setSpeakingPhrase] = useState<Word | undefined>(
    undefined,
  );
  const [install, setInstall] = useState(false);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [today, setToday] = useState(localDate());
  const [updatePreparing, setUpdatePreparing] = useState(false);
  const coach = useCoachActions({
    progress,
    update: (change) => update(change, { requirePersistence: true }),
    notify: setNotice,
  });
  const conversation = useConversationActions({
    progress,
    update: (change) => update(change, { requirePersistence: true }),
    notify: setNotice,
  });
  const discovery = useDiscoveryActions({ update, notify: setNotice });
  const practice = usePracticeActions({
    progress,
    update: (change) => update(change, { requirePersistence: true }),
    notify: setNotice,
  });
  const harbor = useHarborActions({
    progress,
    update: (change) => update(change, { requirePersistence: true }),
    notify: setNotice,
  });
  const arcade = useArcadeActions({ progress, update, notify: setNotice });
  const adventure = useAdventureActions({
    update: (change) => update(change, { requirePersistence: true }),
    notify: setNotice,
  });
  const defense = useDefenseActions({
    progress,
    update: (change) => update(change, { requirePersistence: true }),
    notify: setNotice,
    suspended: Boolean(
      selectedActivity ||
      lesson ||
      install ||
      profilesOpen ||
      arcade.mode ||
      adventure.open ||
      harbor.open ||
      practice.open ||
      conversation.open ||
      coach.open ||
      updatePreparing,
    ),
    saveError: Boolean(saveError),
  });
  const openEncounter = (context?: EncounterContext | string) => {
    defense.setPaused(true);
    if (typeof context === "string") void adventure.resume(context);
    else adventure.show(context);
  };
  const foregroundBlocked = Boolean(
    coach.open ||
    selectedActivity ||
    lesson ||
    install ||
    profilesOpen ||
    arcade.mode ||
    defense.open ||
    adventure.open ||
    harbor.open ||
    practice.open ||
    conversation.open ||
    updatePreparing,
  );
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const handlePrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const onInstalled = () => setPrompt(null);
    const online = () => setOffline(!navigator.onLine);
    const interval = setInterval(() => setToday(localDate()), 30000);
    window.addEventListener("beforeinstallprompt", handlePrompt);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    return () => {
      clearInterval(interval);
      window.removeEventListener("beforeinstallprompt", handlePrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
    };
  }, []);
  useEffect(() => {
    if (import.meta.env.PROD && "serviceWorker" in navigator)
      navigator.serviceWorker
        .register("/sw.js")
        .catch(() =>
          setNotice(
            "离线缓存未能开启。目前仍可在线学习，请检查浏览器权限后刷新。",
          ),
        );
  }, []);
  const navigate = (next: Page) => {
    if (!canLeaveScripts()) return;
    setPage(next);
    if (window.location.hash !== `#/${next}`)
      window.history.pushState(
        null,
        "",
        `${window.location.pathname}${window.location.search}#/${next}`,
      );
    window.scrollTo?.({ top: 0, behavior: "instant" });
  };
  const openDaily = async () => {
    window.speechSynthesis?.cancel();
    try {
      if (await update((latest) => ensureDailyPlan(latest))) navigate("daily");
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "今日路线暂时未能打开，请重试。",
      );
    }
  };
  useEffect(() => {
    if (page === "daily" && progress.games.dailyPlan?.day !== today)
      void openDaily();
  }, [page, today, progress.games.dailyPlan?.day]);
  const shared = {
    progress,
    navigate,
    startLesson: setLesson,
    notify: setNotice,
  };
  const due = getDueWords(progress).length;
  const practiceDue = getDuePractice(
    progress.practice ?? createPracticeState(),
  ).length;
  const startLegacy = () =>
    setLesson(
      lessons.find((item) => !progress.completedLessons.includes(item.id)) ??
        lessons[0],
    );
  const answerActivity = async (
    id: ActivityId,
    answer: string,
  ): Promise<ActivityFeedback | null> => {
    try {
      const receipt: { value: ActivityFeedback | null } = { value: null };
      const saved = await update((latest) => {
        const result = submitActivityAnswer(latest, id, answer);
        receipt.value = {
          correct: result.correct,
          complete: result.complete,
          awardedXP: result.awardedXP,
          feedback: result.feedback,
        };
        const advanced =
          result.correct &&
          (result.progress.experience.sessions[id]?.index ?? 0) >
            (latest.experience.sessions[id]?.index ?? 0);
        const learned =
          advanced && (id.startsWith("course:") || id.startsWith("scenario:"))
            ? recordDailyLearning(result.progress, {
                kind: id.startsWith("course:") ? "course" : "scenario",
                id: id.slice(id.indexOf(":") + 1),
              })
            : result.progress;
        const exposed = advanced
          ? exposePracticeActivity(learned, id)
          : learned;
        return id.startsWith("clip:")
          ? setLastClip(exposed, id.slice(5))
          : exposed;
      });
      return saved ? receipt.value : null;
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "练习暂时未能保存，请再试一次。",
      );
      return null;
    }
  };
  const resetActivity = async (id: ActivityId) => {
    try {
      return await update((latest) => restartActivity(latest, id));
    } catch (error) {
      setNotice((error as Error).message);
      return false;
    }
  };
  return (
    <div
      className={`app-shell ${page === "today" ? "is-discovery" : ""}`}
      data-date={today}
    >
      <a className="skip-link" href="#main-content">
        跳转到主要内容
      </a>
      <AppSidebar
        page={page}
        navigate={navigate}
        due={practiceDue}
        onInstall={() => setInstall(true)}
      />
      <div className="workspace">
        <AppTopbar
          page={page}
          progress={progress}
          offline={offline}
          onInstall={() => setInstall(true)}
          onProfiles={onOpenSignIn ?? openProfiles}
          avatar={
            onOpenAccount ? "account" : onOpenSignIn ? "signin" : "profiles"
          }
        />
        <AppUpdateNotice
          showCheck={page === "growth"}
          notify={setNotice}
          onPreparing={setUpdatePreparing}
          beforeUpdate={async () => {
            defense.setPaused(true);
            window.speechSynthesis?.cancel();
            if (!(await flushPendingLearning())) return false;
            return update((latest) => latest, { requirePersistence: true });
          }}
        />
        {saveError && (
          <div className="save-error" role="alert">
            {saveError}
            <button onClick={() => void retrySave()}>重试保存</button>
            <button onClick={() => navigate("growth")}>前往导出备份</button>
          </div>
        )}
        <main id="main-content" className="page-content">
          <StudyPages
            page={page}
            progress={progress}
            profileId={profileId}
            scriptsApi={scriptsApi}
            suspended={foregroundBlocked}
            coach={coach}
            conversation={conversation}
            practice={practice}
            navigate={navigate}
            update={update}
            updateProgress={(change) =>
              update(change, { requirePersistence: true })
            }
            notify={setNotice}
            onManageProfiles={openProfiles}
            importBackup={(next) => update(next, { requirePersistence: true })}
          />
          {(page === "legacy" || page === "feed") && (
            <ExperienceHub
              key={page}
              discoveryOnly={page === "feed"}
              initialMode={page === "feed" ? "feed" : "home"}
              onPractice={(phraseId) => {
                const unitId = findPracticeForPhrase(phraseId);
                if (unitId) void practice.start(unitId, "quick");
              }}
              onHarbor={() => void harbor.show()}
              progress={progress}
              notify={setNotice}
              suspended={foregroundBlocked}
              onWatched={discovery.onWatched}
              onClipChange={discovery.onClipChange}
              onScenario={(id) => setSelectedActivity({ kind: "scenario", id })}
              onCourse={(id) => setSelectedActivity({ kind: "course", id })}
              onCollect={discovery.onCollect}
              onAnswer={answerActivity}
              onSpeak={(phrase) => {
                setSpeakingPhrase(phrase);
                navigate("speak");
              }}
              onPath={() => {
                setSelectedPathUnit(undefined);
                navigate("path");
              }}
              onDaily={() => void openDaily()}
              onStartGame={arcade.start}
              onDefense={defense.show}
              onEncounter={(id) => openEncounter(id)}
              onLegacy={startLegacy}
              onReview={() => navigate("review")}
            />
          )}
          {page === "daily" && (
            <DailyJourney
              progress={progress}
              notify={setNotice}
              suspended={foregroundBlocked}
              onStartGame={arcade.start}
              onDefense={defense.show}
              onEncounter={() => openEncounter()}
              onCourse={(id) => setSelectedActivity({ kind: "course", id })}
              onScenario={(id) => setSelectedActivity({ kind: "scenario", id })}
              onSpeakConfirmed={() =>
                update((latest) => confirmDailySpeaking(latest))
              }
              onMinutes={(minutes) =>
                update((latest) => setDailyMinutes(latest, minutes))
              }
              onReview={() => navigate("review")}
              onPath={() => {
                setSelectedPathUnit(progress.games.dailyPlan?.unitId);
                navigate("path");
              }}
              onWatch={() => navigate("feed")}
            />
          )}
          {(page === "path" || page === "growth" || page === "practice") && (
            <PracticeShortcuts
              due={due}
              navigate={navigate}
              onDaily={() => void openDaily()}
            />
          )}
          {page === "path" && (
            <LearningPath
              initialUnitId={selectedPathUnit}
              progress={progress}
              notify={setNotice}
              onCourse={(id) => setSelectedActivity({ kind: "course", id })}
              onScenario={(id) => setSelectedActivity({ kind: "scenario", id })}
              onReview={() => navigate("review")}
              suspended={foregroundBlocked}
            />
          )}
          {page === "map" && (
            <AdventureMap
              {...shared}
              onSelectUnit={(id) => {
                setSelectedPathUnit(id);
                navigate("path");
              }}
              onCourse={(id) => setSelectedActivity({ kind: "course", id })}
            />
          )}
          {page === "review" && (
            <Review
              {...shared}
              api={scriptsApi}
              suspended={foregroundBlocked}
              onReview={async (id, remembered) => {
                try {
                  return await update((latest) =>
                    reviewWord(latest, id, remembered),
                  );
                } catch (error) {
                  setNotice((error as Error).message);
                  return false;
                }
              }}
            />
          )}
          {page === "speak" && (
            <Speaking
              key={speakingPhrase?.id ?? "default"}
              initialPhrase={speakingPhrase}
              notify={setNotice}
            />
          )}
        </main>
      </div>
      {defense.open && (
        <DefenseGame
          state={progress.defense}
          adventure={progress.adventure}
          onEncounter={openEncounter}
          onGuideDismiss={adventure.dismissGuide}
          onAction={defense.action}
          onClose={defense.close}
          notify={setNotice}
          paused={defense.paused}
          onPauseChange={defense.setPaused}
          suspended={Boolean(
            selectedActivity ||
            lesson ||
            install ||
            profilesOpen ||
            arcade.mode ||
            saveError ||
            adventure.open ||
            harbor.open ||
            practice.open ||
            conversation.open ||
            coach.open ||
            updatePreparing,
          )}
          onUnit={(id) => {
            defense.close();
            setSelectedPathUnit(id);
            navigate("path");
          }}
        />
      )}
      {harbor.open && (
        <HarborChapter
          state={progress.harbor}
          onAction={harbor.action}
          onExit={harbor.close}
          notify={setNotice}
          suspended={Boolean(
            selectedActivity ||
            lesson ||
            install ||
            profilesOpen ||
            updatePreparing ||
            saveError ||
            practice.open ||
            conversation.open ||
            coach.open,
          )}
        />
      )}
      {coach.open && (
        <ExpressionSession
          onHome={() => navigate("today")}
          state={progress.coach}
          onAction={coach.action}
          onClose={coach.close}
          notify={setNotice}
          suspended={Boolean(
            selectedActivity ||
            lesson ||
            install ||
            profilesOpen ||
            updatePreparing ||
            harbor.open ||
            adventure.open ||
            defense.open ||
            arcade.mode ||
            practice.open ||
            conversation.open,
          )}
        />
      )}
      {conversation.open && (
        <ConversationSession
          onHome={() => navigate("today")}
          state={progress.conversation}
          profileId={profileId}
          onAction={conversation.action}
          onClose={conversation.close}
          notify={setNotice}
          suspended={Boolean(
            selectedActivity ||
            lesson ||
            install ||
            profilesOpen ||
            updatePreparing ||
            harbor.open ||
            adventure.open ||
            defense.open ||
            arcade.mode ||
            practice.open ||
            coach.open,
          )}
        />
      )}
      {practice.open && (
        <PracticeSession
          onHome={() => navigate("today")}
          state={progress.practice}
          onAction={practice.action}
          onExit={practice.close}
          notify={setNotice}
          profileId={profileId}
          onContinue={() => void practice.start(undefined, "full")}
          suspended={Boolean(
            selectedActivity ||
            lesson ||
            install ||
            profilesOpen ||
            updatePreparing ||
            harbor.open ||
            adventure.open ||
            defense.open ||
            arcade.mode ||
            conversation.open ||
            coach.open,
          )}
        />
      )}
      {adventure.open && (
        <EncounterPlayer
          progress={progress}
          onAction={adventure.action}
          onClose={adventure.close}
          notify={setNotice}
          context={adventure.context}
          reviewAttemptId={adventure.reviewAttemptId}
          suspended={Boolean(install || profilesOpen || updatePreparing)}
        />
      )}
      {arcade.mode && progress.games.sessions[arcade.mode] && (
        <GamePlayer
          mode={arcade.mode}
          progress={progress}
          notify={setNotice}
          suspended={Boolean(
            selectedActivity || lesson || install || profilesOpen,
          )}
          onAnswer={arcade.answer}
          onHint={arcade.hint}
          onRestart={arcade.restart}
          onClose={arcade.close}
          onReview={arcade.review}
          onUnit={(id) => {
            arcade.close();
            setSelectedPathUnit(id);
            navigate("path");
          }}
        />
      )}
      {lesson && (
        <LessonPlayer
          key={lesson.id}
          lesson={lesson}
          notify={setNotice}
          onClose={() => {
            setLesson(null);
            window.speechSynthesis?.cancel();
          }}
          onFinish={async (correct, total) => {
            try {
              const next = completeLesson(progress, lesson.id, correct, total);
              const saved = await update(next);
              return saved ? next.xp - progress.xp : null;
            } catch (error) {
              setNotice(
                error instanceof Error
                  ? error.message
                  : "课程状态已变化，请回到地图重试。",
              );
              setLesson(null);
              navigate("map");
              return null;
            }
          }}
        />
      )}
      {selectedActivity?.kind === "scenario" &&
        scenarios.find((item) => item.id === selectedActivity.id) && (
          <ScenarioPlayer
            scenario={
              scenarios.find((item) => item.id === selectedActivity.id)!
            }
            progress={progress}
            onClose={() => setSelectedActivity(null)}
            onAnswer={answerActivity}
            onRestart={resetActivity}
            notify={setNotice}
          />
        )}
      {selectedActivity?.kind === "course" &&
        microCourses.find((item) => item.id === selectedActivity.id) && (
          <MicroCoursePlayer
            course={
              microCourses.find((item) => item.id === selectedActivity.id)!
            }
            progress={progress}
            onClose={() => setSelectedActivity(null)}
            onAnswer={answerActivity}
            onRestart={resetActivity}
            onSlide={async (id, index) => {
              try {
                return await update((latest) => {
                  const before =
                    latest.experience.sessions[`course:${id}`]?.slide ?? 0;
                  const next = setCourseSlide(latest, id, index);
                  return index > before
                    ? recordDailyLearning(next, { kind: "course", id })
                    : next;
                });
              } catch (error) {
                setNotice((error as Error).message);
                return false;
              }
            }}
            notify={setNotice}
          />
        )}
      {profilesOpen && !onOpenAccount && (
        <ProfileManager
          currentId={profileId}
          profiles={directory.profiles}
          error={directory.error}
          onSelect={selectProfile}
          onCreate={addProfile}
          onClose={() => setProfilesOpen(false)}
        />
      )}
      {install && (
        <Install
          onClose={() => setInstall(false)}
          prompt={prompt}
          onInstalled={() => setPrompt(null)}
          notify={setNotice}
        />
      )}
      {notice && (
        <div className="toast" role="status">
          <Check size={19} />
          <span>{notice}</span>
          <button aria-label="关闭提示" onClick={() => setNotice(null)}>
            <X size={17} />
          </button>
        </div>
      )}
    </div>
  );
}
