import { BarraDeProgresso } from "@/components/shared/barra-de-progresso";
import {
  faltaMontar,
  ROTULO_DO_TIPO,
  type ComposicaoDaCampanha,
} from "@/lib/dominio/campanhas";

export function ComposicaoDaCampanhaPainel({
  composicao,
}: {
  composicao: ComposicaoDaCampanha[];
}) {
  if (composicao.length === 0) return null;

  const falta = faltaMontar(composicao);
  const totais = composicao.reduce(
    (soma, l) => ({
      planejada: soma.planejada + l.planejada,
      criadas: soma.criadas + l.criadas,
      produzidas: soma.produzidas + l.produzidas,
      entregues: soma.entregues + l.entregues,
      aprovadas: soma.aprovadas + l.aprovadas,
      emAjustes: soma.emAjustes + l.emAjustes,
    }),
    {
      planejada: 0,
      criadas: 0,
      produzidas: 0,
      entregues: 0,
      aprovadas: 0,
      emAjustes: 0,
    },
  );

  return (
    <section className="bg-surface-card rounded-card shadow-cartao space-y-4 border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">A composição</h2>
        <p className="text-text-muted text-sm tabular-nums">
          {totais.planejada > 0
            ? `${totais.criadas} de ${totais.planejada} peças montadas`
            : `${totais.criadas} peça(s)`}
        </p>
      </div>

      {falta > 0 ? (
        <p className="bg-warning-soft text-warning rounded-lg px-3 py-2 text-sm">
          {falta === 1
            ? "Falta montar 1 peça do que foi combinado."
            : `Faltam montar ${falta} peças do que foi combinado.`}
        </p>
      ) : null}

      <div
        className="focus-visible:ring-ring overflow-x-auto rounded-md focus-visible:ring-2 focus-visible:outline-none"
        tabIndex={0}
        role="region"
        aria-label="A composição da campanha por tipo de material"
      >
        <table className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr className="text-text-secondary border-b text-left">
              <th scope="col" className="py-2 pr-3 font-medium">
                Tipo
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Combinado
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Montadas
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Produzidas
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Entregues
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                Aprovadas
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Em ajustes
              </th>
            </tr>
          </thead>
          <tbody>
            {composicao.map((linha) => (
              <tr key={linha.tipo} className="border-b last:border-0">
                <th scope="row" className="py-2 pr-3 text-left font-medium">
                  {ROTULO_DO_TIPO[linha.tipo]}
                  {linha.formato || linha.dimensoes ? (
                    <span className="text-text-muted block text-xs font-normal">
                      {[linha.formato, linha.dimensoes]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  ) : null}
                </th>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {linha.planejada > 0 ? linha.planejada : "—"}
                </td>
                {/* MONTADAS CONTRA COMBINADO é a única célula com cor, e ela
                    acende só quando falta: um tom em toda linha faria a
                    tabela inteira parecer um alerta. */}
                <td
                  className={`py-2 pr-3 text-right tabular-nums ${
                    linha.criadas < linha.planejada ? "text-warning" : ""
                  }`}
                >
                  {linha.criadas}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {linha.produzidas}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {linha.entregues}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {linha.aprovadas}
                </td>
                <td className="py-2 text-right tabular-nums">
                  {linha.emAjustes > 0 ? linha.emAjustes : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totais.criadas > 0 ? (
        <BarraDeProgresso
          nome="Produção"
          valor={totais.produzidas}
          total={totais.criadas}
          tom={totais.produzidas === totais.criadas ? "sucesso" : "marca"}
          rotulo={`${totais.produzidas} de ${totais.criadas} peças com arquivo subido`}
        />
      ) : null}

      <p className="text-text-muted text-xs">
        <strong>Produzida</strong> é a peça que já tem arquivo subido — não o
        status dela. <strong>Entregue</strong> é a que foi enviada ao cliente.
        Só o combinado é guardado; o resto é contado das peças.
      </p>
    </section>
  );
}
