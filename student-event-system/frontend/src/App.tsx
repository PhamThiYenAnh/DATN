import { BrowserRouter } from 'react-router-dom';
import { AppRoutes } from '@/routes/AppRoutes';
import { useAuthStore } from '@/store/authStore';
import { DnuAntdProvider } from '@/theme/DnuAntdProvider';

export function App() {
  const userId = useAuthStore((s) => s.user?.id ?? 'guest');

  return (
    <DnuAntdProvider>
      <BrowserRouter>
        <AppRoutes key={userId} />
      </BrowserRouter>
    </DnuAntdProvider>
  );
}

export default App;
