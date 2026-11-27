export type CurriculumStageId = "foundation" | "sentences" | "connected";

export interface CurriculumStage {
  id: CurriculumStageId;
  title: string;
  description: string;
  focus: string[];
  fromDay: number;
  toDay: number;
  checkpointId: string;
}

/** Content stages describe the material, not certified levels of the learner. */
export const curriculumStages: CurriculumStage[] = [
  {
    id: "foundation",
    title: "入门开口",
    description: "从介绍自己和表达需要开始，听懂问题，用简单完整句回应。",
    focus: ["身份与日常", "需求与安排", "简单经历与理由"],
    fromDay: 1,
    toDay: 14,
    checkpointId: "checkpoint-foundation",
  },
  {
    id: "sentences",
    title: "句子进阶",
    description: "分清正在发生、过去经历和未来安排，把时态和比较用进新场景。",
    focus: ["现在、过去与将来", "数量与比较", "请求与建议"],
    fromDay: 15,
    toDay: 20,
    checkpointId: "checkpoint-sentences",
  },
  {
    id: "connected",
    title: "连贯沟通",
    description: "用事件背景、条件和补充信息组织短文，把观点连成一段完整表达。",
    focus: ["经历与事件背景", "条件与转述", "连贯叙述与观点"],
    fromDay: 21,
    toDay: 26,
    checkpointId: "checkpoint-connected",
  },
];
