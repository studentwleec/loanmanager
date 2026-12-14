export default function AppLoading() {
  return (
    <div className="animate-pulse space-y-5" aria-label="Cargando">
      <div className="h-8 w-56 rounded-lg bg-slate-200/70" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="card card-pad h-24">
            <div className="h-3 w-24 rounded bg-slate-200/70" />
            <div className="mt-4 h-6 w-32 rounded bg-slate-200/70" />
          </div>
        ))}
      </div>
      <div className="card h-72" />
    </div>
  );
}
