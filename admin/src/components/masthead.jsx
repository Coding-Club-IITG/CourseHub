export default function Masthead({ children }) {
  return (
    <header className="col-span-full flex min-h-16 md:min-h-18 items-center gap-2 md:gap-3 bg-black text-white px-4 md:px-8">
      <strong className="text-xl md:text-2xl">CourseHub</strong>
      <span className="text-brand">Admin</span>
      {children}
    </header>
  );
}
