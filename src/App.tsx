import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { TutorDrawer } from './components/ai/TutorDrawer';
import { AppShell } from './components/layout/AppShell';
import { ensureDefaultSnippets } from './db/helpers';
import { TutorProvider } from './hooks/useTutor';
import { ChallengeDetailPage } from './pages/ChallengeDetailPage';
import { DynamicLessonPage } from './pages/DynamicLessonPage';
import { DynamicModuleDetailPage } from './pages/DynamicModuleDetailPage';
import { HomePage } from './pages/HomePage';
import { LearnPage } from './pages/LearnPage';
import { LessonDetailPage } from './pages/LessonDetailPage';
import { PracticePage } from './pages/PracticePage';
import { ProfilePage } from './pages/ProfilePage';
import { PythonLabPage } from './pages/PythonLabPage';

export function App() {
  useEffect(() => {
    ensureDefaultSnippets();
  }, []);

  return (
    <BrowserRouter>
      <TutorProvider>
        <AppShell>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/learn" element={<LearnPage />} />
            <Route path="/learn/module/:moduleId" element={<DynamicModuleDetailPage />} />
            <Route
              path="/learn/module/:moduleId/lesson/:lessonId"
              element={<DynamicLessonPage />}
            />
            <Route path="/learn/:lessonId" element={<LessonDetailPage />} />
            <Route path="/practice" element={<PracticePage />} />
            <Route path="/practice/:challengeId" element={<ChallengeDetailPage />} />
            <Route path="/lab" element={<PythonLabPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
        <TutorDrawer />
      </TutorProvider>
    </BrowserRouter>
  );
}

export default App;
