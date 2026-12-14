import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // O Prisma (modo "queryCompiler") lê o arquivo query_compiler_bg.wasm em tempo de execução.
  // O rastreador da Vercel não o enxerga sozinho: sem isto, o site publicado dá erro 500 (ENOENT).
  outputFileTracingIncludes: { "/**/*": ["./node_modules/.prisma/client/**/*"] },
  // Endereços do app antigo (favoritos e atalhos das professoras continuam funcionando).
  async redirects() {
    const antigos: [string, string][] = [
      ["/index.html", "/"],
      ["/dashboard.html", "/painel"],
      ["/alunos.html", "/alunos"],
      ["/fotos.html", "/fotos"],
      ["/revisao.html", "/revisao"],
      ["/galeria.html", "/galeria"],
      ["/portfolio.html", "/registros"],
      ["/professores.html", "/professoras"],
    ];
    return antigos.map(([source, destination]) => ({ source, destination, permanent: false }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
