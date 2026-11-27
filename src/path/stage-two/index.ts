import type { LearningUnit } from "../types";
import { presentActionsUnit } from "./present-actions";
import { quantityUnit } from "./quantity";
import { pastEventsUnit } from "./past-events";
import { futurePlansUnit } from "./future-plans";
import { comparisonsUnit } from "./comparisons";
import { requestsAdviceUnit } from "./requests-advice";

export const stageTwoUnits = [
  presentActionsUnit,
  quantityUnit,
  pastEventsUnit,
  futurePlansUnit,
  comparisonsUnit,
  requestsAdviceUnit,
] satisfies LearningUnit[];
