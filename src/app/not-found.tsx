import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-svh place-content-center gap-3 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-muted-foreground">That address does not match any page.</p>
      <Link href="/" className="text-(--link) underline underline-offset-4">
        Back to the dashboard
      </Link>
    </main>
  );
}
