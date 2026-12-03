import {SideNav, SideNavHeading, SideNavItem, SideNavSection} from '@astryxdesign/core/SideNav';
import {Text} from '@astryxdesign/core/Text';
import {PROJECT_SCREENS, WORKSPACE_SCREENS, hrefFor, type Route} from '../routes';

/** Two-level navigation: WORKSPACE always, PROJECT only when a project is open. */
export function AppNav({route, projectName}: {route: Route; projectName?: string}) {
  const activeWorkspace = route.kind === 'workspace' ? route.screen : 'projects';
  return (
    <SideNav
      header={
        <SideNavHeading
          heading="Hyperion"
          subheading="NHAI DPR Evaluation Centre"
          // Text-only brand tile: NHAI logo use is not yet permitted.
          icon={<span className="hy-brand-tile" aria-hidden="true">NHAI</span>}
          headingHref="#/projects"
        />
      }
      footer={<Text type="supporting" color="secondary">Local-only · Sample data</Text>}>
      <SideNavSection title="Workspace">
        {WORKSPACE_SCREENS.map(s => (
          <SideNavItem
            key={s.id}
            label={s.label}
            href={hrefFor({kind: 'workspace', screen: s.id})}
            isSelected={route.kind === 'workspace' ? activeWorkspace === s.id : false}
          />
        ))}
      </SideNavSection>
      {route.kind === 'project' ? (
        <SideNavSection title="Project" subtitle={projectName}>
          {PROJECT_SCREENS.map(s => (
            <SideNavItem
              key={s.id}
              label={s.label}
              href={hrefFor({kind: 'project', projectId: route.projectId, screen: s.id})}
              isSelected={route.screen === s.id}
            />
          ))}
        </SideNavSection>
      ) : null}
    </SideNav>
  );
}
