/// <reference types="@google/model-viewer" />

import type { DetailedHTMLProps, HTMLAttributes } from 'react';

declare global {
  namespace JSX {
    interface IntrinsicElements {
      'model-viewer': DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> &
        Partial<globalThis.HTMLElementTagNameMap['model-viewer']>;
    }
  }
}
