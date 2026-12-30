import { createContext, useContext } from 'react';
import type { AppState } from '../../shared/types';
import type { Team } from '../../shared/schemas';

export type Page = 'dashboard' | 'sprints' | 'settings';

export interface AppContextValue {
  state: AppState;
  team: Team | null;
  /** Changes whenever stored data may have changed, so that pages load again. */
  dataVersion: number;
  refresh: () => Promise<void>;
  goTo: (page: Page) => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) {
    throw new Error('AppContext is missing.');
  }
  return value;
}
