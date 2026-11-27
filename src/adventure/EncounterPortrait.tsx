import type { ReactNode } from "react";

interface PortraitProps {
  stage: number;
  className?: string;
}

const palettes = [
  {
    skin: "#EBC29D",
    hair: "#684839",
    coat: "#699782",
    light: "#F7E7CC",
    bg: "#E4EEE0",
  },
  {
    skin: "#C9946F",
    hair: "#443B35",
    coat: "#C6A66C",
    light: "#F8EAC9",
    bg: "#E5EBD4",
  },
  {
    skin: "#E2B99A",
    hair: "#3F4242",
    coat: "#A56D70",
    light: "#F4D9BF",
    bg: "#F0E4DA",
  },
  {
    skin: "#A9765C",
    hair: "#302F32",
    coat: "#679392",
    light: "#D8E9DE",
    bg: "#DCEAE7",
  },
  {
    skin: "#E6C3A4",
    hair: "#745447",
    coat: "#C9A569",
    light: "#F4E5C5",
    bg: "#ECEAD9",
  },
  {
    skin: "#B9866B",
    hair: "#403B39",
    coat: "#80A99B",
    light: "#EBEEE3",
    bg: "#DFEDE4",
  },
  {
    skin: "#E4B490",
    hair: "#764F3F",
    coat: "#6B8CA0",
    light: "#F0D4A7",
    bg: "#E1E9E9",
  },
  {
    skin: "#D3A78A",
    hair: "#C9C8BB",
    coat: "#506F81",
    light: "#EDD9A8",
    bg: "#E0E8DC",
  },
] as const;

function Face({ stage }: { stage: number }) {
  const color = palettes[stage - 1];
  return (
    <g className="encounter-portrait-face">
      <path d="M44 52h12v14H44z" fill={color.skin} />
      <path d="M44 55q6 6 12 0v6q-6 4-12 0z" fill="#936D56" opacity=".18" />
      <ellipse cx="32.5" cy="40" rx="3.7" ry="5" fill={color.skin} />
      <ellipse cx="67.5" cy="40" rx="3.7" ry="5" fill={color.skin} />
      <path
        d="M32 32q0-18 18-18t18 18v11q-1 17-18 18-17-1-18-18z"
        fill={color.skin}
      />
      <path
        d="M35 37q-1-13 9-17-9 0-12 12v10q1 13 12 17-8-7-9-22"
        fill="#FFF5DB"
        opacity=".18"
      />
      <path
        d="M39 35q3-2 6 0M55 35q3-2 6 0"
        stroke={color.hair}
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <ellipse cx="42.5" cy="41" rx="2" ry="2.8" fill="#35423B" />
      <ellipse cx="57.5" cy="41" rx="2" ry="2.8" fill="#35423B" />
      <circle cx="43.1" cy="40" r=".65" fill="#FFFBED" />
      <circle cx="58.1" cy="40" r=".65" fill="#FFFBED" />
      <ellipse
        cx="37.5"
        cy="47"
        rx="3.2"
        ry="1.7"
        fill="#C77F73"
        opacity=".4"
      />
      <ellipse
        cx="62.5"
        cy="47"
        rx="3.2"
        ry="1.7"
        fill="#C77F73"
        opacity=".4"
      />
      <path
        d="m49 42-1 5h3"
        stroke="#A9785E"
        strokeWidth="1.15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M45 51q5 4 10 0"
        stroke="#8B6250"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </g>
  );
}

function Hair({ stage }: { stage: number }) {
  const hair = palettes[stage - 1].hair;
  if (stage === 1)
    return (
      <g fill={hair}>
        <circle cx="63" cy="17" r="9" />
        <path d="M31 37q-7-22 11-26 21-5 28 12l-2 15-5-12q-11 5-22-1l-8 14z" />
        <path d="m33 27 2 12 3-8z" />
      </g>
    );
  if (stage === 3)
    return (
      <g fill={hair}>
        <path d="M29 40q-9-21 9-28 14-8 28 4 10 9 5 30l-6 11-2-30q-13 3-23-4l-5 30-7-6z" />
        <circle cx="35" cy="22" r="8" />
        <circle cx="43" cy="15" r="7" />
        <circle cx="55" cy="15" r="8" />
        <circle cx="65" cy="24" r="8" />
      </g>
    );
  if (stage === 7)
    return (
      <g fill={hair}>
        <path d="M29 34q0-23 21-23t21 23l3 35-12-4 2-35q-12-2-20-10-4 12-10 15l2 28-10 5z" />
        <path
          d="M38 18q13-8 23 1"
          stroke="#A37A5C"
          strokeWidth="2"
          fill="none"
        />
      </g>
    );
  if (stage === 8)
    return (
      <g fill={hair}>
        <path d="M30 36q-4-24 18-25 22-3 23 23l-6 4-3-14q-9 8-23 4l-6 12z" />
        <path d="m38 18 4-9 6 8 8-7 2 10" />
        <path
          d="M38 17q13-5 23 4"
          stroke="#F3EEDD"
          strokeWidth="2"
          fill="none"
        />
      </g>
    );
  return (
    <g fill={hair}>
      <path d="M30 35q-3-23 19-24 20-2 22 21l-6 8-3-15q-13 6-23-1l-6 17z" />
      <path d="m35 19 8-10 4 9 10-9 1 11" />
    </g>
  );
}

function Outfit({ stage }: { stage: number }) {
  const color = palettes[stage - 1];
  return (
    <g className="encounter-portrait-outfit">
      <path
        d="M42 60q-20 1-23 28l1 6h60l1-6Q78 61 58 60l-8 8z"
        fill={color.coat}
      />
      <path d="m42 60 8 8 8-8-4 29h-8z" fill={color.light} />
      <path
        d="m40 60-5 10 9 2-4 8 8 13-5-28M60 60l5 10-9 2 4 8-8 13 5-28"
        fill="#244D4B"
        opacity=".13"
      />
      <path
        d="m25 76-4 14M75 76l4 14"
        stroke="#294F48"
        strokeOpacity=".23"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M28 92h44"
        stroke="#FFF8DF"
        strokeOpacity=".28"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </g>
  );
}

function Accessories({ stage }: { stage: number }) {
  const trim = "#395F58";
  const objects: Record<number, ReactNode> = {
    1: (
      <g>
        <path d="M36 65h28v29H36z" fill="#EDE0BE" />
        <path d="m39 61-3 8M61 61l3 8" stroke="#EDE0BE" strokeWidth="3" />
        <path d="M42 76h16v10H42z" fill="#A9BEA0" />
        <path
          d="M64 67h17v19q-8 5-17 0z"
          fill="#F8F1DB"
          stroke={trim}
          strokeWidth="1.4"
        />
        <path d="M81 71h3q7 7-3 10" stroke={trim} strokeWidth="2" fill="none" />
        <ellipse cx="72.5" cy="67" rx="8.5" ry="2.6" fill="#8D6648" />
        <path
          d="M69 61q-3-3 0-6M75 60q-3-3 0-6"
          stroke="#F7F2D8"
          strokeWidth="1.8"
          strokeLinecap="round"
          fill="none"
        />
        <ellipse cx="62" cy="81" rx="4" ry="5" fill="#EBC29D" />
      </g>
    ),
    2: (
      <g>
        <path d="M28 27q1-18 22-18t22 18z" fill="#7D9270" />
        <path d="M24 27q25 5 51 0l-4 6q-22 5-43-1z" fill="#526C58" />
        <path d="M47 13h10v13H47z" fill="#B4B98A" />
        <path d="m34 65 26 28" stroke="#526F5E" strokeWidth="6" />
        <circle
          cx="71"
          cy="78"
          r="13"
          fill="#E1C68F"
          stroke={trim}
          strokeWidth="1.7"
        />
        <circle cx="71" cy="78" r="9.7" fill="#F9EFCF" />
        <path d="m71 68 4 10-4 10-4-10z" fill="#659991" />
        <path d="m71 68 4 10h-4z" fill="#315A54" />
        <circle cx="71" cy="78" r="1.8" fill="#E4B66A" />
      </g>
    ),
    3: (
      <g>
        <path d="M20 65h12v25H18V70q0-5 2-5" fill="#899A76" />
        <path d="M28 63v29M66 63v29" stroke="#D5C29C" strokeWidth="4" />
        <path
          d="M61 72h24l-2 21H63z"
          fill="#DCC291"
          stroke="#8E7956"
          strokeWidth="1.2"
        />
        <path
          d="M66 73v-5q7-9 14 0v5"
          stroke="#8E7956"
          strokeWidth="2"
          fill="none"
        />
        <path d="M66 79q6-9 11-1 8-5 7 5-3 6-10 4-7 0-8-8" fill="#AD6C60" />
        <path d="m74 78 1-6" stroke="#58745D" strokeWidth="2" />
        <path d="M74 74q7-6 10-2-3 6-10 2" fill="#7B9B71" />
        <circle cx="31" cy="47" r="2" fill="#E5C47F" />
        <circle cx="69" cy="47" r="2" fill="#E5C47F" />
      </g>
    ),
    4: (
      <g>
        <path
          d="M28 37q-1-24 22-24t22 24"
          stroke="#345B5D"
          strokeWidth="4.5"
          fill="none"
        />
        <path
          d="M27 35h6v16h-6q-4-8 0-16M67 35h6q4 8 0 16h-6"
          fill="#E6D4AB"
          stroke={trim}
          strokeWidth="1.4"
        />
        <path
          d="M72 46q-1 12-14 12"
          stroke={trim}
          strokeWidth="2"
          fill="none"
        />
        <rect x="52" y="55" width="9" height="4" rx="2" fill="#C4D9C9" />
        <path
          d="M66 68h16v25H65z"
          fill="#3A5E5A"
          stroke="#D0DFCB"
          strokeWidth="1.4"
        />
        <path
          d="m77 68 3-14"
          stroke="#3A5E5A"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <rect x="69" y="73" width="9" height="7" rx="1.4" fill="#A9CBB8" />
        <path d="M69 84h9M69 87h9" stroke="#A5BEB3" strokeWidth="1.4" />
        <ellipse cx="63" cy="83" rx="4" ry="6" fill="#A9765C" />
      </g>
    ),
    5: (
      <g>
        <g fill="none" stroke="#6D6A58" strokeWidth="1.6">
          <circle cx="42" cy="41" r="5.3" />
          <circle cx="58" cy="41" r="5.3" />
          <path d="M47.3 40.5h5.4M36.6 40l-5-2M63.4 40l5-2" />
        </g>
        <path d="m48 65 2 5 2-5" fill="#7F946F" />
        <path d="m50 69-3 13 3 4 3-4z" fill="#7F946F" />
        <path
          d="M61 64h23v30H61z"
          fill="#AC8C5C"
          stroke="#6B6E53"
          strokeWidth="1.4"
        />
        <path d="M64 68h17v23H64z" fill="#FBF0D3" />
        <rect x="68" y="62" width="10" height="6" rx="2" fill="#6E8C7C" />
        <path
          d="m67 74 2 2 3-4M67 82l2 2 3-4M75 74h4M75 82h4"
          stroke="#86A18A"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <ellipse cx="59" cy="81" rx="4" ry="6" fill="#E6C3A4" />
      </g>
    ),
    6: (
      <g>
        <path d="M34 28q0-13 16-13t16 13l-4 3H38z" fill="#ECEFE1" />
        <rect x="45" y="19" width="10" height="9" rx="2" fill="#75A895" />
        <path d="M50 21v5M47.5 23.5h5" stroke="#FFF8E3" strokeWidth="1.8" />
        <path d="m39 61 11 8 11-8-2 11H41z" fill="#F1E6CE" />
        <path
          d="M60 73h26v20H59z"
          fill="#4B7F72"
          stroke="#E2E9D8"
          strokeWidth="1.5"
        />
        <path
          d="M66 73v-4q7-5 13 0v4"
          stroke="#4B7F72"
          strokeWidth="3"
          fill="none"
        />
        <rect x="65" y="78" width="15" height="11" rx="3" fill="#BAD6BE" />
        <path
          d="M72.5 80v7M69 83.5h7"
          stroke="#376A60"
          strokeWidth="2.7"
          strokeLinecap="round"
        />
        <ellipse cx="59" cy="82" rx="4" ry="6" fill="#B9866B" />
      </g>
    ),
    7: (
      <g>
        <path
          d="M17 66q-1-8 12-9h7v35H18z"
          fill="#84966C"
          stroke="#536F62"
          strokeWidth="1.4"
        />
        <path d="M22 63h9v14h-9z" fill="#B8B88C" />
        <path d="M31 62v30M66 62v30" stroke="#D5B785" strokeWidth="4" />
        <path d="M36 57q14 8 29 0l1 9q-17 9-32 0z" fill="#D9A270" />
        <path d="m59 64 9 2-1 20-8-4z" fill="#D9A270" />
        <path d="M61 78h5" stroke="#B97E59" strokeWidth="1.4" />
        <path
          d="m66 78 17-5 5 17-17 5z"
          fill="#F6E7BE"
          stroke="#AF9973"
          strokeWidth="1.2"
        />
        <path
          d="m70 79 4 5 5-5 3 8"
          stroke="#81A08C"
          strokeWidth="1.4"
          fill="none"
          strokeLinecap="round"
        />
        <circle cx="74" cy="83" r="1.8" fill="#AD775E" />
      </g>
    ),
    8: (
      <g>
        <path d="m39 60 11 9 11-9-4 13-7 4-7-4z" fill="#D6C48F" />
        <path
          d="m61 66 2.1 4.3 4.8.7-3.4 3.3.8 4.7-4.3-2.2-4.3 2.2.8-4.7-3.4-3.3 4.8-.7z"
          fill="#EBCB7E"
          stroke="#907849"
          strokeWidth=".8"
        />
        <path
          d="m27 74 21 4v17l-21-5z"
          fill="#D8D9BC"
          stroke="#658573"
          strokeWidth="1.3"
        />
        <path
          d="m48 78 17-5v17l-17 5z"
          fill="#F6EDCE"
          stroke="#658573"
          strokeWidth="1.3"
        />
        <path
          d="M31 79l12 3M31 83l12 3M53 81l8-3M53 85l8-3"
          stroke="#9DAF91"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path d="M48 78v17" stroke="#C2B789" strokeWidth="1.8" />
        <ellipse cx="27" cy="83" rx="4" ry="5" fill="#D3A78A" />
        <ellipse cx="65" cy="82" rx="4" ry="5" fill="#D3A78A" />
      </g>
    ),
  };
  return <g className="encounter-portrait-accessory">{objects[stage]}</g>;
}

/** Original camp companions; shape layers avoid shared SVG gradient/clip IDs. */
export default function EncounterPortrait({
  stage,
  className = "",
}: PortraitProps) {
  const chapter = Number.isFinite(stage)
    ? Math.min(8, Math.max(1, Math.floor(stage)))
    : 1;
  const color = palettes[chapter - 1];
  return (
    <svg
      className={`encounter-portrait encounter-portrait-stage-${chapter} ${className}`}
      viewBox="0 0 100 100"
      width="100%"
      height="100%"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="50" cy="50" r="47" fill={color.bg} />
      <circle cx="50" cy="50" r="44" stroke="#FCF7E8" strokeOpacity=".7" />
      <path
        d="m15 28 2-5 2 5 5 2-5 2-2 5-2-5-5-2zM79 18l1.3-3.5 1.4 3.5 3.3 1.3-3.3 1.4-1.4 3.3-1.3-3.3-3.5-1.4z"
        fill="#BBC99E"
        opacity=".8"
      />
      <ellipse cx="50" cy="92" rx="31" ry="4" fill="#2E5148" opacity=".12" />
      {chapter === 7 && <path d="M29 34h42l3 35-48 2z" fill={color.hair} />}
      <Outfit stage={chapter} />
      <Face stage={chapter} />
      <Hair stage={chapter} />
      <Accessories stage={chapter} />
      <circle cx="83" cy="45" r="1.5" fill="#FFF6D5" />
      <circle cx="17" cy="58" r="1.2" fill="#FAF1D3" />
    </svg>
  );
}
