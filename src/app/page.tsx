import { redirect } from "next/navigation";
import { usuarioLogado } from "@/lib/sessao";
import Rodape from "@/componentes/Rodape";
import FormLogin from "./FormLogin";

export const dynamic = "force-dynamic";

export default async function Login() {
  if (await usuarioLogado()) redirect("/painel");
  return (
    <>
      <main className="login-screen">
        <div className="photo-stack" aria-hidden="true">
          <div className="stack-card stack-card--back"></div>
          <div className="stack-card stack-card--mid"></div>
        </div>
        <div className="login-card">
          <div className="brand">
            <img src="/img/arena-logo.png" alt="Colégio Arena" className="brand-logo brand-logo--grande" />
            <div>
              <h1>PhotoClass</h1>
              <p className="brand-tagline">Colégio Arena · Educação Infantil</p>
            </div>
          </div>
          <FormLogin />
        </div>
      </main>
      <Rodape />
    </>
  );
}
