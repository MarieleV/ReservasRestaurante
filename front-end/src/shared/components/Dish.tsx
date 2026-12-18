/** Pratos vistos de cima, centrados em (0, 0) e com raio de até 20. */
const DISHES = [
  // Macarrão ao sugo com manjericão
  <>
    <circle r="18" fill="#efb84a" />
    <path
      d="M-13 -4a13 13 0 0 1 25 0M-13 5a13 13 0 0 0 26 -1M-8 -11a14 14 0 0 1 17 2M-9 11a14 14 0 0 0 17 0"
      fill="none"
      stroke="#d1922a"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path d="M-9 -3q1 -8 9 -7q9 0 9 8q1 9 -8 9q-11 1 -10 -10z" fill="#c2321f" />
    <path d="M0 0q-7 -1 -7 -7q7 0 7 7q1 -7 8 -6q0 6 -8 6z" fill="#3c7d3a" />
  </>,
  // Arroz, feijão, couve e laranja
  <>
    <path d="M-18 -2a18 18 0 0 1 18 -16v16z" fill="#f1e4c6" />
    <path d="M-12 -6l3 -1M-7 -12l2 2M-5 -5l3 -1M-3 -13l1 -2" stroke="#d3bf92" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M2 -18a18 18 0 0 1 16 16h-16z" fill="#5a2e1b" />
    <path d="M6 -11h.1M11 -7h.1M6 -5h.1M13 -3h.1" stroke="#8a5136" strokeWidth="3.4" strokeLinecap="round" />
    <path d="M-18 1h17v17q-5 0 -8 -3q-5 -1 -6 -5q-4 -4 -3 -9z" fill="#3c7d3a" />
    <path d="M-14 5l10 9M-8 4l4 5" stroke="#6aa84f" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="9" cy="9" r="8" fill="#e8862a" />
    <circle cx="9" cy="9" r="6" fill="#f6ae4c" />
    <path d="M9 3v12M3.800 6l10.400 6M14.200 6l-10.400 6" stroke="#e8862a" strokeWidth="1.200" />
  </>,
  // Salada com tomate
  <>
    <path
      d="M-17 2q-3 -9 5 -12q4 -8 12 -6q9 -2 12 5q8 4 5 12q0 9 -8 11q-6 7 -13 4q-10 0 -11 -8q-3 -2 -2 -6z"
      fill="#4f9140"
    />
    <path
      d="M-10 -3q2 -7 8 -5M2 -11q8 1 9 7M-9 9q4 4 10 2"
      fill="none"
      stroke="#9cc765"
      strokeWidth="3"
      strokeLinecap="round"
    />
    <circle cx="-6" cy="3" r="5" fill="#cf3a25" />
    <circle cx="6" cy="-3" r="5" fill="#cf3a25" />
    <circle cx="5" cy="9" r="4" fill="#cf3a25" />
    <path d="M-8 3h4M4 -3h4M3.500 9h3" stroke="#f3a58e" strokeWidth="1.800" strokeLinecap="round" />
  </>,
  // Salmão com aspargos e limão
  <>
    <path d="M-15 -11l21 -5M-15 -7l23 -5" stroke="#4f9140" strokeWidth="2.800" strokeLinecap="round" />
    <path d="M-16 1q8 -8 20 -6q11 1 13 6q-4 9 -17 9q-13 0 -16 -9z" fill="#ee7f55" />
    <path
      d="M-9 -1q3 4 1 9M-2 -3q3 5 1 12M5 -4q3 5 1 12"
      fill="none"
      stroke="#f9b696"
      strokeWidth="1.800"
      strokeLinecap="round"
    />
    <circle cx="9" cy="11" r="6" fill="#f2cf3b" />
    <circle cx="9" cy="11" r="4.200" fill="#fbeb9a" />
  </>,
]

export function Dish({ index }: { index: number }) {
  return DISHES[index % DISHES.length]
}
