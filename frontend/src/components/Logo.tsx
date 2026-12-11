/** The PDF Toolbox mark: a page with a folded corner and a "convert" arrow. Colours follow the theme. */
function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg
      className="logo-mark"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role="img"
      aria-label="PDF Toolbox logo"
    >
      <rect width="64" height="64" rx="15" fill="var(--accsolid)" />
      <path d="M19 9h19l11 11v33a4 4 0 0 1-4 4H19a4 4 0 0 1-4-4V13a4 4 0 0 1 4-4z" fill="var(--surf)" />
      <path d="M38 9v11h11z" fill="var(--chipon)" />
      <path
        d="M23 31l8 8-8 8M33 31l8 8-8 8"
        fill="none"
        stroke="var(--accsolid)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default Logo;
