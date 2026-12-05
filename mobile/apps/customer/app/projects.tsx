/**
 * Old Projects-tab route (`/projects`), kept so existing links resolve: projects
 * are now a section opened from Home, at `/project` (docs/UX_IA.md §1).
 */
import { Redirect } from 'expo-router';

export default function ProjectsRedirect() {
  return <Redirect href="/project" />;
}
