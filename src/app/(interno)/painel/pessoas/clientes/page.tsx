import { redirect } from "next/navigation";

export default function ClientesVaiParaAAba() {
  redirect("/painel/pessoas?aba=clientes");
}
