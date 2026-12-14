import { redirect } from "next/navigation";
import { contexto } from "@/lib/acesso";
import TelaProfessoras from "./TelaProfessoras";

export default async function Professoras() {
  const ctx = await contexto();
  if (!ctx?.modoAdmin) redirect("/painel");
  return <TelaProfessoras />;
}
