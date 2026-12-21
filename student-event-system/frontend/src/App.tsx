import { BrowserRouter } from 'react-router-dom';
import { ToastContainer } from '@/components/ui/ToastContainer';
import { AppRoutes } from '@/routes/AppRoutes';
import { useAuthStore } from '@/store/authStore';

export function App() {
  const userId = useAuthStore((s) => s.user?.id ?? 'guest');

  return (
    <BrowserRouter>
      <ToastContainer />
      <AppRoutes key={userId} />
    </BrowserRouter>
  );
}

export default App;
