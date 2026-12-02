import { GuardaDeInatividade } from "@/components/shared/guarda-de-inatividade";
import { exigirAreaDoCliente } from "@/lib/auth/portal-administrativo";

export default async function LayoutDoCliente({ children }: LayoutProps<"/">) {
  const { comoEquipe } = await exigirAreaDoCliente();

  return (
    <>
      {comoEquipe ? null : <GuardaDeInatividade />}
      {children}
    </>
  );
}
