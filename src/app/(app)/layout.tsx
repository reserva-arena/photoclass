import Script from "next/script";
import { redirect } from "next/navigation";
import { contexto } from "@/lib/acesso";
import Rodape from "@/componentes/Rodape";
import Menu from "@/componentes/Menu";
import AlertaPendentes from "@/componentes/AlertaPendentes";
import TrocaSenhaObrigatoria from "@/componentes/TrocaSenhaObrigatoria";
import { UsuarioProvider } from "@/componentes/UsuarioContexto";

export const dynamic = "force-dynamic";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const ctx = await contexto();
  if (!ctx) redirect("/");

  const usuario = {
    email: ctx.usuario.email,
    ehAdmin: ctx.ehAdmin,
    modoAdmin: ctx.modoAdmin,
    turmas: ctx.turmas,
  };

  return (
    <UsuarioProvider usuario={usuario}>
      {/* Login do Google (autorização do Drive) usado em Fotos, Revisão, Registros e Professoras */}
      <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" />
      <div className="tem-sidebar">
        <Menu />
        {ctx.usuario.senhaTemporaria ? (
          <TrocaSenhaObrigatoria />
        ) : (
          <>
            <AlertaPendentes />
            {children}
          </>
        )}
        <Rodape />
      </div>
    </UsuarioProvider>
  );
}
