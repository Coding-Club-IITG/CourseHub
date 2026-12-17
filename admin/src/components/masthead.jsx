import { ThemeButton } from "../../../ui/navigation";

export default function Masthead({ children }) {
  return (
    <header className="col-span-full sticky top-0 z-30 flex min-h-16 md:min-h-18 items-center gap-2 md:gap-3 bg-black text-white px-4 md:px-8">
      <strong className="text-2xl md:text-[28px] tracking-tight font-black">
        CourseHub
      </strong>
      <span className="text-brand font-bold">Admin</span>
      {children ?? <ThemeButton />}
    </header>
  );
}
