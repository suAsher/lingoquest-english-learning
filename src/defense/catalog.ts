import { learningUnits } from "../path";
import type { CommandId, Difficulty, HeroKind } from "./types";

export const defenseCaptains: {
  id: HeroKind;
  name: string;
  english: string;
  description: string;
}[] = [
  {
    id: "ranger",
    name: "风羽队长",
    english: "Wind Captain",
    description: "开局多40金币；游侠伤害提高8%。先铺场，再合成主力。",
  },
  {
    id: "mage",
    name: "焰星队长",
    english: "Ember Captain",
    description: "法师伤害提高8%，基础范围半径增加50。用范围火力应对敌群。",
  },
  {
    id: "frost",
    name: "霜铃队长",
    english: "Frost Captain",
    description: "城门生命增加15；英雄与指令的减速持续时间增加2拍。",
  },
];
export const defenseDifficulties: {
  id: Difficulty;
  title: string;
  description: string;
}[] = [
  {
    id: "story",
    title: "故事",
    description: "先认识关卡与生活任务；按顺序解锁星岛。",
  },
  {
    id: "veteran",
    title: "进阶",
    description: "该关故事通关后开启。敌人生命提高35%，移动速度提高6%。",
  },
  {
    id: "elite",
    title: "精英",
    description: "该关进阶通关后开启。敌人生命提高70%，移动速度提高12%。",
  },
];
export function getStageRule(stage: number, difficulty: Difficulty = "story") {
  const rules =
    stage === 1
      ? {
          title: "晨光试炼",
          description: "普通敌群为主，练习铺场、合成和指令。",
        }
      : stage % 3 === 2
        ? {
            title: "疾风增援",
            description: "每批第一名敌人是疾行怪；全体敌人移动更快15%。",
          }
        : stage % 3 === 0
          ? {
              title: "密集波次",
              description: "第3波起每批两名敌人同时抵达，范围攻击更有价值。",
            }
          : {
              title: "重甲防线",
              description: "每四名敌人中有一名重甲怪；魔法与穿甲可突破护甲。",
            };
  const boss =
    stage % 3 === 1
      ? "首领每4秒向前冲刺。"
      : stage % 3 === 2
        ? "首领每4秒展开约1.5秒护壳，受到伤害降低30%。"
        : "首领每4秒恢复少量生命，集中火力更有效。";
  return {
    ...rules,
    description: `${rules.description} ${boss}${difficulty === "story" ? "" : ` 当前为${difficulty === "veteran" ? "进阶" : "精英"}强度。`}`,
  };
}

const maps = [
  [
    "晨光草原",
    "Morning Meadow",
    "守住第一座灯塔，认识四条基本指令。",
    "meadow",
    0,
  ],
  [
    "风铃峡谷",
    "Windbell Valley",
    "快步怪来袭，把减速与火力放在一起。",
    "meadow",
    2,
  ],
  ["潮汐海岸", "Tidal Shore", "重甲需要魔法；在三路之间调动英雄。", "reef", 4],
  ["珊瑚港湾", "Coral Harbor", "敌群更加密集，尝试范围攻击与连锁。", "reef", 6],
  [
    "暮色遗迹",
    "Twilight Ruins",
    "强化你的流派，留好能量应对精英。",
    "ruins",
    9,
  ],
  ["回声高塔", "Echo Tower", "速度与护甲交错出现，守住你的节奏。", "ruins", 13],
  ["极光冰原", "Aurora Fields", "用合成和遗物让每个空位发挥作用。", "ice", 17],
  [
    "星海之门",
    "Starlit Gate",
    "五波最终守卫战，组合你的招牌阵容。",
    "space",
    23,
  ],
] as const;
export const defenseStages = maps.map(
  ([title, english, description, biome, unit], index) => ({
    id: index + 1,
    title,
    english,
    description,
    biome,
    unitId: learningUnits[unit].id,
  }),
);
export const defenseHeroes: Record<
  HeroKind,
  { name: string; english: string; description: string; color: string }
> = {
  ranger: {
    name: "风羽游侠",
    english: "Ranger",
    description: "快速单体射击；对重甲伤害降低。",
    color: "#75e6a4",
  },
  mage: {
    name: "焰星法师",
    english: "Mage",
    description: "火球造成范围魔法伤害；擅长清理密集敌群。",
    color: "#ffb470",
  },
  frost: {
    name: "霜铃守卫",
    english: "Frost",
    description: "寒冰魔法减慢敌人，为队伍争取输出时间。",
    color: "#91dcff",
  },
};
export const defenseRelics = [
  {
    id: "rapid",
    name: "疾风弓弦",
    english: "Swift String",
    description: "游侠攻击间隔减少1拍（每拍0.5秒）。",
    branch: "rapid",
    maxStacks: 1,
  },
  {
    id: "echo",
    name: "回声箭袋",
    english: "Echo Quiver",
    description: "游侠对同路另一名敌人追加一支65%伤害的箭。",
    branch: "rapid",
    maxStacks: 1,
  },
  {
    id: "piercing",
    name: "穿甲箭头",
    english: "Piercing Tip",
    description: "游侠无视护甲，伤害额外提高20%。",
    branch: "rapid",
    maxStacks: 1,
  },
  {
    id: "ember",
    name: "余烬火种",
    english: "Ember Seed",
    description: "法师火球留下4拍灼烧，每拍造成5点魔法伤害。",
    branch: "ember",
    maxStacks: 1,
  },
  {
    id: "wildfire",
    name: "燎原之心",
    english: "Wildfire Heart",
    description: "法师范围半径从120扩大至230，火球伤害提高25%。",
    branch: "ember",
    maxStacks: 1,
  },
  {
    id: "overload",
    name: "奥术透镜",
    english: "Arcane Lens",
    description: "法师攻击间隔减少1拍，战术攻击伤害提高30%。",
    branch: "ember",
    maxStacks: 1,
  },
  {
    id: "deep-freeze",
    name: "永冬水晶",
    english: "Deep Freeze",
    description: "寒冰减速从40%提高到65%，持续时间增加2拍。",
    branch: "frost",
    maxStacks: 1,
  },
  {
    id: "shatter",
    name: "碎冰徽记",
    english: "Shatter Mark",
    description: "所有英雄攻击减速中的敌人时，伤害提高40%。",
    branch: "frost",
    maxStacks: 1,
  },
  {
    id: "storm",
    name: "雷霜共鸣",
    english: "Frost Storm",
    description: "霜铃命中减速敌人时，额外电击同路全部敌人8点。",
    branch: "frost",
    maxStacks: 1,
  },
  {
    id: "bounty",
    name: "丰收罗盘",
    english: "Bounty Compass",
    description: "每击败一只敌人额外获得4金币。",
    branch: "supply",
    maxStacks: 1,
  },
  {
    id: "bulwark",
    name: "灯塔护符",
    english: "Beacon Charm",
    description: "立刻修复20生命，并永久增加本局城门生命上限20。",
    branch: "supply",
    maxStacks: 2,
  },
  {
    id: "battery",
    name: "星能电池",
    english: "Star Battery",
    description: "每波额外恢复2能量；战术指令能量消耗降低1。",
    branch: "supply",
    maxStacks: 1,
  },
];
const phrases = [
  ["Attack!", "Slow them down!", "Heal!", "Send help!"],
  ["Attack the front!", "Slow them down!", "Repair the gate!", "Send backup!"],
  [
    "Hit the strongest foe!",
    "Slow the front line!",
    "Keep the gate safe!",
    "Bring more supplies!",
  ],
  [
    "Focus on the boss!",
    "Hold them back!",
    "We need to repair the gate.",
    "Could you send more supplies?",
  ],
];
export function getCommandCards(stage: number): {
  id: CommandId;
  english: string;
  meaning: string;
  description: string;
  cost: number;
}[] {
  const words = phrases[Math.min(3, Math.max(0, Math.floor((stage - 1) / 2)))];
  return [
    {
      id: "strike",
      english: words[0],
      meaning: "集中攻击",
      description:
        stage >= 7
          ? "优先攻击Boss（未出现时攻击最前敌人）及同路邻近敌人。"
          : stage >= 5
            ? "对当前生命最高的敌人及同路邻近敌人造成魔法伤害。"
            : "对最靠近城门的敌人及同路邻近敌人造成魔法伤害。",
      cost: 3,
    },
    {
      id: "freeze",
      english: words[1],
      meaning: "减缓前线",
      description: "让全场敌人短暂减速，并造成少量魔法伤害。",
      cost: 3,
    },
    {
      id: "repair",
      english: words[2],
      meaning: "修复城门",
      description: "恢复城门25点生命，不超过当前上限。",
      cost: 3,
    },
    {
      id: "supply",
      english: words[3],
      meaning: "请求补给",
      description: "获得40金币，用来召唤更多英雄。",
      cost: 3,
    },
  ];
}
