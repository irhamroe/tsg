interface BrandLogoProps {
  size?: "sm" | "md" | "lg" | "xl";
  onDark?: boolean;
  className?: string;
}

export function BrandLogo({
  size = "md",
  onDark = false,
  className = "",
}: BrandLogoProps) {
  const sizeCls =
    size === "sm"
      ? "h-11 w-11 p-0.5"
      : size === "lg"
      ? "h-16 w-16 p-1"
      : size === "xl"
      ? "h-24 w-24 p-1.5"
      : "h-14 w-14 p-1";

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-xl ${
        onDark ? "bg-white/95 shadow-md shadow-cyan-500/20" : "bg-white"
      } ${sizeCls} ${className}`}
    >
      <img
        src="/logo-tsg.png"
        alt="Logo Tirta Sani Gemilang"
        className="h-full w-full object-contain"
      />
    </div>
  );
}
