/// A marca: o marcador de página em caneta azul e o nome numa linha só, em
/// letra de forma — é o app se apresentando, não uma anotação.
export default function Assinatura() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        aria-hidden="true"
        width="16"
        height="24"
        viewBox="0 0 24 36"
        className="shrink-0"
      >
        <path d="M0 0h24v36l-12-9-12 9z" fill="var(--acento)" />
      </svg>
      <span className="t-pagina text-tinta max-[420px]:sr-only">Eslen Books</span>
    </span>
  );
}
