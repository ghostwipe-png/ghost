import type { FC } from "hono/jsx";

export const ToastHost: FC = () => {
  return (
    <div
      id="ghost-toast-host"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none max-w-sm"
    />
  );
};
