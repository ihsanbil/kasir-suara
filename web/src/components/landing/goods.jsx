/** Gambar barang warung, digambar sendiri sebagai SVG supaya ringan dan tajam di semua layar. */
const ART = {
  kopi: (
    <>
      <g className="lp-uap" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round">
        <path d="M25 17c-3-4 3-6 0-11" />
        <path d="M35 17c-3-4 3-6 0-11" />
      </g>
      <path d="M46 28h5a7 7 0 0 1 0 15h-6" fill="none" stroke="#fff" strokeWidth="4" />
      <path d="M13 22h34v18a13 13 0 0 1-13 13h-8a13 13 0 0 1-13-13z" fill="#fff" />
      <ellipse cx="30" cy="23" rx="15" ry="4" fill="#5a2f17" />
      <path d="M13 34h34v6H13z" fill="#b8321b" />
      <ellipse cx="30" cy="55" rx="22" ry="3.5" fill="#e4ebe8" />
    </>
  ),
  esteh: (
    <>
      <path d="M36 4l-5 30" stroke="#b8321b" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M16 13h32l-4 45H20z" fill="#fff" opacity=".75" />
      <path d="M17.200 21h29.600L43.600 56H20.400z" fill="#c4641c" />
      <rect x="22" y="24" width="10" height="10" rx="2" fill="#fff" opacity=".5" transform="rotate(-12 27 29)" />
      <rect x="33" y="29" width="9" height="9" rx="2" fill="#fff" opacity=".45" transform="rotate(16 37 33)" />
      <path d="M22 40l1.500 13" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" opacity=".5" />
    </>
  ),
  gorengan: (
    <>
      <path d="M12 34c-2-9 6-15 13-12 3-8 16-8 18 0 8-2 13 6 9 13z" fill="#d9851c" />
      <path d="M20 30c4-3 7 1 11-2s7 2 12-1" fill="none" stroke="#a75c0c" strokeWidth="2.500" strokeLinecap="round" />
      <circle cx="25" cy="25" r="1.800" fill="#3f8a3a" />
      <circle cx="38" cy="22" r="1.800" fill="#3f8a3a" />
      <circle cx="46" cy="30" r="1.600" fill="#b8321b" />
      <path d="M6 36h52l-6 17a5 5 0 0 1-5 3H17a5 5 0 0 1-5-3z" fill="#fff" />
      <path d="M8 41h48l-1.400 4H9.400z" fill="#0e5a4a" />
    </>
  ),
  migoreng: (
    <>
      <path d="M12 8l4 3 4-3 4 3 4-3 4 3 4-3 4 3 4-3 4 3 4-3v48l-4-3-4 3-4-3-4 3-4-3-4 3-4-3-4 3-4-3-4 3z" fill="#b8321b" />
      <path d="M12 17h40v7H12z" fill="#f4b400" />
      <circle cx="32" cy="38" r="12" fill="#fff" />
      <g fill="none" stroke="#e59a12" strokeWidth="2.500" strokeLinecap="round">
        <path d="M23 36c3-4 6 3 9 0s6 3 9 0" />
        <path d="M23 41c3-4 6 3 9 0s6 3 9 0" />
        <path d="M26 46c2-3 4 2 6 0s4 2 6 0" />
      </g>
    </>
  ),
  telur: (
    <>
      <ellipse cx="22" cy="33" rx="10" ry="13" fill="#e3a878" />
      <ellipse cx="42" cy="33" rx="10" ry="13" fill="#d9976a" />
      <ellipse cx="32" cy="30" rx="11" ry="15" fill="#f0bd92" />
      <ellipse cx="28" cy="23" rx="3" ry="5" fill="#fff" opacity=".5" />
      <path d="M6 38h52l-5 15a5 5 0 0 1-5 3H16a5 5 0 0 1-5-3z" fill="#0e5a4a" />
      <path d="M14 44h36M16 50h32" stroke="#fff" strokeWidth="2" opacity=".45" />
    </>
  ),
  kerupuk: (
    <>
      <rect x="14" y="16" width="36" height="42" rx="7" fill="#fff" opacity=".8" />
      <g fill="none" stroke="#e7a23c" strokeWidth="3.500">
        <circle cx="25" cy="48" r="5.500" />
        <circle cx="39" cy="47" r="5.500" />
        <circle cx="32" cy="37" r="5.500" />
        <circle cx="23" cy="29" r="5" />
        <circle cx="41" cy="30" r="5" />
      </g>
      <rect x="11" y="8" width="42" height="10" rx="4" fill="#b8321b" />
    </>
  ),
  nasiuduk: (
    <>
      <path d="M32 8c9 5 20 24 22 42H10C12 32 23 13 32 8z" fill="#3f8a3a" />
      <path d="M32 8c3 8 5 26 4 42H10C12 32 23 13 32 8z" fill="#2f6f34" />
      <path d="M22 30c6 3 14 3 21 0" fill="none" stroke="#f4b400" strokeWidth="3" strokeLinecap="round" />
      <path d="M32 9l-2 7 5-1z" fill="#d9b27a" />
      <ellipse cx="32" cy="53" rx="26" ry="4.500" fill="#fff" />
    </>
  ),
  air: (
    <>
      <rect x="25" y="4" width="14" height="8" rx="2" fill="#1d6fb8" />
      <path d="M26 12h12c0 5 7 6 7 13v28a5 5 0 0 1-5 5H24a5 5 0 0 1-5-5V25c0-7 7-8 7-13z" fill="#bfe3f7" />
      <path d="M19 30h26v14H19z" fill="#1d6fb8" />
      <path d="M32 32.500c3 3.500 4 5 4 6.500a4 4 0 0 1-8 0c0-1.500 1-3 4-6.500z" fill="#fff" />
      <path d="M24 22v5M24 47v6" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" />
    </>
  ),
}

export function GoodsArt({ id, className }) {
  return (
    <svg viewBox="0 0 64 62" className={className} aria-hidden="true">
      {ART[id]}
    </svg>
  )
}
