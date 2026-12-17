import Masthead from "./masthead";
export default function AccessPage({ children }) {
  return (
    <>
      <Masthead />
      <main className="mx-auto w-full max-w-[458px] px-4 py-10 sm:px-5 sm:pt-[12vh]">
        <div className="space-y-5 rounded-xl border border-t-[5px] border-t-brand bg-background p-5 sm:p-8">
          {children}
        </div>
      </main>
    </>
  );
}
