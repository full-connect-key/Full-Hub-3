
const AZUL = "*";

/** A saudação vem primeiro porque é ela que a pessoa vê ao abrir a tela. */
const FRASES = [
  "Sejam bem-vindos!",
  `O que se conecta, ${AZUL}multiplica.${AZUL}`,
] as const;

function Frase({ texto, ordem }: { texto: string; ordem: number }) {
  return (
    <span className={`lema-frase lema-frase-${ordem}`}>
      {texto.split(" ").map((palavra, i) => {
        const azul =
          palavra.startsWith(AZUL) && palavra.endsWith(AZUL) && palavra.length > 2;
        const limpa = azul ? palavra.slice(1, -1) : palavra;

        return (
          <span key={`${ordem}-${i}`}>
            {i > 0 ? " " : null}
            <span
              className={`lema-palavra${azul ? " lema-chave" : ""}`}
              style={{ "--i": i } as React.CSSProperties}
            >
              {limpa}
            </span>
          </span>
        );
      })}
    </span>
  );
}

export function LemaDaAgencia({ titulo }: { titulo: string }) {
  return (
    <>
      <h1 className="sr-only">{titulo}</h1>
      <p
        aria-hidden
        className="lema text-auth-texto text-[26px] leading-tight font-semibold tracking-tight text-balance lg:text-[27px]"
      >
        {FRASES.map((texto, i) => (
          <Frase key={i} texto={texto} ordem={i + 1} />
        ))}
      </p>
    </>
  );
}

export function TituloDaPorta({ children }: { children: React.ReactNode }) {
  return (
    <h1 className="text-auth-texto text-[26px] leading-tight font-semibold tracking-tight text-balance lg:text-[27px]">
      {children}
    </h1>
  );
}
