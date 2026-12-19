import { AppRoutes } from '@/routes/AppRoutes';
import { ToastContainer } from '@/components/ui/ToastContainer';

export function App() {
  return (
    <>
      <ToastContainer />
      <AppRoutes />
    </>
  );
}

export default App;
