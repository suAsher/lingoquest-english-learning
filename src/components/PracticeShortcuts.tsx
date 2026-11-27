import type { Page } from "./Dashboard";

export default function PracticeShortcuts({
  due,
  navigate,
  onDaily,
}: {
  due: number;
  navigate: (page: Page) => void;
  onDaily: () => void;
}) {
  return (
    <nav className="practice-shortcuts" aria-label="练习工具">
      <button className="text-button" onClick={() => navigate("path")}>
        分级课程
      </button>
      <button className="text-button" onClick={() => navigate("legacy")}>
        课程与游戏
      </button>
      <button className="text-button" onClick={() => navigate("review")}>
        记忆背包{due > 0 ? ` · ${due}待复习` : ""}
      </button>
      <button className="text-button" onClick={() => navigate("speak")}>
        口语角
      </button>
      <button className="text-button" onClick={() => navigate("map")}>
        冒险地图
      </button>
      <button className="text-button" onClick={onDaily}>
        今日路线
      </button>
    </nav>
  );
}
