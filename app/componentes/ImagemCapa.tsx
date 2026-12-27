"use client";

/// A capa de um livro, que aparece com um desvanecer quando termina de
/// carregar em vez de surgir de estalo por cima do espaço em branco.
///
/// Sem estado: se a imagem ainda não chegou quando o elemento entra na
/// página, o ref a esconde antes da primeira pintura, e o `onLoad` a mostra.
/// Imagem que já veio do cache — ou que carregou antes da hidratação —
/// nunca chega a ser escondida.
export default function ImagemCapa({
  id,
  className = "",
  preguicosa = false,
}: {
  id: string;
  className?: string;
  /// `loading="lazy"`: para a grade, onde pode haver centenas de capas.
  preguicosa?: boolean;
}) {
  return (
    // A capa vem da rota da aplicação, não de public/.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/livros/${id}/capa`}
      alt=""
      // Quem se arrasta é a capa inteira (para reordenar), não a imagem
      // sozinha — arrastar a <img> levava um arquivo de imagem junto.
      draggable={false}
      loading={preguicosa ? "lazy" : undefined}
      ref={(img) => {
        if (img && !img.complete) img.style.opacity = "0";
      }}
      onLoad={(e) => {
        e.currentTarget.style.opacity = "";
      }}
      onError={(e) => {
        e.currentTarget.style.opacity = "";
      }}
      className={`transition-opacity duration-300 ${className}`}
    />
  );
}
