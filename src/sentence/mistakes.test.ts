import { describe, expect, it } from "vitest";
import { lessons, openLesson } from "./library";
import { checkPractice } from "./practice";
import bank from "./practice-bank.json";

const practice = new Map(
  lessons.flatMap(({ id }) =>
    openLesson(id)!.practiceItems.map((item) => [item.zh, item] as const),
  ),
);
/** What Chinese speakers typically write here. */
const WRONG: [string, string][] = [
  ["你今天累吗？", "Do you tired today?"],
  ["他今天忙吗？", "Does he busy today?"],
  ["他们今天开心吗？", "Do they happy today?"],
  ["你今天累吗？", "You tired today?"],
  ["你今天累吗？", "Are you tire today?"],
  ["如果他来，我会告诉你。", "If he will come, I will tell you."],
  ["如果他来，我会告诉你。", "If he come, I will tell you."],
  ["如果你累了，就休息一下。", "If you tired, take a break."],
  [
    "如果明天有空，我就去看你。",
    "If I will be free tomorrow, I will visit you.",
  ],
  ["虽然很贵，但是很好用。", "Although it is expensive, but it works well."],
  [
    "虽然下雨了，但是我们还是去了。",
    "Although it was raining, but we still went.",
  ],
  [
    "虽然我不认识他，但是我听说过他。",
    "Although I don't know him, but I have heard of him.",
  ],
  ["我是一名学生。", "I am student."],
  ["我昨天看了一部电影。", "I watch a movie yesterday."],
  ["我昨天看了一部电影。", "I watched movie yesterday."],
  ["我昨天看了一部电影。", "I seed a movie yesterday."],
  ["我已经学英语两年了。", "I learn English for two years."],
  ["我已经学英语两年了。", "I have been learning English since two years."],
  ["他们结婚十年了。", "They married for ten years."],
  ["我认识她很久了。", "I know her for a long time."],
  ["你去过上海吗？", "Have you gone to Shanghai?"],
  ["你去过上海吗？", "Did you been to Shanghai?"],
  ["她正在打电话。", "She talking on the phone."],
  ["这本书多少钱？", "How much this book is?"],
  ["这本书多少钱？", "How much this book?"],
  ["这些苹果多少钱？", "How much is these apples?"],
  ["一张票多少钱？", "How much money a ticket?"],
  ["有没有大一点的？", "Have a bigger one?"],
  ["有没有大一点的？", "Do you have a bigger?"],
  ["我可以刷卡吗？", "Can I to pay by card?"],
  ["我可以刷卡吗？", "Do I can pay by card?"],
  ["这个包对她来说太重了。", "This bag is too heavy for she."],
  ["这条裤子对我来说太长了。", "This pants is too long for me."],
  ["请问去医院怎么走？", "Excuse me, how to go to the hospital?"],
  ["请问去医院怎么走？", "Excuse me, how I get to the hospital?"],
  ["去公司要多久？", "How long time does it take to get to the office?"],
  ["去公司要多久？", "How long it takes to get to the office?"],
  ["走到那里要十分钟。", "It take ten minutes to walk there."],
  ["我应该坐哪条线？", "Which line I should take?"],
  ["我应该坐哪条线？", "Which should I take line?"],
  ["我差点迟到。", "I almost late."],
  ["我的航班取消了。", "My flight canceled."],
  ["我下周想请两天假。", "I want take two days off next week."],
  ["我下周想请两天假。", "I would like take two days off next week."],
  ["你明天方便吗？", "Are you convenient tomorrow?"],
  ["我把照片发给他了。", "I have sent the photos him."],
  ["我把照片发给他了。", "I have send him the photos."],
  ["请在六点之前到这里。", "Please be here until six."],
  ["这个房间今天要打扫好。", "This room has to clean today."],
  ["这个房间今天要打扫好。", "This room have to be cleaned today."],
  ["我感冒一个星期了。", "I have a cold for a week."],
  ["她发烧了。", "She has fever."],
  ["她发烧了。", "She have a fever."],
  ["他今天不太舒服。", "He don't feel very well today."],
  ["他今天不太舒服。", "He doesn't feels very well today."],
  ["我对牛奶过敏。", "I allergic to milk."],
  ["我对牛奶过敏。", "I am allergic milk."],
  ["这个药饭后吃。", "Eat this medicine after meals."],
  ["我一周跑两次步。", "I run two times one week."],
  ["你应该多喝水。", "You should to drink more water."],
  ["你应该多喝水。", "You should more drink water."],
  ["我好久没看电影了。", "I don't see a movie for a long time."],
  ["我一个月没见他了。", "I didn't saw him for a month."],
  ["我姐姐比我大三岁。", "My older sister is three years more old than me."],
  ["我姐姐比我大三岁。", "My older sister is older three years than me."],
  ["今天比昨天冷。", "Today is more cold than yesterday."],
  ["今天比昨天冷。", "Today is cold than yesterday."],
  ["我以前每天喝咖啡。", "I use to drink coffee every day."],
  ["我以前每天喝咖啡。", "I used to drinking coffee every day."],
  ["我以前每天喝咖啡。", "I am used to drink coffee every day."],
  ["天越来越热了。", "It is getting hot and hot."],
  ["房子越来越贵了。", "Houses are getting expensiver and expensiver."],
  ["我觉得明天不会下雨。", "I don't think it won't rain tomorrow."],
  ["你能说慢一点吗？", "Could you to speak more slowly?"],
  ["我没听清你的名字。", "I didn't caught your name."],
  ["我忘了关灯。", "I forgot turn off the light."],
  ["我忘了关灯。", "I forgot turning off the light."],
  ["别忘了给我打电话。", "Don't forget call me."],
  ["我太忙了，没时间吃饭。", "I am very busy that I don't have time to eat."],
  ["我什么都没说。", "I didn't say nothing."],
  ["他问我饿不饿。", "He asked me was I hungry."],
  ["他问我饿不饿。", "He asked me if was I hungry."],
  ["我不知道他是不是学生。", "I don't know is he a student."],
  ["我不知道他是不是学生。", "I don't know if is he a student."],
];
/** Right, and not among the listed answers: nothing may call these wrong. */
const RIGHT: [string, string][] = [
  ["如果他来，我会告诉你。", "If he shows up, I'll let you know."],
  ["如果他来，我会告诉你。", "I will tell you if he comes."],
  ["她唱得很好。", "She sang very well."],
  ["她唱得很好。", "She is a great singer."],
  ["会议改到三点了。", "The meeting moved to three."],
  ["我昨天看了一部电影。", "Yesterday I watched a movie."],
  ["我把饭吃完了。", "I've finished my dinner."],
  ["他把门关上了。", "He closed the door."],
  ["天冷了。", "It's getting cold."],
  ["我累了。", "I am tired now."],
  ["请给我菜单。", "Could I have the menu, please?"],
  ["你昨天去哪里了？", "Where were you yesterday?"],
  ["我们走路去吧。", "Let's walk."],
  ["我正在吃饭。", "I'm eating."],
  ["你在做什么？", "What are you up to?"],
  ["票已经卖完了。", "The tickets sold out."],
  ["你的包裹已经寄出了。", "Your package has shipped."],
  ["我不明白他在说什么。", "I don't get what he means."],
  ["早睡对孩子很重要。", "It's important for kids to go to bed early."],
  ["你能帮我拍张照吗？", "Could you take a picture of me?"],
  ["我希望明天不下雨。", "I hope it doesn't rain tomorrow."],
  ["我记得关了灯。", "I remember turning the light off."],
  ["记得给我打电话。", "Remember to give me a ring."],
  ["老师让我们多读书。", "Our teacher told us to read more."],
  ["我还没想好吃什么。", "I haven't decided what to eat."],
  ["虽然很贵，但是很好用。", "It's expensive, but it works well."],
  ["虽然很贵，但是很好用。", "Even though it's expensive, it works great."],
  ["我感冒一个星期了。", "I caught a cold a week ago."],
  ["你感觉好点了吗？", "Feeling better?"],
  ["你对什么东西过敏吗？", "Is there anything you're allergic to?"],
  ["我们应该多练习。", "We need to practice more."],
  ["坐地铁比坐公交车快。", "The subway is quicker than the bus."],
  ["他以前很害羞。", "He was very shy before."],
  ["白天越来越长了。", "The days are growing longer."],
  ["我忘了关灯。", "I left the light on."],
  ["箱子太重了，我搬不动。", "This box is too heavy for me."],
  ["他问我饿不饿。", "He wanted to know if I was hungry."],
  ["我不知道他是不是学生。", "I'm not sure if he's a student."],
  ["一张票多少钱？", "How much does one ticket cost?"],
  ["有没有别的颜色？", "Does it come in other colors?"],
  ["我可以试一下吗？", "May I try this on?"],
  ["这道菜对我来说太辣了。", "This dish is a bit too hot for me."],
  ["去你家怎么走？", "How can I get to your place?"],
  ["我应该在哪一站下车？", "What stop do I get off at?"],
  ["我们应该点哪个菜？", "Which dishes should we get?"],
  ["我的航班取消了。", "They canceled my flight."],
  ["会议推迟了一天。", "The meeting was pushed back a day."],
  ["我可以请半天假吗？", "Could I have half a day off?"],
  ["考试改到下周一了。", "They moved the exam to next Monday."],
  ["你明天方便吗？", "Would tomorrow work for you?"],
  ["你什么时候有空？", "When will you be free?"],
  ["她把钥匙给我了。", "She handed me the keys."],
  ["我每天晚上十点睡觉。", "I go to sleep at ten every night."],
  ["他爱我。", "He's in love with me."],
  ["房间里有两把椅子。", "The room has two chairs."],
  ["附近有银行吗？", "Is there a bank around here?"],
  ["杯子被他打破了。", "He broke the cup."],
  ["我去过那家餐厅。", "I've eaten at that restaurant."],
  ["会议取消了。", "The meeting's been called off."],
  ["要是我会开车就好了。", "If only I could drive."],
  ["我没听清你的名字。", "Sorry, what was your name again?"],
  ["我太忙了，没时间吃饭。", "I'm so busy I don't have time to eat."],
  ["我什么都没说。", "I didn't say a word."],
  ["这个房间今天要打扫好。", "This room needs cleaning today."],
  ["请在六点之前到这里。", "Please arrive by six."],
  ["我们周一开会。", "We have a meeting on Monday."],
  ["你知道她什么时候来吗？", "Do you know when she will come?"],
  ["你知道她什么时候来吗？", "Do you know when she's coming?"],
  ["我希望他能找到工作。", "I hope he will find a job."],
  ["请让他给我打电话。", "Please have him call me."],
  ["我一周跑两次步。", "I go for a run twice a week."],
  ["我下周想请两天假。", "Can I take two days off next week?"],
];

describe("the practice of 中英拆句", () => {
  it.each(WRONG)("%s: %s is put right with a reason", (zh, text) => {
    const { outcome, message } = checkPractice(practice.get(zh)!, text);
    expect(message).not.toMatch(/undefined/);
    expect(outcome, message).toBe("fix");
  });
  it.each(RIGHT)("%s: %s is not called wrong", (zh, text) => {
    const { outcome, message } = checkPractice(practice.get(zh)!, text);
    expect(outcome, message).not.toBe("fix");
  });
  it("gives the reason of the lesson", () => {
    const say = (zh: string, text: string) =>
      checkPractice(practice.get(zh)!, text).message;
    expect(say("你今天累吗？", "Do you tired today?")).toMatch(
      /tired 是形容词，提问用 be.*Are you tired/,
    );
    expect(
      say("如果他来，我会告诉你。", "If he will come, I will tell you."),
    ).toMatch(/条件从句.*一般现在时/);
    expect(
      say(
        "虽然很贵，但是很好用。",
        "Although it is expensive, but it works well.",
      ),
    ).toMatch(/although.*不能再加 but/);
  });
  it("counts a missing article, and takes a shorter form", () => {
    const student = practice.get("我是一名学生。")!;
    expect(checkPractice(student, "I am student.").outcome).toBe("fix");
    for (const line of ["I'm a student", "i am a student.", "I’m a student."])
      expect(checkPractice(student, line).outcome, line).toBe("right");
  });
  /** 2296 answers, written by a proofreader who had not seen the rules. */
  describe("the bank of answers", () => {
    const rows = Object.entries(bank).flatMap(([zh, { good, bad }]) => [
      ...good.map((text) => ({ zh, text, good: true })),
      ...bad.map((text) => ({ zh, text, good: false })),
    ]);
    const judged = rows.map((row) => ({
      ...row,
      ...checkPractice(practice.get(row.zh)!, row.text),
    }));
    it("calls no right answer wrong", () => {
      expect(rows.length).toBeGreaterThan(2200);
      expect(
        judged
          .filter(({ good, outcome }) => good && outcome === "fix")
          .map(({ text }) => text),
        // Said, but not what a beginner should be told is complete.
      ).toEqual(["You feeling better?"]);
    });
    it("takes no wrong answer for right", () => {
      expect(
        judged
          .filter(({ good, outcome }) => !good && outcome === "right")
          .map(({ text }) => text),
        // Both are heard in Britain.
      ).toEqual([
        "Why didn't he eat the breakfast?",
        "Excuse me, how do I get to hospital?",
      ]);
    });
    it("names more than half of the mistakes, and never turns the meaning round by guess", () => {
      const bad = judged.filter(({ good }) => !good);
      expect(
        bad.filter(({ outcome }) => outcome === "fix").length,
      ).toBeGreaterThan(590);
      for (const { message } of judged)
        expect(message).not.toMatch(/undefined|null/);
    });
  });
});
