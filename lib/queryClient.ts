import { QueryClient } from "@tanstack/react-query";

/** Shared React Query client — clear on sign-out so cached API results do not leak across users. */
export const queryClient = new QueryClient();
