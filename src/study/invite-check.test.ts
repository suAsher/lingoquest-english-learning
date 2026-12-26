import { describe, expect, it } from "vitest";
import { checkInvite } from "./invite-check";

const mia = { to: "Mia", day: "thursday" };
const read = (text: string) => {
  const { verdict, miss } = checkInvite(mia, text);
  return [verdict, ...miss].join(" ");
};

describe("the eight sample answers of the requirements", () => {
  it.each([
    ["Could you join the call on Thursday?", "pass"],
    ["Would you be able to join Thursday’s conference call?", "pass"],
    ["Could you ask Tom to join the call on Thursday?", "conflict who"],
    ["Could you cancel Thursday’s call?", "conflict action"],
    ["Could you join the call on Tuesday?", "conflict day"],
    ["I was wondering if you could", "incomplete action event day"],
    ["Are you free to dial in this Thursday?", "unsure"],
  ])("%s", (text, expected) => expect(read(text)).toBe(expected));

  it("asks who should join when the request is passed on", () => {
    expect(
      checkInvite(mia, "Could you ask Tom to join the call on Thursday?")
        .message,
    ).toContain("谁本人参加");
  });
});

describe("invitations that say everything", () => {
  it.each([
    "could you join the call on thursday",
    "I was wondering if you could join the call on Thursday.",
    "I'm wondering whether you'd be able to join our conference call on Thursday.",
    "Hi Mia, could you please join the conference call on Thursday? Thanks!",
    "Hi Mia,\nWould you like to attend the team call this Thursday?",
    "Would you mind joining the phone meeting on Thursday afternoon?",
    "I'd appreciate it if you could join Thursday's call.",
    "It would be great if you could join us on Thursday for a conference call.",
    "On Thursday, could you join the conference call?",
    "Please join the conference call on Thursday.",
    "I'd like to invite you to a conference call on Thursday.",
    "I'd like to invite you to join our call on Thursday.",
    "Mia, are you available to join the call on Thursday at 3 p.m.?",
    "Can you dial into the conference call on Thurs?",
    "There is a conference call on Thursday. Could you join us?",
    "We have a call on Thursday. Would you be able to attend?",
    "Could you join the call on Thursday? We will talk about the budget.",
    "Could you join the call with Tom on Thursday?",
    "Could you come to the Thursday call please?",
    "Do you think you could make it to the call on Thursday?",
    "Could you join the conference call on Thursday if you are free?",
    "Could you join the call on Thursday to discuss the new design?",
    "Could you join the call we are having on Thursday?",
    "Could you join the call on Thursday, Mia?",
    "Hi Mia, I hope you're doing well. I was wondering if you could join our conference call on Thursday. Let me know if that works. Thanks!",
    "Hi Mia. We're having a conference call on Thursday. Would you like to join?",
    "Hello Mia, may I invite you to our conference call on Thursday?",
    "Could you join the conference call on Thursday at 10:30?",
  ])("%s", (text) => expect(read(text)).toBe("pass"));
});

describe("clear conflicts and gaps", () => {
  it.each([
    ["Could Tom join the call on Thursday?", "conflict who"],
    ["Could I join the call on Thursday?", "conflict who"],
    ["Could your manager join the call on Thursday?", "conflict who"],
    ["Hi Tom, could you join the call on Thursday?", "conflict who"],
    ["Could you invite Tom to join the call on Thursday?", "conflict who"],
    ["Could you ask Tom to join the call on Tuesday?", "conflict who day"],
    ["Please do not join the call on Thursday.", "conflict action"],
    ["Could you not join the call on Thursday?", "conflict action"],
    ["Could you please skip the call on Thursday?", "conflict action"],
    ["Would you be able to move the call on Thursday?", "conflict action"],
    ["Could you host the call on Thursday?", "conflict action"],
    ["Could you cancel Tuesday's call?", "conflict action day"],
    ["Could you join the conference call?", "incomplete day"],
    ["Join the call on Thursday.", "incomplete polite"],
    ["You must join the call on Thursday.", "incomplete polite"],
    ["Could you join us on Thursday?", "incomplete event"],
    ["Could you join the", "incomplete action event day"],
    ["Hello", "incomplete action event day"],
  ])("%s", (text, expected) => expect(read(text)).toBe(expected));
});

describe("answers it must not judge", () => {
  it.each([
    "Mia Thursday call join please ok",
    "Could you join the meeting on Thursday?",
    "Could you join the video call on Thursday?",
    "Are you free for the call on Thursday?",
    "Could you call me on Thursday?",
    "Could you join the call to discuss the Thursday report?",
    "Could you join the call before Thursday?",
    "Could you join the call next Thursday?",
    "Could you join the call every Thursday?",
    "Could you join the call on Thursday instead of Tom?",
    "Could you join the call on Thursday or Friday?",
    "The call moved from Tuesday to Thursday. Could you join?",
    "Could you join the call on Thursday? Actually, please ignore this.",
    "Could you join the call on Thursday? Tom will cancel it.",
    "Can't you join the call on Thursday?",
    "Could you join the call on Thurday?",
    "I will join the call on Thursday.",
    "Thank you for joining the call on Thursday.",
    "Did you join the call on Thursday?",
    "Could you and Tom join the call on Thursday?",
    "Could you join the team before the call on Thursday?",
    "Could you join the call on Thursday so I can leave?",
    "Could you join the call on Thursday and cancel it?",
    "Could you make the call on Thursday?",
    "Could you join Tuesday's call on Thursday?",
    "Could you join the call on Thursday? I mean Friday.",
    "Could you join the call on Thursday, please don't",
    "Could you join the call for Tom on Thursday",
    "I would like to join the call on Thursday",
    "If you could join the call on Thursday",
    "Could you join the call on Thursday, Tom?",
    "Could you join the call on Thursday if Tom is ill?",
    "Could you join the call on Thursday to tell them it is cancelled?",
    "你能参加周四的电话会议吗",
  ])("%s", (text) => {
    expect(["unsure", "incomplete", "conflict"]).toContain(
      checkInvite(mia, text).verdict,
    );
    expect(checkInvite(mia, text).verdict).not.toBe("pass");
  });

  it("points at a misspelled day rather than calling it missing", () => {
    expect(
      checkInvite(mia, "Could you join the call on Thurday?").message,
    ).toContain("拼错");
  });
});
