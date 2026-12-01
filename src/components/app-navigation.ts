import {
  BookA,
  BookOpen,
  ChartNoAxesCombined,
  Headphones,
  Sun,
} from "lucide-react";

/** The main line: today's plan, then words, listening and reading. Older practice lives under "今天 → 更多练习". */
export const navigation = [
  { page: "today" as const, label: "今天", en: "Today", icon: Sun },
  { page: "vocab" as const, label: "词汇", en: "Words", icon: BookA },
  { page: "listen" as const, label: "听力", en: "Listening", icon: Headphones },
  { page: "reader" as const, label: "朗读", en: "Reading", icon: BookOpen },
  {
    page: "growth" as const,
    label: "我的",
    en: "My progress",
    icon: ChartNoAxesCombined,
  },
];
