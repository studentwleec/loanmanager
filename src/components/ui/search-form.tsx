import { Search } from "lucide-react";

export function SearchForm({
  action,
  placeholder,
  defaultValue,
  extra,
}: {
  action: string;
  placeholder: string;
  defaultValue?: string;
  extra?: React.ReactNode;
}) {
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-0 flex-1 sm:max-w-xs">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          name="q"
          defaultValue={defaultValue}
          placeholder={placeholder}
          className="field pl-9"
          aria-label={placeholder}
        />
      </div>
      {extra}
      <button type="submit" className="btn-secondary btn-sm">
        Buscar
      </button>
    </form>
  );
}
