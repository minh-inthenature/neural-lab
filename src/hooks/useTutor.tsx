import { createContext, useContext, useState, type ReactNode } from 'react';
import type { TutorContext, TutorMode } from '../types/ai';

interface TutorState {
  isOpen: boolean;
  context: TutorContext;
  mode: TutorMode;
  initialPrompt?: string;
  openTutor: (ctx?: Partial<TutorContext>, prompt?: string) => void;
  closeTutor: () => void;
  setMode: (mode: TutorMode) => void;
  clearInitialPrompt: () => void;
}

const DEFAULT_CONTEXT: TutorContext = {
  source: 'general',
  title: 'Deep Learning Study Session',
};

const TutorReactContext = createContext<TutorState | null>(null);

export function TutorProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [context, setContext] = useState<TutorContext>(DEFAULT_CONTEXT);
  const [mode, setMode] = useState<TutorMode>('socratic');
  const [initialPrompt, setInitialPrompt] = useState<string | undefined>(undefined);

  const openTutor = (ctx?: Partial<TutorContext>, prompt?: string) => {
    setContext(ctx ? { ...DEFAULT_CONTEXT, ...ctx } : DEFAULT_CONTEXT);
    setInitialPrompt(prompt);
    setIsOpen(true);
  };

  const closeTutor = () => setIsOpen(false);
  const clearInitialPrompt = () => setInitialPrompt(undefined);

  return (
    <TutorReactContext.Provider
      value={{
        isOpen,
        context,
        mode,
        initialPrompt,
        openTutor,
        closeTutor,
        setMode,
        clearInitialPrompt,
      }}
    >
      {children}
    </TutorReactContext.Provider>
  );
}

export function useTutor(): TutorState {
  const ctx = useContext(TutorReactContext);
  if (!ctx) {
    throw new Error('useTutor must be used inside TutorProvider');
  }
  return ctx;
}
