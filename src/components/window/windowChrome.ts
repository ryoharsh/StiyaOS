import { createContext, type PointerEventHandler, type ReactNode } from 'react';

export const WindowChromeContext = createContext<{
  instanceId: string;
  controls: ReactNode;
  titlePointerDown: PointerEventHandler<HTMLElement>;
  toggleMaximize: () => void;
  close: () => void;
  maximized: boolean;
} | null>(null);
