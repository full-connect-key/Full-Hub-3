import { PONTOS_DA_ESPIRAL, TRACOS_DA_ESPIRAL } from "./espiral";

function Espiral() {
  return (
    <g className="fill-brand-blue stroke-brand-blue opacity-45">
      {PONTOS_DA_ESPIRAL.map(([x, y, r], i) =>
        i % 7 === 2 ? (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={r}
            fill="none"
            strokeWidth={TRACOS_DA_ESPIRAL[(i - 2) / 7]}
          />
        ) : (
          <circle key={i} cx={x} cy={y} r={r} stroke="none" />
        ),
      )}
    </g>
  );
}

export function FundoDaPorta() {
  return (
    <div
      aria-hidden
      className="bg-auth-fundo pointer-events-none fixed inset-0 overflow-hidden"
    >
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="xMidYMid slice"
        className="size-full"
      >
        <g className="espiral">
          <g className="espiral-respira">
            <Espiral />
          </g>
        </g>
      </svg>
    </div>
  );
}
