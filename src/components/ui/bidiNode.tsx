import type { ReactNode } from 'react';
import { BidiText } from './BidiText';

/**
 * Passes markup through unchanged and runs plain strings through BidiText.
 * Components call this on their text props so callers get bidi isolation
 * without thinking about it.
 */
export function bidi(node: ReactNode): ReactNode {
  return typeof node === 'string' ? <BidiText>{node}</BidiText> : node;
}
