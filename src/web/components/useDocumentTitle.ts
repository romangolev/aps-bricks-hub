import { useEffect } from 'react';
import { PRODUCT_NAME } from '../../shared/brand.js';

export function useDocumentTitle(title: string | null) {
  useEffect(() => {
    if (title === null) {
      return;
    }
    const previous = document.title;
    document.title = title;
    return () => {
      document.title = previous;
    };
  }, [title]);
}

export function composeTitle(...parts: (string | undefined)[]): string {
  return [parts.filter(Boolean).join(' '), PRODUCT_NAME].join(' · ');
}
