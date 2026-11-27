import { useId, type ReactNode } from "react";

type HeroKind = "ranger" | "mage" | "frost";
type EnemyKind = "slime" | "swift" | "armored" | "boss";
interface ArtProps {
  className?: string;
}

/** Original small-scale characters: each role has its own silhouette and palette. */
function Character({
  children,
  className = "",
  kind,
}: ArtProps & { children: ReactNode; kind: string }) {
  return (
    <svg
      className={`defense-art defense-art-${kind} ${className}`}
      viewBox="0 0 100 100"
      width="100%"
      height="100%"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

function Eyes({ color = "#142C42" }: { color?: string }) {
  return (
    <g className="defense-art-eyes" fill={color}>
      <ellipse cx="43" cy="43" rx="2.8" ry="4" />
      <ellipse cx="57" cy="43" rx="2.8" ry="4" />
      <circle cx="44" cy="41.5" r="0.9" fill="white" />
      <circle cx="58" cy="41.5" r="0.9" fill="white" />
    </g>
  );
}

function RankCrest({ rank }: { rank: number }) {
  if (rank < 2) return null;
  return (
    <g className="defense-art-rank">
      {rank >= 3 && (
        <g fill="#FFD885" stroke="#AD7931" strokeWidth="1.2">
          <path d="M28 58 7 48l6 18 15 9 7-6Z" />
          <path d="m72 58 21-10-6 18-15 9-7-6Z" />
          <path d="M14 57 28 65M86 57 72 65" stroke="#FFF2BA" />
        </g>
      )}
      <path
        d={
          rank >= 3
            ? "m35 16 6 4 9-12 9 12 6-4-3 12H38Z"
            : "m44 17 6-7 6 7-6 7Z"
        }
        fill="#FFDB7C"
        stroke="#FFF0BA"
        strokeWidth="1.4"
      />
      {rank >= 3 && <circle cx="50" cy="21" r="2.5" fill="#55E5D1" />}
    </g>
  );
}

export function HeroArt({
  kind,
  rank = 1,
  className,
}: ArtProps & { kind: HeroKind; rank?: number }) {
  const id = useId().replace(/:/g, "");
  const colors = {
    ranger: ["#7DF0BF", "#218F80", "#18566B"],
    mage: ["#FFBE91", "#AF5E91", "#533C75"],
    frost: ["#C3FAFF", "#68C5EC", "#4267A8"],
  }[kind];
  return (
    <Character kind={kind} className={className}>
      <defs>
        <linearGradient
          id={`${id}-cloak`}
          gradientUnits="userSpaceOnUse"
          x1="30"
          y1="37"
          x2="69"
          y2="87"
        >
          <stop stopColor={colors[1]} />
          <stop offset="1" stopColor={colors[2]} />
        </linearGradient>
        <radialGradient id={`${id}-face`} cx="0.35" cy="0.25" r="0.85">
          <stop stopColor={kind === "frost" ? "#F1FDFF" : "#FFF0CF"} />
          <stop
            offset="1"
            stopColor={kind === "frost" ? "#B0E8F2" : "#E9B995"}
          />
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="88" rx="27" ry="6" fill="#061827" opacity="0.3" />
      <RankCrest rank={rank} />
      <g className="defense-art-body">
        <path d="m29 55-8 28q29 12 58 0l-8-28Z" fill={`url(#${id}-cloak)`} />
        <path d="m33 61-5 20 17 4 5-19Z" fill={colors[0]} opacity="0.25" />
        <path d="M35 82v7h10l2-7M55 82l1 7h10v-7" fill="#153247" />
        <path d="M34 58q16-9 32 0l-4 24H38Z" fill={colors[2]} />
        <path
          d="m36 65 28 9M37 71l25 9"
          stroke={colors[0]}
          strokeWidth="2"
          opacity="0.65"
        />
        <path
          d="M32 37a18 18 0 0 1 36 0v8a18 18 0 0 1-36 0Z"
          fill={`url(#${id}-face)`}
        />
        <ellipse
          cx="34"
          cy="46"
          rx="4"
          ry="5"
          fill={kind === "frost" ? "#C0E9ED" : "#ECC4A7"}
        />
        <ellipse
          cx="66"
          cy="46"
          rx="4"
          ry="5"
          fill={kind === "frost" ? "#C0E9ED" : "#ECC4A7"}
        />
        <Eyes />
        <path
          d="M46 52q4 3 8 0"
          stroke="#A16C70"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <ellipse cx="37" cy="49" rx="3" ry="1.6" fill="#F399A3" opacity="0.5" />
        <ellipse cx="63" cy="49" rx="3" ry="1.6" fill="#F399A3" opacity="0.5" />
        {kind === "ranger" && (
          <>
            <path
              d="M26 43q-1-26 22-29 28 1 27 29L63 31q-13 7-26 0Z"
              fill="#267E72"
            />
            <path d="M29 39q2-22 19-22-9 11-10 19Z" fill="#6FE1A7" />
            <path
              d="m48 18 8 12 17 9"
              stroke="#A3F4BC"
              strokeWidth="2"
              opacity="0.75"
            />
            <path d="M59 24 71 9l-1 16-9 7Z" fill="#EFDA8E" />
            <path d="m62 27 8-15" stroke="#B08247" strokeWidth="1.3" />
            <path d="m28 60-9 10 8 5 10-10" fill="#42AF8C" />
            <path d="m65 60 8 4-4 9-7-5" fill="#42AF8C" />
            <circle cx="28" cy="70" r="5" fill="#F4CFAB" />
            <circle cx="69" cy="69" r="4" fill="#F4CFAB" />
            <path
              d="M79 42q18 23-2 46"
              stroke="#F0CC7A"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path d="m79 43-8 23 6 21" stroke="#E3F5D4" strokeWidth="1.2" />
            <path
              d="m58 67 30-3m-5-3 6 3-5 4"
              stroke="#F6EABC"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="m29 53 34 25" stroke="#E2BA75" strokeWidth="3" />
            <path d="m45 64 7 4-3 5-7-4Z" fill="#F5D582" />
          </>
        )}
        {kind === "mage" && (
          <>
            <path d="m27 27 23-22 10 18 17 10q-25 9-53 0Z" fill="#6C4B86" />
            <path d="m37 25 13-15 7 18Z" fill="#AD719F" />
            <path d="m31 28 37 4" stroke="#E6B68E" strokeWidth="4" />
            <path
              d="m51 20 2 3 4 1-3 2v4l-3-2-3 1 1-4-2-2 3-1Z"
              fill="#FFE2A5"
            />
            <path d="m31 57-9 13 10 5 9-14M65 57l9 9-7 7-8-12" fill="#A36A98" />
            <circle cx="71" cy="69" r="4.5" fill="#F0C4A7" />
            <path
              d="m78 82-1-41"
              stroke="#B28467"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              d="m73 48 5 4 5-4"
              stroke="#F6D384"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              className="defense-art-flame"
              d="M77 17q-1 10-8 17c-5 7-1 16 8 17 11-1 15-11 9-18l-2 8q-7-6-7-24Z"
              fill="#FF906B"
            />
            <path d="M77 32q0 7-4 11-2 4 4 6 8-2 4-8Z" fill="#FFE3A3" />
            <circle cx="27" cy="72" r="4.5" fill="#F0C4A7" />
            <path d="m44 58 6 7 6-7-6 2Z" fill="#F7D58C" />
            <path d="m50 66-4 12 4 4 4-4Z" fill="#CDA4D1" />
          </>
        )}
        {kind === "frost" && (
          <>
            <path
              d="M28 42q-3-22 20-25 25-1 24 25l-12-8-10 3-10-3Z"
              fill="#D3F9FF"
            />
            <path
              d="m32 29 3-14 10 9 5-17 6 17 10-9 2 16Z"
              fill="#81E5F3"
              stroke="#D4FCFF"
              strokeWidth="1.4"
            />
            <path d="m49 17 4 9-4 6-4-6Z" fill="#EBFEFF" />
            <path
              d="M29 38q0 13 7 17l3-20M69 38q2 13-7 17l-2-20"
              fill="#81D3EE"
            />
            <path d="m31 59-9 10 8 8 11-14M65 59l9 9-9 8-7-12" fill="#A6E6FA" />
            <circle cx="27" cy="73" r="4" fill="#E7FCFF" />
            <circle cx="69" cy="71" r="4" fill="#E7FCFF" />
            <path
              d="m79 80-1-36"
              stroke="#91D5ED"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              className="defense-art-crystal"
              d="m78 16 11 17-11 15-11-15Z"
              fill="#85ECF6"
              stroke="#DDFFFF"
              strokeWidth="1.4"
            />
            <path d="m78 18-4 15 4 13V18Z" fill="#E8FFFF" />
            <path d="m79 22 6 11-6 8Z" fill="#46BFE4" />
            <path
              d="M75 56h7M78 52v8"
              stroke="#E6FDFF"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path d="m42 62 8-4 8 4-8 12Z" fill="#C5F8FF" />
            <path d="m50 63 4 4-4 5-4-5Z" fill="#52ADD5" />
          </>
        )}
      </g>
      {rank >= 2 && (
        <g fill="#FFF2AD" className="defense-art-spark">
          <path d="m17 29 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" />
          {rank >= 3 && <path d="m86 13 2 4 4 2-4 2-2 4-2-4-4-2 4-2Z" />}
        </g>
      )}
    </Character>
  );
}

export function EnemyArt({ kind, className }: ArtProps & { kind: EnemyKind }) {
  return (
    <Character kind={`enemy-${kind}`} className={className}>
      <ellipse
        cx="50"
        cy="86"
        rx={kind === "boss" ? 37 : 29}
        ry="7"
        fill="#061827"
        opacity="0.27"
      />
      {kind === "slime" && (
        <g className="defense-art-body">
          <path
            d="M17 70q-1-17 15-26 4-25 24-24 24 2 21 28 12 9 10 24-4 17-35 17-31 0-35-19Z"
            fill="#96A0D9"
          />
          <path
            d="M24 66q-2-13 13-19 6-22 20-20 16 3 15 22 7 4 8 12-23 15-56 5Z"
            fill="#BEC6F0"
          />
          <ellipse
            cx="38"
            cy="40"
            rx="6"
            ry="4"
            transform="rotate(-35 38 40)"
            fill="#E6EBFF"
          />
          <ellipse cx="42" cy="62" rx="3.5" ry="5" fill="#35436D" />
          <ellipse cx="63" cy="62" rx="3.5" ry="5" fill="#35436D" />
          <path
            d="M49 72q4 3 8 0"
            stroke="#59618C"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="31" cy="70" r="4" fill="#DFAFCF" opacity="0.8" />
          <circle cx="72" cy="70" r="4" fill="#DFAFCF" opacity="0.8" />
          <path d="m51 29 5 5 5-5-5-6Z" fill="#F2D497" />
        </g>
      )}
      {kind === "swift" && (
        <g className="defense-art-body">
          <path
            d="m28 40-7-29q0-6 6-2l16 25M60 34 78 9q6-5 5 3l-8 32"
            fill="#E2A1B9"
            stroke="#A56691"
            strokeWidth="3"
          />
          <path d="m26 16 7 21 4-2ZM77 17 65 36l5 3Z" fill="#F5CCD7" />
          <path
            d="M22 56q1-24 27-25 29-1 31 25l-6 20q-24 15-46 0Z"
            fill="#B477A3"
          />
          <path d="M31 49q20-17 41 2l-3 21q-19 11-35-1Z" fill="#E8B4CC" />
          <path d="m20 68-9 3 11 9 11-2M78 69l12 3-14 10-9-4" fill="#D796B7" />
          <path d="m32 75-8 11 14 1 7-9M60 78l8 9 14-2-12-11" fill="#865485" />
          <path
            d="m35 49 10 4M58 53l10-4"
            stroke="#694669"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <ellipse cx="42" cy="59" rx="3" ry="4" fill="#432C59" />
          <ellipse cx="62" cy="59" rx="3" ry="4" fill="#432C59" />
          <path d="m48 68 4 3 4-3" fill="#8F557E" />
          <path d="m29 44 20-11 21 9-9 3-11-6-12 8Z" fill="#FFE1A5" />
        </g>
      )}
      {kind === "armored" && (
        <g className="defense-art-body">
          <path d="m25 39-9-13 18 3M66 29l18-3-9 14" fill="#B7C5CE" />
          <path
            d="M18 49 29 29l23-8 23 13 10 21-8 25-26 10-28-11Z"
            fill="#778EAB"
          />
          <path
            d="m26 45 9-11 16-6 19 11 6 15-10 22-20 6-20-10Z"
            fill="#B0C3D1"
          />
          <path
            d="m35 34 9 17-18-6M51 28l-7 23 26-12M44 51l22 25M26 72l18-21"
            stroke="#D1E1E5"
            strokeWidth="2"
          />
          <path d="m32 48 16 5 21-5-4 22-16 7-14-8Z" fill="#354E70" />
          <path
            d="m37 56 9 3M56 59l8-4"
            stroke="#FBD696"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="m44 68 5-3 5 3"
            stroke="#829CB1"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path d="m18 64-9 7 10 10 8-3M80 65l11 7-11 10-6-5" fill="#829CB1" />
          <path d="m36 82-4 7 14 1 2-7M56 84l1 6 14-2-6-7" fill="#425E7C" />
          <path d="m50 32 6 8-6 7-6-7Z" fill="#85E0D4" />
        </g>
      )}
      {kind === "boss" && (
        <g className="defense-art-body">
          <path
            d="M24 37Q7 29 8 11l22 14M72 25l20-14q3 20-16 27"
            fill="#E2B884"
            stroke="#9C715C"
            strokeWidth="2"
          />
          <path d="m17 48-10 5 6 22 14 7M80 47l13 7-6 21-14 6" fill="#3E456D" />
          <path
            d="M20 46q1-27 29-30 30 1 33 29l-3 32-28 16-31-15Z"
            fill="#5E5B8C"
          />
          <path d="M27 42q3-17 22-19 21 1 26 18L59 57H39Z" fill="#9690BF" />
          <path d="m30 40 19-8 22 8-11 8H41Z" fill="#C0AED3" />
          <path
            d="m25 49 15 4 10-9 10 9 16-4-3 24-22 13-23-12Z"
            fill="#242E51"
          />
          <path
            d="m32 57 12 5M58 62l12-5"
            stroke="#F5A6AA"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path d="m42 73 8-4 10 4-10 5Z" fill="#B885A5" />
          <path d="m38 72 2 7 5-5M56 74l5 5 1-7" fill="#F3DFCB" />
          <path d="m19 62-9 4 6 9 10-4M81 62l9 4-6 9-10-4" fill="#B0A0BF" />
          <path d="m29 82-7 9 20 1 3-9M57 84l3 8 19-2-8-10" fill="#3A385C" />
          <path d="m40 22 2-14 9 8 8-8 2 15-10 6Z" fill="#E8BD7C" />
          <path d="m50 18 5 6-5 7-5-7Z" fill="#FEA2A3" />
          <circle cx="50" cy="37" r="3" fill="#F6D693" />
        </g>
      )}
    </Character>
  );
}

export function PlanetArt({ className = "" }: ArtProps) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      className={`defense-planet-art ${className}`}
      viewBox="0 0 320 200"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={`${id}-planet`} cx="0.3" cy="0.1" r="0.95">
          <stop stopColor="#6CE4C0" />
          <stop offset="0.6" stopColor="#267E8B" />
          <stop offset="1" stopColor="#17446D" />
        </radialGradient>
        <linearGradient
          id={`${id}-gate`}
          gradientUnits="userSpaceOnUse"
          x1="114"
          y1="55"
          x2="190"
          y2="115"
        >
          <stop stopColor="#CEEEE2" />
          <stop offset="1" stopColor="#6FAFAF" />
        </linearGradient>
      </defs>
      <g className="defense-art-stars" fill="#C5F8EB">
        <circle cx="47" cy="35" r="2" opacity="0.6" />
        <circle cx="274" cy="64" r="2" opacity="0.7" />
        <circle cx="254" cy="23" r="1.5" opacity="0.5" />
        <circle cx="80" cy="146" r="1.5" opacity="0.4" />
        <path d="m63 78 2-6 2 6 6 2-6 2-2 6-2-6-6-2Z" />
        <path d="m250 126 2-5 2 5 5 2-5 2-2 5-2-5-5-2Z" fill="#FFE1A0" />
        <path d="m233 43 1.5-4 1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5Z" />
      </g>
      <ellipse cx="157" cy="172" rx="65" ry="9" fill="#071A31" opacity="0.25" />
      <ellipse
        cx="157"
        cy="120"
        rx="75"
        ry="58"
        fill="#6DDAC1"
        opacity="0.09"
      />
      <path
        d="M91 118c1-37 30-60 65-59 36 0 66 25 67 61-2 33-32 51-66 52-36 0-64-19-66-54Z"
        fill={`url(#${id}-planet)`}
      />
      <path
        d="M98 103q15-26 45-29l17 8 11-6 20 15-7 14-19 1-10 15-21-1-4-12-20 7Z"
        fill="#8BE2AE"
        opacity="0.85"
      />
      <path d="m173 133 21-12 22 10-8 17-19 8-17-9Z" fill="#50AEB0" />
      <path
        d="m111 137 14-7 18 5 5 10-18 14-16-8Z"
        fill="#5AC5AC"
        opacity="0.6"
      />
      <path
        d="M79 137c-26-3-29-12-10-21M238 103c28 3 30 12 9 22-31 15-128 27-168 12"
        stroke="#91E8D8"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.65"
      />
      <path
        d="M79 137c35 9 134-4 168-12"
        stroke="#FFE0A2"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <g className="defense-art-citadel">
        <path
          d="M109 104V70h15v-8h14v8h14v34M167 104V69h14v-8h14v8h15v35"
          fill={`url(#${id}-gate)`}
        />
        <path d="M119 72h24v32h-24M176 71h24v33h-24" fill="#7EBCB5" />
        <path d="M126 81h8v12h-8M184 80h8v12h-8" fill="#28586D" />
        <path d="M137 103V58h9v-9h12v9h12v-9h12v9h7v45Z" fill="#D1EDE0" />
        <path d="M143 64h39v40h-39Z" fill="#94CDC1" />
        <path d="M151 104V87a12 12 0 0 1 24 0v17Z" fill="#23536A" />
        <path d="M157 103V88a6 6 0 0 1 12 0v15Z" fill="#83D9C6" />
        <path d="m162 70 5-6-5-6-5 6Z" fill="#FEE2A0" />
        <path d="M113 103h93v9h-93Z" fill="#58969C" />
        <path
          d="M118 102h82"
          stroke="#E2F5DD"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M167 49V21"
          stroke="#CDEBDC"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path d="m168 23 20 5-20 7Z" fill="#F5CF85" />
        <path d="m168 23 9 3-9 5Z" fill="#FFF0B9" />
      </g>
      <g fill="#5CA994" stroke="#9DDFB1" strokeWidth="1">
        <path d="m104 102-7-10-6 13 7-2v8h7v-8Z" />
        <path d="m217 97-6-10-7 14 7-2v10h6V99Z" />
      </g>
      <path
        className="defense-art-spark"
        d="m236 81 3-8 3 8 8 3-8 3-3 8-3-8-8-3Z"
        fill="#FFE1A0"
      />
      <circle cx="88" cy="56" r="7" fill="#7FE7D1" opacity="0.3" />
      <circle cx="88" cy="56" r="3" fill="#D0FFF2" />
    </svg>
  );
}
