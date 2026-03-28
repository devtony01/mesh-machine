import type { ReactNode } from 'react';

export type JobRenderer<T> = (job: T, index: number) => ReactNode;
