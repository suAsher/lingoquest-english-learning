/**
 * The user agreement and privacy policy, written once and shown by the web app (static pages
 * built by scripts/build-legal.mjs) and the mini program (bundled into its core).
 * These texts have legal meaning: the owner reviews them; they are not legal advice.
 * `{contact}` is replaced with the operator's contact from the server settings.
 */
export interface LegalDocument {
  title: string;
  updated: string;
  sections: { heading: string; paragraphs: string[] }[];
}

export const PUBLIC_FEEDBACK_URL =
  "https://github.com/suAsher/lingoquest-english-learning/issues";

const UPDATED = "2026-12-26";
/** Learners confirm again whenever this changes, including a second change on one day. */
export const LEGAL_VERSION = `${UPDATED}.2`;

export const terms: LegalDocument = {
  title: "LingoQuest 用户协议",
  updated: UPDATED,
  sections: [
    {
      heading: "一、服务说明",
      paragraphs: [
        "LingoQuest（以下简称“本服务”）是由个人开发者运营的英语学习工具，包括网页版和微信小程序，提供核心词汇、剧集听力和分级朗读等练习。读音校验和 AI 口语对话在网页版提供，各端可用的功能以页面显示为准。",
        "你注册或登录（包括微信一键登录）即表示已阅读并同意本协议和《隐私政策》。不同意的，可以不登录，以游客身份在本机使用部分功能。",
      ],
    },
    {
      heading: "二、账号",
      paragraphs: [
        "你可以用账号名和密码注册，也可以在小程序里用微信一键登录。请妥善保管密码和找回码；因你泄露密码或找回码造成的损失由你自行承担。",
        "一个账号仅供本人使用，不得出借、转让或买卖。发现账号被他人使用时，请立即修改密码，并在“我的设备”里让陌生设备退出。",
        "你可以随时联系我们注销账号，注销后账号资料和学习记录会被删除，无法恢复。",
      ],
    },
    {
      heading: "三、使用规范",
      paragraphs: [
        "请合法使用本服务，不得利用本服务发布或传播违法、色情、暴力、侵权、骚扰他人等内容，不得尝试破坏、攻击或绕过本服务的安全与用量限制，不得用自动化手段大量调用本服务。",
        "违反上述规定的，我们可以视情况限制功能、暂停或注销账号。",
      ],
    },
    {
      heading: "四、AI 口语对话",
      paragraphs: [
        "AI 口语对话只在网页版提供，微信小程序不提供这项功能。",
        "AI 口语对话的回复和建议由人工智能模型自动生成，会标注“AI 生成”。它们仅供语言练习参考，可能不准确，不构成任何专业意见。",
        "请不要在对话中输入真实姓名、电话、证件号、密码、合同或公司内部信息等敏感内容。为控制成本和防止滥用，AI 对话有每日次数和总量限制。",
      ],
    },
    {
      heading: "五、内容与知识产权",
      paragraphs: [
        "本服务中的课程、故事、配音、界面和程序的权利归运营者或相应权利人所有，仅供你个人学习使用，未经许可不得复制、传播或用于商业用途。",
        "你在本服务中创作的内容（如个人讲稿、对话文字）归你所有；你授权我们为提供和改进服务在必要范围内存储和处理这些内容。",
      ],
    },
    {
      heading: "六、会员与付费",
      paragraphs: [
        "部分功能可能需要会员。付费方式、价格和权益以购买页面的说明为准。目前采用人工核款，核实到账后开通权益。",
      ],
    },
    {
      heading: "七、免责与变更",
      paragraphs: [
        "本服务尽力保持可用和数据安全，但可能因维护、网络、第三方服务（如模型服务、微信）等原因暂停或出错。学习效果因人而异，本服务不承诺任何考试成绩或等级。",
        "我们可能更新本协议，更新后会在本页面公布并更新日期；重大变更会在应用内提示。继续使用即表示接受更新后的协议。",
      ],
    },
    {
      heading: "八、联系我们",
      paragraphs: [
        "对本协议或服务有疑问，可以通过以下方式联系运营者：{contact}",
      ],
    },
  ],
};

export const privacy: LegalDocument = {
  title: "LingoQuest 隐私政策",
  updated: UPDATED,
  sections: [
    {
      heading: "一、我们收集哪些信息",
      paragraphs: [
        "账号信息：账号名、昵称、密码（只保存不可逆的加密结果）、找回码（只保存加密结果）；旧账号可能有邮箱。",
        "微信登录信息：你在小程序里用微信登录时，我们只获得微信为本小程序分配的用户标识（openid），用于识别同一个微信，无法据此知道你的微信号或手机号。我们不获取你的手机号。",
        "头像和昵称：仅在你主动选择微信头像、相册照片或填写昵称时收集，用于在“我的”页面显示。",
        "学习记录：背词、听力、朗读、答题等进度，用于安排复习并在网页版和小程序之间同步。未登录时，这些记录只保存在你的设备上。",
        "保留的回答：练习中写的英文默认不保存。你点“保留这次回答”后，这段文字和题目、日期只存在当前设备，不会上传到服务器，我们看不到。你可以在“我的成长”里逐条删除，也可以关闭保存。清除应用数据或更换设备后无法恢复。",
        "朗读录音：使用读音校验时，录音会发送到本服务的服务器进行识别和比对，识别后不保存录音。",
        "AI 对话内容：仅在你使用 AI 口语对话时收集，开放范围见《用户协议》第四条。你输入的文字会发送给模型服务（DeepSeek）生成回复。对话在服务器保存 30 天后自动删除。不使用这项功能，就不会产生这类数据。",
        "设备与安全信息：登录设备的类型标签（如“iPhone · Safari”“微信小程序”）和最近使用时间，用于“我的设备”和账号安全；为防止滥用，我们会在短时间内按网络地址统计请求次数，但不长期保存你的 IP 地址。",
      ],
    },
    {
      heading: "二、我们如何使用信息",
      paragraphs: [
        "仅用于：提供登录与同步、安排学习和复习、读音校验、AI 对话（仅在你使用时）、会员服务、客服与账号安全、防止滥用和保障服务稳定。我们不会出售你的个人信息，也不用于广告推送。",
      ],
    },
    {
      heading: "三、共享与第三方",
      paragraphs: [
        "微信：用于小程序登录（openid）。",
        "DeepSeek：仅在你使用 AI 口语对话时用于生成回复，只发送对话文字，不发送你的账号信息。",
        "阿里云：提供服务器和数据存储（中国大陆）。",
        "除法律法规要求外，我们不会向其他第三方提供你的个人信息。",
      ],
    },
    {
      heading: "四、存储与保护",
      paragraphs: [
        "数据存储在中国大陆的阿里云服务器，传输全程加密（HTTPS），备份经加密后保存。只有获授权的管理员可为提供服务查看已上传的学习记录，所有管理操作都会记录日志。",
        "账号资料和学习记录在账号存续期间保存；注销后立即删除，加密备份最长在 30 天内轮换清除。财务记录依法只保留金额和流水号。",
      ],
    },
    {
      heading: "五、你的权利",
      paragraphs: [
        "你可以查看和修改昵称、头像、账号名和密码，查看并退出登录设备，导出或删除本机学习记录，随时联系我们注销账号。",
        "本服务不面向 14 周岁以下的儿童；未成年人应在监护人同意和指导下使用。",
      ],
    },
    {
      heading: "六、更新与联系",
      paragraphs: [
        "本政策更新时会在本页面公布并更新日期，重大变更会在应用内提示。",
        "如对个人信息处理有疑问或要行使上述权利，请联系运营者：{contact}",
      ],
    },
  ],
};

export const legalDocuments = { terms, privacy };
