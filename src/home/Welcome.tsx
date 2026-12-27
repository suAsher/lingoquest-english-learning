import { startLevels, type StartLevel } from "../study/start";

/** One question, one tap, and the first practice opens. */
export default function Welcome({
  onStart,
  onSkip,
}: {
  onStart: (level: StartLevel) => void;
  onSkip: () => void;
}) {
  return (
    <div className="lq-page lq-home home-welcome">
      <header className="lq-heading">
        <img src="/art/fox.png" alt="" width={72} height={72} />
        <h1>能看懂到哪一句？</h1>
        <p>
          选看得懂的最难一句，我们从那里开始。选错也没关系，随时能调，所有内容都能看。
        </p>
      </header>
      <div className="home-choices">
        {startLevels.map((level) => (
          <button
            key={level.id}
            type="button"
            lang={level.en ? "en" : undefined}
            onClick={() => onStart(level)}
          >
            {level.en || level.label}
          </button>
        ))}
      </div>
      <button type="button" className="text-button" onClick={onSkip}>
        先随便看看
      </button>
    </div>
  );
}
