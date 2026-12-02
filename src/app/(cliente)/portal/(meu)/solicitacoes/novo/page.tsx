import { permanentRedirect } from "next/navigation";

export default function Pagina() {
  permanentRedirect("/portal/solicitacoes?novo=1");
}
