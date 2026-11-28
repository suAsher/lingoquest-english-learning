import type { ReaderPassage } from "../types";
import { g, q, s } from "./shared";

type Authored = Omit<ReaderPassage, "checkSegments">;

export const connectedPassages: Authored[] = [
  {
    id: "store-outage",
    titleZh: "网店故障的那天",
    titleEn: "The Day Our Store Went Down",
    stage: "connected",
    sentences: [
      s(
        "Last Tuesday, | our online store stopped working | at around nine in the morning.",
        "上周二早上九点左右，我们的网店停止运行了。",
      ),
      s(
        "Customers could open the website, | but they could not pay for their orders.",
        "客户能打开网站，但无法为订单付款。",
      ),
      s(
        "Within minutes, | our support team received | dozens of angry messages.",
        "几分钟内，支持团队就收到了几十条愤怒的消息。",
      ),
      s(
        "My job was to keep customers informed | while the engineers looked for the cause.",
        "我的任务是在工程师排查原因期间，让客户随时了解情况。",
      ),
      s(
        "First, | I posted a short notice on our website | saying that we knew about the problem.",
        "首先，我在网站上发了简短通知，说明我们已经知道这个问题。",
      ),
      s(
        "Then I promised an update | every thirty minutes, | even if there was no new information.",
        "然后我承诺每三十分钟更新一次，即使没有新消息。",
      ),
      s(
        "This was important, | because silence often makes people | more worried than bad news.",
        "这一点很重要，因为沉默往往比坏消息更让人担心。",
      ),
      s(
        "By eleven o'clock, | the engineers had found the problem: | a payment service had expired.",
        "到十一点，工程师找到了问题：一个支付服务过期了。",
      ),
      s(
        "They renewed it, | tested the system, | and everything worked again by noon.",
        "他们续订了服务，测试了系统，中午前一切恢复正常。",
      ),
      s(
        "Afterwards, | I wrote to every customer | who had contacted us | and offered a small discount.",
        "之后，我给每位联系过我们的客户写信，并提供了小额折扣。",
      ),
      s(
        "Most of them | thanked us for being honest | about what had happened.",
        "大多数人感谢我们坦诚说明了发生的事。",
      ),
    ],
    glossary: [
      g("online store", "网店"),
      g("orders", "订单"),
      g("dozens of", "几十个"),
      g("keep customers informed", "让客户随时了解情况"),
      g("engineers", "工程师"),
      g("cause", "原因"),
      g("notice", "通知"),
      g("update", "进展更新"),
      g("silence", "沉默"),
      g("expired", "过期了"),
      g("renewed", "续订了"),
      g("discount", "折扣"),
      g("honest", "诚实的，坦诚的"),
    ],
    preview: ["keep customers informed", "notice", "expired", "honest"],
    questions: [
      q(
        "客户遇到了什么问题？",
        ["打不开网站", "不能付款", "收不到货"],
        1,
        "原文是 they could not pay for their orders。",
      ),
      q(
        "作者为什么坚持每三十分钟更新一次？",
        ["老板要求的", "沉默比坏消息更让人担心", "系统会自动发送"],
        1,
        "原文是 silence often makes people more worried than bad news。",
      ),
    ],
  },
  {
    id: "project-update",
    titleZh: "每周项目进展",
    titleEn: "A Weekly Project Update",
    stage: "connected",
    sentences: [
      s(
        "Every Friday, | I send a short project update | to our biggest customer.",
        "每周五，我给我们最大的客户发一份简短的项目进展。",
      ),
      s(
        "I have learned | that a good update answers three questions:",
        "我发现，一份好的进展汇报要回答三个问题：",
      ),
      s(
        "what we finished, | what we are working on now, | and what might cause a delay.",
        "完成了什么、正在做什么、什么可能导致延期。",
      ),
      s(
        "This week, | we finished testing the new login page, | and it is ready to launch.",
        "这周我们完成了新登录页的测试，可以上线了。",
      ),
      s(
        "We are now moving the old data | to the new system, | which will take about two weeks.",
        "我们正在把旧数据迁移到新系统，大约需要两周。",
      ),
      s(
        "There is one risk: | some of the old records | are missing email addresses.",
        "有一个风险：部分旧记录缺少邮箱地址。",
      ),
      s(
        "If we cannot fix them in time, | those users will need to reset their passwords.",
        "如果不能及时修复，这些用户需要重置密码。",
      ),
      s(
        "In my update, | I explained the risk clearly | and suggested two possible solutions.",
        "在汇报中，我清楚地说明了风险，并提出两种可行方案。",
      ),
      s(
        "I also asked the customer | to choose one by next Wednesday.",
        "我还请客户在下周三前选一个。",
      ),
      s(
        "Writing updates like this | used to take me an hour.",
        "以前写这样的汇报要花我一个小时。",
      ),
      s(
        "Now I can do it in twenty minutes, | because I follow the same simple structure.",
        "现在二十分钟就能写完，因为我遵循同样简单的结构。",
      ),
    ],
    glossary: [
      g("project update", "项目进展汇报"),
      g("delay", "延期"),
      g("testing", "测试"),
      g("launch", "上线，发布"),
      g("data", "数据"),
      g("risk", "风险"),
      g("records", "记录"),
      g("reset their passwords", "重置密码"),
      g("suggested", "建议，提出"),
      g("solutions", "解决方案"),
      g("used to", "过去常常"),
      g("structure", "结构"),
    ],
    preview: ["project update", "delay", "risk", "solutions"],
    questions: [
      q(
        "作者认为好的进展汇报要回答几个问题？",
        ["两个", "三个", "五个"],
        1,
        "原文是 a good update answers three questions。",
      ),
      q(
        "如果旧记录修不好，会怎样？",
        ["项目取消", "部分用户要重置密码", "登录页不能上线"],
        1,
        "原文是 those users will need to reset their passwords。",
      ),
    ],
  },
  {
    id: "year-of-english",
    titleZh: "学英语的这一年",
    titleEn: "My Year of Learning English",
    stage: "connected",
    sentences: [
      s(
        "A year ago, | I could read simple English, | but I was afraid to speak.",
        "一年前，我能读简单的英文，但不敢开口。",
      ),
      s(
        "In meetings, | I understood most of what people said, | but my answers came too slowly.",
        "开会时我能听懂大部分内容，但回答得太慢。",
      ),
      s(
        "So I made a plan | that I could follow | even on busy days.",
        "于是我制定了一个忙的时候也能坚持的计划。",
      ),
      s(
        "Every morning, | I read one short article aloud | for ten minutes.",
        "每天早上，我出声朗读一篇短文，读十分钟。",
      ),
      s(
        "At first, | I stopped at almost every long word, | and my voice sounded flat.",
        "一开始，我几乎每个长单词都会卡住，语调也很平。",
      ),
      s(
        "After a few weeks, | I started reading in small groups of words | instead of word by word.",
        "几周后，我开始按意群来读，而不是一个词一个词地读。",
      ),
      s(
        "This changed everything, | because English sentences began to sound natural to me.",
        "这改变了一切，因为英文句子开始让我觉得自然了。",
      ),
      s(
        "I also recorded myself | once a week | and compared it with the example audio.",
        "我还每周录一次自己的声音，和示范音对比。",
      ),
      s(
        "Listening to my own voice | was uncomfortable, | but it showed me exactly what to fix.",
        "听自己的声音很不舒服，但它让我清楚知道该改什么。",
      ),
      s(
        "Today, | I still make mistakes, | but I can join a discussion | without preparing every sentence.",
        "现在我仍会犯错，但不用提前准备每句话也能参与讨论。",
      ),
      s(
        "The biggest lesson for me | is that small daily practice | beats long weekend study.",
        "对我来说最大的收获是：每天少量练习胜过周末长时间学习。",
      ),
    ],
    glossary: [
      g("afraid", "害怕的"),
      g("understood", "听懂了，理解了"),
      g("made a plan", "制定了计划"),
      g("aloud", "出声地"),
      g("At first", "起初"),
      g("flat", "（语调）平淡的"),
      g("groups of words", "意群"),
      g("instead of", "而不是"),
      g("natural", "自然的"),
      g("recorded", "录音了"),
      g("uncomfortable", "不舒服的"),
      g("discussion", "讨论"),
      g("beats", "胜过"),
    ],
    preview: ["aloud", "groups of words", "recorded", "beats"],
    questions: [
      q(
        "作者每天早上做什么？",
        ["听播客", "出声朗读短文十分钟", "背单词"],
        1,
        "原文是 I read one short article aloud for ten minutes。",
      ),
      q(
        "作者认为最大的收获是什么？",
        [
          "周末集中学习最有效",
          "每天少量练习胜过周末长时间学习",
          "要准备好每句话再开口",
        ],
        1,
        "原文是 small daily practice beats long weekend study。",
      ),
    ],
  },
  {
    id: "choosing-a-job",
    titleZh: "两份工作怎么选",
    titleEn: "Choosing Between Two Jobs",
    stage: "connected",
    sentences: [
      s(
        "Last spring, | I had to choose between two job offers.",
        "去年春天，我必须在两份工作邀请之间做选择。",
      ),
      s(
        "The first was at a large company | with a high salary | and a famous name.",
        "第一份在一家大公司，薪水高，名气也大。",
      ),
      s(
        "The second was at a small start-up | that paid less | but offered more responsibility.",
        "第二份在一家小创业公司，薪水低一些，但责任更多。",
      ),
      s(
        "At first, | the choice seemed easy, | because the money was so different.",
        "一开始选择似乎很容易，因为薪水差得很多。",
      ),
      s(
        "However, | when I talked to people at both companies, | I noticed something important.",
        "然而，和两家公司的人交流后，我注意到一件重要的事。",
      ),
      s(
        "At the large company, | new employees spent their first year | mostly watching others work.",
        "在大公司，新员工第一年大多在看别人工作。",
      ),
      s(
        "At the start-up, | I would speak with customers | from my very first week.",
        "在创业公司，我从第一周就要和客户沟通。",
      ),
      s(
        "I wanted to improve my communication skills quickly, | so this mattered a lot to me.",
        "我想快速提高沟通能力，所以这一点对我很重要。",
      ),
      s(
        "I also asked myself | which job I would regret not taking | in five years.",
        "我还问自己：五年后，没选哪份工作会让我后悔。",
      ),
      s(
        "In the end, | I accepted the start-up offer.",
        "最后，我接受了创业公司的邀请。",
      ),
      s(
        "The first months were hard, | and I often felt out of my depth.",
        "头几个月很艰难，我常常觉得力不从心。",
      ),
      s(
        "But I learned fast, | and I have never regretted my decision.",
        "但我学得很快，也从没后悔过这个决定。",
      ),
    ],
    glossary: [
      g("job offers", "工作邀请，录用通知"),
      g("salary", "薪水"),
      g("start-up", "创业公司"),
      g("responsibility", "责任"),
      g("However", "然而"),
      g("noticed", "注意到"),
      g("employees", "员工"),
      g("communication skills", "沟通能力"),
      g("mattered", "很重要"),
      g("regret", "后悔"),
      g("accepted", "接受了"),
      g("out of my depth", "力不从心"),
      g("decision", "决定"),
    ],
    preview: ["job offers", "salary", "responsibility", "regret"],
    questions: [
      q(
        "作者最后选了哪份工作？",
        ["大公司", "创业公司", "都没选"],
        1,
        "原文是 I accepted the start-up offer。",
      ),
      q(
        "作者为什么更看重创业公司？",
        ["薪水更高", "能更早和客户沟通，提高沟通能力", "离家更近"],
        1,
        "原文提到 I would speak with customers from my very first week，以及想快速提高沟通能力。",
      ),
    ],
  },
];
