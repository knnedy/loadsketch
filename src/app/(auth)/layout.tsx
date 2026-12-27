import "@/features/auth/components/auth-backdrop.css";

// One narrow column with nothing beside it, so the form is the page.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative isolate flex flex-1 flex-col overflow-hidden">
      <div aria-hidden className="auth-backdrop">
        {[1, 2, 3, 4, 5].map((fold) => (
          <div key={fold} className="auth-fold" />
        ))}
      </div>
      <main className="flex flex-1 justify-center px-5 py-14 sm:items-center">
        <div className="w-full max-w-88">{children}</div>
      </main>
    </div>
  );
}
