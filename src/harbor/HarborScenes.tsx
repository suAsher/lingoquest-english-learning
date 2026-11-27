import { useState } from "react";
import {
  ArrowRight,
  Package,
  ShieldCheck,
  Flame,
  Snowflake,
  Split,
  Volume2,
} from "lucide-react";
import type { HarborAction, HarborRun } from "./types";
import {
  requestLine,
  orderExample,
  answerExample,
  harborEquipment,
} from "./content";
import { HeroArt } from "../defense/DefenseArt";
import { speak } from "../components/ui";
import SpeakingRecorder from "../components/SpeakingRecorder";
interface Props {
  run: HarborRun;
  busy: boolean;
  support: boolean;
  onAction: (a: HarborAction) => Promise<boolean>;
  notify: (s: string) => void;
}
function EnglishReply({
  run,
  busy,
  support,
  onAction,
  notify,
  closing = false,
}: Props & { closing?: boolean }) {
  const [value, setValue] = useState("");
  const [typed, setTyped] = useState(false);
  const words = closing
    ? ["Two", "Three", "repair kits", "for the", "left", "right", "gate."]
    : ["I'd like", "two", "three", "repair kits,", "please."];
  const example = closing ? answerExample(run) : orderExample(run);
  return (
    <div className="harbor-reply">
      <div className="harbor-npc">
        <span>{closing ? "Leo · 海港巡守" : "Nora · 集市商人"}</span>
        <p lang="en">
          {closing
            ? "What did you deliver, and where?"
            : "Hello! What would you like?"}
        </p>
        <button
          className="harbor-text"
          onClick={() =>
            speak(
              closing
                ? "What did you deliver, and where?"
                : "Hello! What would you like?",
              notify,
            )
          }
        >
          <Volume2 size={16} />
          听对方说
        </button>
      </div>
      <h2>{closing ? "向伙伴交代这次任务" : "向商人提出你的请求"}</h2>
      <p className="harbor-quiet">
        {typed ? "用这章练习的句型写一句。" : "依次点选词块，也可以自己输入。"}
      </p>
      <div className="harbor-sentence">
        <label htmlFor="harbor-reply">你的回应</label>
        <textarea
          id="harbor-reply"
          aria-label={closing ? "战后英语回应" : "采购英语回应"}
          rows={2}
          maxLength={500}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={busy}
          placeholder="先把你的意思表达出来…"
        />
      </div>
      {!typed && (
        <div className="harbor-word-bank" aria-label="可组合的英语词块">
          {words.map((w) => (
            <button
              key={w}
              disabled={busy}
              onClick={() => setValue((v) => `${v} ${w}`.trim())}
            >
              {w}
            </button>
          ))}
        </div>
      )}
      <div className="harbor-reply-tools">
        <button
          className="harbor-text"
          disabled={busy}
          onClick={() => setTyped((v) => !v)}
        >
          {typed ? "使用词块" : "自己输入"}
        </button>
        <button
          className="harbor-text"
          disabled={busy || !value}
          onClick={() => setValue("")}
        >
          重新组织
        </button>
      </div>
      {support && (
        <div className="harbor-help">
          <p>
            {closing
              ? "说清数量，以及送到哪道门。"
              : "I’d like… 表达“我想要……”；注意委托里的数量。"}
          </p>
          <p lang="en">{example}</p>
          <button
            className="harbor-text"
            onClick={() => speak(example, notify)}
          >
            听参考句
          </button>
        </div>
      )}
      <button
        className="harbor-primary"
        disabled={busy || !value.trim()}
        onClick={() =>
          void onAction({
            type: closing ? "answer" : "order",
            runId: run.id,
            value,
          })
        }
      >
        回应伙伴
        <ArrowRight size={18} />
      </button>
      <small className="harbor-honesty">
        按本章有限示例核对；未匹配不代表你的英语错误。词块练习不等同自由对话。
      </small>
    </div>
  );
}
export default function HarborScenes(props: Props) {
  const { run, busy, support, onAction } = props;
  const [quantity, setQuantity] = useState(2);
  const [gate, setGate] = useState<"left" | "right">("left");
  if (run.phase === "briefing")
    return (
      <div className="harbor-scene">
        <div className="harbor-scene-art">
          <HeroArt kind="ranger" />
          <div className="harbor-npc">
            <span>Leo · 海港巡守</span>
            <p lang="en">{requestLine(run)}</p>
          </div>
        </div>
        <h1>海雾来了，先修好防线。</h1>
        <p className="harbor-quiet">听听 Leo 的委托，把需要的物资带去集市。</p>
        {support && (
          <p className="harbor-help">
            {run.gate === "left" ? "左" : "右"}门需要 {run.quantity}{" "}
            个维修包。repair kit：维修包。
          </p>
        )}
        <div className="harbor-package-choice">
          <label htmlFor="harbor-quantity">带几个维修包？</label>
          <div className="harbor-stepper">
            <button
              aria-label="减少维修包"
              disabled={busy || quantity <= 2}
              onClick={() => setQuantity(2)}
            >
              −
            </button>
            <span id="harbor-quantity">
              <Package />
              {quantity}
            </span>
            <button
              aria-label="增加维修包"
              disabled={busy || quantity >= 3}
              onClick={() => setQuantity(3)}
            >
              +
            </button>
          </div>
        </div>
        <div className="harbor-gates">
          {(["left", "right"] as const).map((side) => (
            <button
              key={side}
              aria-pressed={gate === side}
              disabled={busy}
              onClick={() => setGate(side)}
            >
              <ShieldCheck size={25} />
              {side === "left" ? "Left gate" : "Right gate"}
            </button>
          ))}
        </div>
        <button
          className="harbor-primary"
          disabled={busy}
          onClick={() =>
            void onAction({ type: "briefing", runId: run.id, quantity, gate })
          }
        >
          领取维修任务
          <ArrowRight size={18} />
        </button>
      </div>
    );
  if (run.phase === "order") return <HarborReply {...props} />;
  if (run.phase === "delivery")
    return (
      <div className="harbor-scene">
        <div className="harbor-landscape harbor-delivery-scene" />
        <h1>物资齐了，送到哪一道门？</h1>
        <p className="harbor-held">
          <Package size={20} /> {run.quantity} × repair kits
        </p>
        <div className="harbor-gates harbor-delivery">
          {(["left", "right"] as const).map((side) => (
            <button
              key={side}
              disabled={busy}
              onClick={() =>
                void onAction({ type: "deliver", runId: run.id, gate: side })
              }
            >
              <ShieldCheck size={42} />
              <strong>{side === "left" ? "Left gate" : "Right gate"}</strong>
              <span>把维修包送到这里</span>
            </button>
          ))}
        </div>
        {support && (
          <p className="harbor-help">
            伙伴说的是 {run.gate} gate。送达后，这道门会修复。
          </p>
        )}
      </div>
    );
  if (run.phase === "equipment")
    return (
      <div className="harbor-scene">
        <div className="harbor-repaired">
          <ShieldCheck size={35} />
          <div>
            <strong>
              {run.gate === "left" ? "左门" : "右门"}重新稳固起来了
            </strong>
            <span>70 → 100 防线生命</span>
          </div>
        </div>
        <h1>带一种新能力，守住海港。</h1>
        <p className="harbor-quiet">三名伙伴已经就位。选择这次小队的战术。</p>
        <div className="harbor-equipment">
          {harborEquipment.map((item, i) => {
            const Icon = [Split, Flame, Snowflake][i];
            return (
              <button
                key={item.id}
                disabled={busy}
                aria-label={`装备${item.name}`}
                className={`harbor-equipment-${item.id}`}
                onClick={() =>
                  void onAction({
                    type: "equip",
                    runId: run.id,
                    equipment: item.id,
                  })
                }
              >
                <div className="harbor-equipment-preview">
                  <HeroArt kind={(["ranger", "mage", "frost"] as const)[i]} />
                  <Icon size={30} />
                </div>
                <div>
                  <h2>{item.name}</h2>
                  <p>{item.description}</p>
                  <small>{item.tradeoff}</small>
                </div>
                <ArrowRight size={18} />
              </button>
            );
          })}
        </div>
        <p className="harbor-quiet">
          装备后开始守城。可点选两名伙伴换位，随时暂停。
        </p>
      </div>
    );
  if (run.phase === "debrief")
    return (
      <div className="harbor-scene">
        <div className="harbor-repaired">
          <ShieldCheck size={32} />
          <div>
            <strong>
              {run.outcome === "victory"
                ? "海港的灯，还亮着。"
                : "这次防线没能守住。"}
            </strong>
            <span>
              击退 {run.defeated} · 漏怪 {run.leaks} · 剩余生命 {run.hp}
            </span>
          </div>
        </div>
        {run.outcome === "defeat" && (
          <div className="harbor-retry">
            <p>
              第三批重甲会集中在{run.gate === "left" ? "左" : "右"}
              路。把法师调过去，再留一发集中火力应急。
            </p>
            <button
              className="harbor-primary"
              disabled={busy}
              onClick={() => void onAction({ type: "retry", runId: run.id })}
            >
              调整装备再试一次
              <ArrowRight size={18} />
            </button>
            <small>已采购和送达的物资保留，直接重新整备。</small>
          </div>
        )}
        {!run.answer ? (
          <HarborReply {...props} closing />
        ) : (
          <>
            <div className="harbor-help">
              <p>你告诉了伙伴：</p>
              <p lang="en">{run.answer}</p>
              <small>
                {run.assisted.length
                  ? "这次使用过参考，下一次试着少用一点帮助。"
                  : "本次未打开参考。换个场景，还能表达吗？"}
              </small>
            </div>
            <section className="harbor-speaking">
              <h2>说成你自己的任务</h2>
              <p>换成你想送的物品和地点，说一次；可以录音回听。</p>
              <SpeakingRecorder
                prompt="换成自己的物品和地点，向伙伴说明你送了什么、送到哪里。"
                filename={`harbor-${run.id}`}
                maxSeconds={45}
                suspended={busy}
              />
              <label>
                <input
                  type="checkbox"
                  checked={run.spoken}
                  disabled={busy}
                  onChange={(e) =>
                    void onAction({
                      type: "spoken",
                      runId: run.id,
                      value: e.target.checked,
                    })
                  }
                />
                我已自己开口说过（自主确认）
              </label>
              <small>录音保留在当前窗口，不上传、不自动评分。</small>
            </section>
            <button
              className="harbor-primary"
              disabled={busy}
              onClick={() => void onAction({ type: "finish", runId: run.id })}
            >
              收好这段旅程
              <ArrowRight size={18} />
            </button>
          </>
        )}
      </div>
    );
  return null;
}
// Keep the reply name distinct from the scene component for readable traces.
const HarborReply = EnglishReply;
