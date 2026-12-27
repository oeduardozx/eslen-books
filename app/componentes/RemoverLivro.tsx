"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function RemoverLivro({
  id,
  titulo,
}: {
  id: string;
  titulo: string;
}) {
  const router = useRouter();
  const [removendo, setRemovendo] = useState(false);

  async function remover() {
    if (!confirm(`Remover "${titulo}" da biblioteca? O arquivo será apagado.`)) {
      return;
    }

    setRemovendo(true);
    const resposta = await fetch(`/api/livros/${id}`, { method: "DELETE" });
    if (resposta.ok) {
      router.refresh();
    } else {
      setRemovendo(false);
      alert("Não foi possível remover o livro.");
    }
  }

  return (
    <button
      className="remover"
      type="button"
      onClick={remover}
      disabled={removendo}
    >
      {removendo ? "Removendo…" : "Remover"}
    </button>
  );
}
