import React from 'react';

interface HighlightTextProps {
  text: string;
  terms: string[];
  className?: string;
}

export const HighlightText: React.FC<HighlightTextProps> = ({ text, terms, className }) => {
  if (!text) return null;
  const cleanTerms = terms.map((t) => t.trim()).filter(Boolean);
  if (cleanTerms.length === 0) {
    return <span className={className}>{text}</span>;
  }

  const escaped = cleanTerms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        const isMatch = cleanTerms.some((t) => part.toLowerCase() === t.toLowerCase());
        return isMatch ? (
          <mark
            key={idx}
            className="rounded bg-vault-accent/20 px-0.5 text-vault-text ring-1 ring-vault-accent/35"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        );
      })}
    </span>
  );
};
