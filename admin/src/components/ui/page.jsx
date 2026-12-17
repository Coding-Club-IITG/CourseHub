import { Button } from "./button";
import { Input } from "./input";
import { FiSearch } from "react-icons/fi";
export function PageHeading({ title, count, description, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="flex items-center gap-3 flex-wrap font-bold text-[28px] sm:text-[32px] leading-tight tracking-tight">
          {title}
          {count != null && (
            <span className="bg-muted text-muted-foreground rounded-md text-base px-2 py-0.5 tracking-normal">
              {count}
            </span>
          )}
        </h1>
        {description && (
          <p className="mt-1.5 max-w-[680px] text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

export function FormFooter({ note, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4 sm:px-6">
      <p className="text-muted-foreground text-sm">{note}</p>
      {children}
    </div>
  );
}
export function FilterBar({ label, value, onChange, children }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3.5 max-[1100px]:flex-col max-[1100px]:items-stretch">
      <div className="relative min-[1101px]:max-w-[420px] min-[1101px]:flex-1">
        <FiSearch aria-hidden="true" className="absolute top-3 left-3 size-5" />
        <Input
          type="search"
          className="pl-10"
          placeholder={label}
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      <div className="flex items-center flex-wrap gap-2">{children}</div>
    </div>
  );
}
export function ModeSwitch({ options, value, onChange, disabled }) {
  return (
    <div className="flex w-fit flex-wrap gap-1 rounded-xl bg-muted p-1">
      {options.map(([id, text]) => (
        <Button
          key={id}
          type="button"
          size="sm"
          variant="ghost"
          disabled={disabled}
          aria-pressed={value === id}
          className="border border-transparent text-muted-foreground aria-pressed:border-border aria-pressed:text-foreground aria-pressed:bg-background"
          onClick={() => onChange(id)}
        >
          {text}
        </Button>
      ))}
    </div>
  );
}
export function EmptyState({ title, children }) {
  return (
    <div className="border-y py-12 px-4 text-center space-y-3" role="status">
      <h2 className="font-bold text-2xl">{title}</h2>
      {children}
    </div>
  );
}
