import { Node, mergeAttributes } from "@tiptap/core";

/** Os quatro tipos de caixa. O valor viaja no documento; a cor mora no CSS. */
export const TIPOS_DE_CAIXA = ["neutra", "info", "aviso", "perigo"] as const;
export type TipoDeCaixa = (typeof TIPOS_DE_CAIXA)[number];

export const ROTULO_DA_CAIXA: Record<TipoDeCaixa, string> = {
  neutra: "Caixa neutra",
  info: "Caixa de informação",
  aviso: "Caixa de atenção",
  perigo: "Caixa de alerta",
};

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    caixaDoBriefing: {
      /** Põe a seleção dentro de uma caixa, ou troca o tipo da que já existe. */
      alternarCaixa: (tipo: TipoDeCaixa) => ReturnType;
    };
  }
}

export const CaixaDoBriefing = Node.create({
  name: "caixaDoBriefing",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      tipo: {
        default: "neutra" as TipoDeCaixa,
        parseHTML: (elemento) => {
          const bruto = elemento.getAttribute("data-caixa");
          return (TIPOS_DE_CAIXA as readonly string[]).includes(bruto ?? "")
            ? bruto
            : "neutra";
        },
        renderHTML: (atributos) => ({ "data-caixa": atributos.tipo as string }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-caixa]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes), 0];
  },

  addCommands() {
    return {
      alternarCaixa:
        (tipo: TipoDeCaixa) =>
        ({ editor, chain }) => {
          // JÁ ESTÁ NUMA CAIXA DESTE TIPO → tira. De outro tipo → troca, em vez
          // de aninhar uma caixa dentro da outra: dois chãos empilhados não
          // destacam nada, e desfazer o aninhamento depois é um `lift` que
          // ninguém descobre sozinho.
          if (editor.isActive(this.name, { tipo })) {
            return chain().focus().lift(this.name).run();
          }
          if (editor.isActive(this.name)) {
            return chain().focus().updateAttributes(this.name, { tipo }).run();
          }
          return chain().focus().wrapIn(this.name, { tipo }).run();
        },
    };
  },
});
