import {useEffect, useState} from 'react';

/** Screen ids and labels exactly as named in UI-PLAN.md (owner requirement 3). */
export const WORKSPACE_SCREENS = [
  {id: 'projects', label: 'Projects'},
  {id: 'knowledge-base', label: 'Knowledge Base'},
  {id: 'model-hub', label: 'Model Hub'},
  {id: 'settings', label: 'Settings'},
] as const;

export const PROJECT_SCREENS = [
  {id: 'home', label: 'Project home'},
  {id: 'evaluation-centre', label: 'Evaluation Centre'},
  {id: 'corridor', label: 'Corridor'},
  {id: 'review-desk', label: 'Review Desk'},
  {id: 'cross-doc-diff', label: 'Cross-doc Diff'},
  {id: 'register', label: 'Register'},
  {id: 'letter', label: 'Observation letter'},
  {id: 'review-run', label: 'Review run'},
  {id: 'audit-trail', label: 'Audit trail'},
] as const;

export type WorkspaceScreenId = (typeof WORKSPACE_SCREENS)[number]['id'];
export type ProjectScreenId = (typeof PROJECT_SCREENS)[number]['id'];

export type Route =
  | {kind: 'workspace'; screen: WorkspaceScreenId}
  | {kind: 'project'; projectId: string; screen: ProjectScreenId};

const DEFAULT_ROUTE: Route = {kind: 'workspace', screen: 'projects'};

/** Hash routes: #/projects, #/model-hub, #/p/<projectId>/review-desk ... */
export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'p' && parts[1]) {
    const screen = PROJECT_SCREENS.find(s => s.id === parts[2])?.id ?? 'home';
    return {kind: 'project', projectId: decodeURIComponent(parts[1]), screen};
  }
  const ws = WORKSPACE_SCREENS.find(s => s.id === parts[0]);
  return ws ? {kind: 'workspace', screen: ws.id} : DEFAULT_ROUTE;
}

export function hrefFor(route: Route): string {
  return route.kind === 'workspace'
    ? `#/${route.screen}`
    : `#/p/${encodeURIComponent(route.projectId)}/${route.screen}`;
}

export function screenLabel(route: Route): string {
  const list = route.kind === 'workspace' ? WORKSPACE_SCREENS : PROJECT_SCREENS;
  return list.find(s => s.id === route.screen)?.label ?? '';
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
