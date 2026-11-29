import { useEffect } from 'react';
import { StoreProvider, useStore } from './ui/store';
import { Home, Setup } from './ui/screens/Home';
import { Certificate, MapScreen, WorldScreen } from './ui/screens/Map';
import { AssessmentScreen, LessonScreen, SessionScreen } from './ui/screens/Play';
import { GardenScreen } from './ui/screens/Garden';
import { ParentScreen } from './ui/screens/Parent';
import { stopSpeaking } from './audio/audio';

function Router() {
  const { screen, profile, go } = useStore();
  useEffect(() => () => stopSpeaking(), [screen]);
  // Child screens need a learner; fall back to the start screen otherwise.
  const needsProfile = !['home', 'setup', 'parent'].includes(screen.name);
  useEffect(() => { if (needsProfile && !profile) go({ name: 'home' }); }, [needsProfile, profile, go]);
  if (needsProfile && !profile) return null;
  switch (screen.name) {
    case 'home': return <Home />;
    case 'setup': return <Setup />;
    case 'assessment': return <AssessmentScreen />;
    case 'map': return <MapScreen />;
    case 'world': return <WorldScreen worldId={screen.world} />;
    case 'lesson': return <LessonScreen key={screen.lessonId} lessonId={screen.lessonId} />;
    case 'session': return <SessionScreen />;
    case 'garden': return <GardenScreen />;
    case 'parent': return <ParentScreen />;
    case 'certificate': return <Certificate worldId={screen.world} />;
  }
}

export default function App() {
  return <StoreProvider><Router /></StoreProvider>;
}
