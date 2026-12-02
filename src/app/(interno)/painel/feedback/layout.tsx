import { notFound } from "next/navigation";

/**
 * O FEEDBACK SAIU DO SITE (pedido do usuário: "cancela a parte do feedback").
 * As telas respondem 404; as tabelas e o código ficam, sem uso, até alguém
 * decidir apagá-los com um script de exportação antes.
 */
export default function FeedbackForaDoSite() {
  notFound();
}
