import Image from "next/image";

export default function Logo({ theme = "dark", showText = true }) {
  const themeClass = theme === "light" ? "hotel-logo--light" : "hotel-logo--dark";

  return (
    <span className={`hotel-logo ${themeClass}`} role="img" aria-label="Hotel Arunika">
      <Image
        className="hotel-logo__icon"
        src="/logo/arunika-mark.svg"
        width={44}
        height={44}
        alt=""
        aria-hidden="true"
      />
      {showText && <span className="hotel-logo__text">Hotel Arunika</span>}
    </span>
  );
}
