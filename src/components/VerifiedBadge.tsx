import React from 'react';

interface VerifiedBadgeProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  variant?: 'default' | 'super_admin';
  className?: string;
}

export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({
  size = 'sm',
  variant = 'default',
  className = '',
}) => {
  const isSuperAdmin = variant === 'super_admin';
  const dim =
    size === 'xs'
      ? isSuperAdmin
        ? 'w-4 h-4'
        : 'w-3.5 h-3.5'
      : size === 'md'
        ? isSuperAdmin
          ? 'w-5 h-5'
          : 'w-4 h-4'
        : size === 'lg'
          ? isSuperAdmin
            ? 'w-6 h-6'
            : 'w-5 h-5'
          : isSuperAdmin
            ? 'w-4 h-4'
            : 'w-3.5 h-3.5';

  if (isSuperAdmin) {
    return (
      <span
        title="সুপার অ্যাডমিন · বিশেষ Blue Verified"
        aria-label="সুপার অ্যাডমিন বিশেষ Blue Verified অ্যাকাউন্ট"
        className={`inline-flex items-center justify-center shrink-0 align-middle drop-shadow-[0_1px_2px_rgba(29,155,240,0.35)] ${className}`}
      >
        <svg viewBox="0 0 28 28" className={dim} fill="none" aria-hidden="true">
          {/* Crown Accent */}
          <path
            d="M8.5 6.2L10.4 3.2L14 5.4L17.6 3.2L19.5 6.2H8.5Z"
            fill="#F59E0B"
            stroke="#D97706"
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
          {/* Gold Outer Starburst Ring */}
          <circle cx="14" cy="16.2" r="9.8" fill="#F59E0B" />
          {/* Royal Blue Verified Seal */}
          <path
            d="M23.5 16.2c0-1.3-.72-2.42-1.76-2.96.13-.36.2-.74.2-1.15 0-1.81-1.4-3.28-3.13-3.28-.39 0-.76.07-1.1.2-.51-1.1-1.58-1.85-2.82-1.85s-2.31.75-2.82 1.85c-.34-.13-.71-.2-1.1-.2-1.73 0-3.13 1.47-3.13 3.28 0 .41.07.79.19 1.15-1.04.54-1.76 1.66-1.76 2.96 0 1.23.64 2.3 1.6 2.86-.02.14-.03.28-.03.42 0 1.81 1.4 3.28 3.13 3.28.39 0 .76-.07 1.1-.2.51 1.09 1.58 1.85 2.82 1.85 1.24 0 2.31-.76 2.82-1.85.34.13.71.2 1.1.2 1.73 0 3.13-1.47 3.13-3.28 0-.14-.01-.28-.03-.42.95-.56 1.6-1.63 1.6-2.86z"
            fill="#0EA5E9"
            stroke="#FFFFFF"
            strokeWidth="0.8"
          />
          {/* Inner Highlight Arc */}
          <circle cx="14" cy="16.2" r="6.7" fill="#1D9BF0" />
          {/* Crisp White Checkmark */}
          <path
            d="M11.1 16.35L13.05 18.3L17.2 13.7"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  return (
    <span
      title="Blue Verified অ্যাকাউন্ট"
      aria-label="Blue Verified অ্যাকাউন্ট"
      className={`inline-flex items-center justify-center shrink-0 align-middle ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className={`${dim} text-[#1D9BF0]`}
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.71-3.998-3.818-3.998-.47 0-.92.084-1.336.25C14.818 2.415 13.51 1.5 12 1.5s-2.816.917-3.437 2.25c-.415-.165-.866-.25-1.336-.25-2.11 0-3.818 1.79-3.818 4 0 .494.083.964.237 1.4-1.272.65-2.147 2.018-2.147 3.6 0 1.495.782 2.798 1.942 3.486-.02.17-.032.34-.032.514 0 2.21 1.708 4 3.818 4 .47 0 .92-.086 1.335-.25.62 1.334 1.926 2.25 3.437 2.25 1.512 0 2.818-.916 3.437-2.25.415.163.865.248 1.336.248 2.11 0 3.818-1.79 3.818-4 0-.174-.012-.344-.033-.513 1.158-.687 1.943-1.99 1.943-3.484zm-6.616-3.334l-4.334 6.5c-.145.217-.382.334-.625.334-.143 0-.288-.04-.416-.126l-.115-.094-2.415-2.415c-.293-.293-.293-.768 0-1.06s.768-.294 1.06 0l1.77 1.767 3.825-5.74c.23-.345.696-.436 1.04-.207.346.23.44.696.21 1.04z" />
      </svg>
    </span>
  );
};
