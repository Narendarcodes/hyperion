import type {FindingSeverity} from '../sample';

/** Badge variant per severity: muted severity colours (UI-PLAN requirement 8). */
export const SEVERITY_VARIANT: Record<FindingSeverity, 'error' | 'warning' | 'info' | 'neutral'> = {
  Critical: 'error',
  Major: 'warning',
  Minor: 'info',
  Advisory: 'neutral',
};
