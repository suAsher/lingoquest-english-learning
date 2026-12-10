import { useEffect, useState } from "react";
import { LearningApp } from "../App";
import type { ApiCall } from "./api";
import { useGuestSignIn } from "./guest-entry";
import {
  getRememberedProfileId,
  PROFILE_SESSION_KEY,
} from "../learning/profiles";
export interface AccountLearningProps {
  profileId: string;
  onOpenAccount: () => void;
  scriptsApi?: ApiCall;
}
export default function AppRoot({
  account,
}: {
  account?: AccountLearningProps;
}) {
  return account ? (
    <LearningApp
      key={account.profileId}
      profileId={account.profileId}
      entryNotice={null}
      onChangeProfile={() => {}}
      onOpenAccount={account.onOpenAccount}
      scriptsApi={account.scriptsApi}
    />
  ) : (
    <GuestApp />
  );
}
function GuestApp() {
  const openSignIn = useGuestSignIn();
  const [selection, setSelection] = useState(() => ({
    id: getRememberedProfileId(),
    notice: null as string | null,
  }));
  useEffect(() => {
    try {
      sessionStorage.setItem(PROFILE_SESSION_KEY, selection.id);
    } catch {
      setSelection((current) => ({
        ...current,
        notice:
          "当前浏览器无法记住档案选择，刷新后可能回到其他档案；学习记录仍各自保存。",
      }));
    }
  }, [selection.id]);
  return (
    <LearningApp
      key={selection.id}
      profileId={selection.id}
      entryNotice={selection.notice}
      onChangeProfile={(id, notice) => setSelection({ id, notice })}
      onOpenSignIn={openSignIn ?? undefined}
    />
  );
}
