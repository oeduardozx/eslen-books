/// Capa para livro sem capa própria — quase todo PDF cai aqui.
///
/// Não tenta imitar arte de editora: é uma capa lisa de papel colorido, com o
/// título composto na mesma serifa do resto e um fio embaixo. Fica bonita ao
/// lado de uma capa de verdade porque não disputa com ela.
///
/// A cor sai de um hash do id, então o mesmo livro tem sempre a mesma cor — a
/// biblioteca não muda de aparência a cada carregamento.
const TONS = [
  "#dbd0c0", // areia
  "#c9d2c5", // sálvia
  "#d9c8c6", // rosa poeira
  "#c7cfda", // azul poeira
  "#dcd2b8", // trigo
  "#cfc6d3", // lavanda
  "#c5d1d0", // água
  "#d6cab6", // linho
];

export function corDe(id: string) {
  let soma = 0;
  for (let i = 0; i < id.length; i++) soma = (soma * 31 + id.charCodeAt(i)) >>> 0;
  return TONS[soma % TONS.length];
}

export default function CapaGerada({
  id,
  titulo,
  formato,
}: {
  id: string;
  titulo: string;
  formato: string;
}) {
  return (
    <span
      className="flex aspect-2/3 w-full flex-col justify-between p-3"
      style={{ background: corDe(id) }}
    >
      <span className="line-clamp-5 font-serif text-[13px] leading-[1.3] text-[#1f2430]/85">
        {titulo}
      </span>

      <span className="flex items-center gap-2">
        <span className="h-px flex-1 bg-[#1f2430]/20" />
        <span className="text-[9px] tracking-[0.1em] text-[#1f2430]/45 uppercase">
          {formato}
        </span>
      </span>
    </span>
  );
}
