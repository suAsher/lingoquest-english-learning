/** What a learner can send from "问题和建议", shared by the web app, the mini program and the admin console. */
export const FEEDBACK_KINDS = [
  { id: "bug", label: "出错了", hint: "在哪一步、点了什么、看到什么" },
  { id: "content", label: "内容有误", hint: "哪个词、哪道题，哪里不对" },
  { id: "idea", label: "想要新功能", hint: "想做什么，现在哪里不方便" },
  { id: "other", label: "其他", hint: "想说的都可以写" },
] as const;
export const FEEDBACK_STATUSES = [
  { id: "new", label: "待处理" },
  { id: "doing", label: "处理中" },
  { id: "done", label: "已解决" },
  { id: "later", label: "暂不做" },
] as const;
export const FEEDBACK_MAX = 500;
/** Said next to every form, so nothing is attached without the learner knowing. */
export const FEEDBACK_NOTICE =
  "只有你和管理员能看到。会附上应用版本、手机或浏览器型号，方便查问题。请不要写密码、找回码和证件号。";
/** Sent when someone reports a question without adding any words. */
export const FEEDBACK_NO_WORDS = "这题有问题（没有补充说明）";

export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]["id"];
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number]["id"];
export interface FeedbackItem {
  id: string;
  kind: FeedbackKind;
  text: string;
  /** The page or question it was sent from; empty when written from the form. */
  where: string;
  status: FeedbackStatus;
  reply: string;
  unread: boolean;
  createdAt: string;
  updatedAt: string;
}

const labelOf = (list: readonly { id: string; label: string }[], id: string) =>
  list.find((item) => item.id === id)?.label ?? id;
export const feedbackKind = (id: string) => labelOf(FEEDBACK_KINDS, id);
export const feedbackStatus = (id: string) => labelOf(FEEDBACK_STATUSES, id);
