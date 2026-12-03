import {AppShell} from '@astryxdesign/core/AppShell';
import {BreadcrumbItem, Breadcrumbs} from '@astryxdesign/core/Breadcrumbs';
import {HStack} from '@astryxdesign/core/HStack';
import {Layout, LayoutContent, LayoutHeader, LayoutPanel} from '@astryxdesign/core/Layout';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {AskSidebar} from './ask/AskSidebar';
import {AppNav} from './shell/AppNav';
import {ProjectsHome} from './screens/ProjectsHome';
import {ReviewDesk} from './screens/ReviewDesk';
import {StubScreen} from './screens/StubScreen';
import {hrefFor, screenLabel, useHashRoute, type Route} from './routes';
import {findSampleProject} from './sample';

export type ColorMode = 'light' | 'dark' | 'system';

const STEP: Record<string, string> = {
  'evaluation-centre': 'step 3',
  register: 'step 4',
  corridor: 'step 6',
  'knowledge-base': 'step 8',
  'model-hub': 'step 8',
  settings: 'step 8',
  'cross-doc-diff': 'a later "should" step',
  'audit-trail': 'a later step',
};

function Screen({route}: {route: Route}) {
  if (route.kind === 'workspace' && route.screen === 'projects') return <ProjectsHome />;
  if (route.kind === 'project' && route.screen === 'review-desk') return <ReviewDesk />;
  return <StubScreen title={screenLabel(route)} step={STEP[route.screen] ?? 'a later step'} />;
}

export function App({mode, onModeChange}: {mode: ColorMode; onModeChange: (m: ColorMode) => void}) {
  const route = useHashRoute();
  const project = route.kind === 'project' ? findSampleProject(route.projectId) : undefined;
  const projectName = route.kind === 'project' ? (project?.name ?? route.projectId) : undefined;
  const label = screenLabel(route);
  const contextLabel = route.kind === 'project' ? `${label} · ${projectName}` : label;

  return (
    <AppShell sideNav={<AppNav route={route} projectName={projectName} />}>
      <Layout
        header={
          <LayoutHeader hasDivider padding={3}>
            <HStack hAlign="between" vAlign="center" gap={3}>
              <Breadcrumbs>
                <BreadcrumbItem href={hrefFor({kind: 'workspace', screen: 'projects'})} isCurrent={route.kind === 'workspace' && route.screen === 'projects'}>
                  Projects
                </BreadcrumbItem>
                {route.kind === 'project' ? <BreadcrumbItem href={hrefFor({kind: 'project', projectId: route.projectId, screen: 'evaluation-centre'})}>{projectName}</BreadcrumbItem> : null}
                {route.kind === 'project' && project ? <BreadcrumbItem>{project.dpr}</BreadcrumbItem> : null}
                {!(route.kind === 'workspace' && route.screen === 'projects') ? <BreadcrumbItem isCurrent>{label}</BreadcrumbItem> : null}
              </Breadcrumbs>
              <SegmentedControl label="Colour theme" size="sm" value={mode} onChange={v => onModeChange(v as ColorMode)}>
                <SegmentedControlItem value="light" label="Light" />
                <SegmentedControlItem value="dark" label="Dark" />
                <SegmentedControlItem value="system" label="System" />
              </SegmentedControl>
            </HStack>
          </LayoutHeader>
        }
        content={
          <LayoutContent padding={5} label="Screen">
            <Screen route={route} />
          </LayoutContent>
        }
        end={
          <LayoutPanel width={380} hasDivider isScrollable={false} label="Ask Hyperion" role="complementary">
            <AskSidebar contextLabel={contextLabel} />
          </LayoutPanel>
        }
      />
    </AppShell>
  );
}
