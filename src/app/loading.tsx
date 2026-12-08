export default function Loading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading page"
      className="mx-auto max-w-[1380px] px-4 py-12 sm:px-6 lg:px-8"
    >
      <div className="h-3 w-28 animate-pulse rounded bg-elevated" />
      <div className="mt-4 h-10 w-2/3 max-w-xl animate-pulse rounded bg-elevated" />
      <div className="mt-3 h-4 w-full max-w-2xl animate-pulse rounded bg-surface" />
      <div className="mt-10 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="h-64 animate-pulse rounded-card border border-line bg-surface"
          />
        ))}
      </div>
    </div>
  );
}
