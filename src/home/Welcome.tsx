import { useState } from "react";
import { roles, startLevels, type Role } from "../study/roles";

/** Two questions, each answered with one tap; the second leads straight into practice. */
export default function Welcome({
  onStart,
  onSkip,
}: {
  onStart: (role: Role, from: number) => void;
  onSkip: () => void;
}) {
  const [role, setRole] = useState<Role | null>(null);
  return (
    <div className="lq-page lq-home home-welcome">
      <header className="lq-heading">
        <img src="/art/fox.png" alt="" width={72} height={72} />
        <span className="lq-eyebrow">第 {role ? 2 : 1} 步，共 2 步</span>
        <h1>{role ? "能看懂到哪一句？" : "你现在是哪一种？"}</h1>
        <p>
          {role
            ? "选看得懂的最难一句，从那里开始背词。选错也没关系，随时能调。"
            : "按你的情况安排内容。只存在这台设备，随时能换。"}
        </p>
      </header>
      <div className="home-choices">
        {role
          ? startLevels.map((level) => (
              <button
                key={level.id}
                type="button"
                lang={level.en ? "en" : undefined}
                onClick={() => onStart(role, level.from)}
              >
                {level.en || level.label}
              </button>
            ))
          : roles.map((item) => (
              <button key={item.id} type="button" onClick={() => setRole(item)}>
                <strong>{item.label}</strong>
                <span>{item.note}</span>
              </button>
            ))}
      </div>
      <button
        type="button"
        className="text-button"
        onClick={() => (role ? setRole(null) : onSkip())}
      >
        {role ? "返回上一步" : "先随便看看"}
      </button>
    </div>
  );
}
