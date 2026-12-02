import { exigirEquipe } from "@/lib/auth/dal";

export default async function LayoutInterno({ children }: LayoutProps<"/">) {
  await exigirEquipe();
  return children;
}
