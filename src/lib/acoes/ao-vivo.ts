import "server-only";

import { after } from "next/server";

import { CANAL_DA_EQUIPE, type MotivoDoAviso } from "@/lib/dominio/ao-vivo";
import {
  criarClienteAdmin,
  servicoConfigurado,
  SUPABASE_SERVICE_ROLE_KEY,
} from "@/lib/supabase/admin";

export { CANAL_DA_EQUIPE } from "@/lib/dominio/ao-vivo";
export type { MotivoDoAviso } from "@/lib/dominio/ao-vivo";

export function anunciar(motivo: MotivoDoAviso, canal: string = CANAL_DA_EQUIPE): void {
  if (!servicoConfigurado()) return;

  after(async () => {
    try {
      const admin = criarClienteAdmin();

      // A chave de serviço vira o token do canal. Sem isto o POST sai só com
      // o `apikey` e o canal privado recusa — o Realtime decide pelo papel
      // que vem no Bearer.
      await admin.realtime.setAuth(SUPABASE_SERVICE_ROLE_KEY);

      const canalDoAviso = admin.channel(canal, { config: { private: true } });
      await canalDoAviso.httpSend("mudou", { motivo });
    } catch (erro) {
      console.error(`[ao-vivo:${canal}] não deu para anunciar "${motivo}":`, erro);
    }
  });
}
