import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppRouter } from "@/router";
import { useAuthStore } from "@/store/auth.store";
import { v2TokenStorage } from "@/api/v2";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  // Prevent cross-account query/token leakage when logging out or switching users.
  useEffect(() => {
    if (!isAuthenticated) {
      queryClient.clear();
      v2TokenStorage.clearToken();
    }
  }, [isAuthenticated, userId]);

  return (
    <QueryClientProvider client={queryClient}>
      <AppRouter />
    </QueryClientProvider>
  );
}

export default App;
