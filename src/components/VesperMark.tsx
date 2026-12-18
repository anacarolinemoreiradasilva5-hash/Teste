import React from 'react';

interface VesperMarkProps {
  className?: string;
  variant?: 'lavender' | 'white';
}

export const VesperMark: React.FC<VesperMarkProps> = ({
  className = 'w-6 h-6',
  variant = 'lavender',
}) => {
  const fill = variant === 'white' ? '#FFFFFF' : '#B48CFF';
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M24 4C15.163 4 8 11.163 8 20C8 29.8 19.6 40.7 23.15 43.75C23.64 44.17 24.36 44.17 24.85 43.75C28.4 40.7 40 29.8 40 20C40 11.163 32.837 4 24 4ZM24 30.5C18.201 30.5 13.5 25.799 13.5 20C13.5 15.86 15.9 12.28 19.38 10.58C17.28 12.42 16.05 15.15 16.32 18.22C16.82 23.85 21.74 28.12 27.38 27.95C30.28 27.86 32.83 26.6 34.58 24.66C32.87 28.12 28.76 30.5 24 30.5Z"
        fill={fill}
      />
      <path
        d="M25.2 10.5L26.75 15.25L31.5 16.8L26.75 18.35L25.2 23.1L23.65 18.35L18.9 16.8L23.65 15.25L25.2 10.5Z"
        fill={fill}
      />
    </svg>
  );
};
