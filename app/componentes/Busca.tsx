"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";

/// A busca mora na barra do topo: é o que se procura de qualquer lugar da
/// página, não um filtro da grade.
export default function Busca({
  placeholder = "Procurar um livro…",
  rotulo = "Buscar na biblioteca",
}: {
  placeholder?: string;
  rotulo?: string;
} = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [busca, setBusca] = useState(params.get("q") ?? "");

  // Espera a digitação parar para não navegar a cada tecla.
  useEffect(() => {
    const atual = params.get("q") ?? "";
    if (busca === atual) return;

    const id = setTimeout(() => {
      const novos = new URLSearchParams(params.toString());
      if (busca) novos.set("q", busca);
      else novos.delete("q");
      const consulta = novos.toString();
      router.push(consulta ? `${pathname}?${consulta}` : pathname);
    }, 300);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca]);

  return (
    <Input
      type="search"
      placeholder={placeholder}
      value={busca}
      onChange={(e) => setBusca(e.target.value)}
      aria-label={rotulo}
      className="h-9 w-full max-w-60 min-w-0 rounded-full px-4 sm:w-60"
    />
  );
}
