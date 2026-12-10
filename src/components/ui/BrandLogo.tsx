interface BrandLogoProps {
  className?: string;
  onDark?: boolean;
}

export const BRAND_LOGO_SRC = '/assets/aistudio/Logo_d_inspection_qualit__AutoBarrier_7b56b200.png';

export function BrandLogo({ className = 'h-9 w-auto', onDark = false }: BrandLogoProps) {
  return (
    <span
      className={`inline-flex items-center shrink-0 ${
        onDark
          ? 'bg-white px-2.5 py-1 rounded-lg'
          : 'dark:bg-white dark:px-2 dark:py-0.5 dark:rounded-md'
      }`}
    >
      <img
        src={BRAND_LOGO_SRC}
        alt="AUTOBARRIER — Inspection · Contrôle · Qualité"
        className={`object-contain select-none ${className}`}
      />
    </span>
  );
}
