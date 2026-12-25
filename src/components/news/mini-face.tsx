/** La cara de Don Rayo, en pequeño (aparte, para no cargar su sala de prensa donde solo hace falta la cara). */
export function MiniFace() {
  return (
    <svg viewBox="150 50 220 260" className="h-11 w-11 translate-y-1" aria-hidden>
      <path d="M168 150 C168 80 210 52 260 52 C310 52 352 80 352 150 L352 205 C352 268 310 304 260 304 C210 304 168 268 168 205 Z" fill="#f0bd96" />
      <path d="M166 175 C158 120 170 92 190 80 C182 110 184 140 190 172 Z M354 175 C362 120 350 92 330 80 C338 110 336 140 330 172 Z" fill="#cfcac2" />
      <g fill="none" stroke="#c99a22" strokeWidth="6"><rect x="196" y="152" width="54" height="40" rx="12" /><rect x="270" y="152" width="54" height="40" rx="12" /></g>
      <circle cx="224" cy="173" r="7" fill="#2a1d14" /><circle cx="296" cy="173" r="7" fill="#2a1d14" />
      <path d="M260 230 C246 222 222 222 206 236 C194 246 190 262 176 262 C190 276 220 262 236 252 C246 246 254 244 260 246 C266 244 274 246 284 252 C300 262 330 276 344 262 C330 262 326 246 314 236 C298 222 274 222 260 230 Z" fill="#ece8e0" />
    </svg>
  );
}
