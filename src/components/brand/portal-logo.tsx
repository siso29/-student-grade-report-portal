import Image from "next/image";

export function PortalLogo({
  size = 56,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <Image
      src="/portal-logo.png"
      alt=""
      width={size}
      height={size}
      sizes={`${size}px`}
      className={className}
      loading="eager"
    />
  );
}
