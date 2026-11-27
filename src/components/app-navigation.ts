import { ChartNoAxesCombined, Sun, Play, RotateCcw } from "lucide-react";
export const navigation = [
  { page: "today" as const, label: "今天", en: "Today", icon: Sun },
  { page: "feed" as const, label: "发现", en: "Discover", icon: Play },
  {
    page: "practice" as const,
    label: "复习",
    en: "Recall & respond",
    icon: RotateCcw,
  },
  {
    page: "growth" as const,
    label: "我的",
    en: "My progress",
    icon: ChartNoAxesCombined,
  },
];
