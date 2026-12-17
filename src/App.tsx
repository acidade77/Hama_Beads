import { useRoute } from './hooks/useRoute';
import { HomePage } from './pages/HomePage';
import { ProjectShell } from './pages/ProjectShell';

export default function App() {
  const route = useRoute();
  if (route.name === 'home' || !route.projectId) return <HomePage />;
  return <ProjectShell route={route.name} projectId={route.projectId} />;
}
