import wordmark from '../assets/wordmark.svg';

/** The Streamline logo is its name. Give it a height; the width follows. */
export function Wordmark({ className = '' }: { className?: string }) {
  return <img src={wordmark} alt="Streamline" draggable={false} className={`w-auto ${className}`} />;
}
