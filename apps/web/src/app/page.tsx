import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-svh max-w-5xl flex-col justify-center px-8 py-16 sm:px-16">
      <p className="mb-6 text-sm font-semibold tracking-wide text-[#805139]">Hinjewadi, Pune</p>
      <h1 className="border-t border-[#9eab9d] pt-7 text-6xl leading-none tracking-tight sm:text-8xl">
        People of Pune
      </h1>
      <p className="mt-7 max-w-md text-lg leading-relaxed">
        We’re building a virtual neighbourhood where Pune’s professional community can meet.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-6">
        <a className="primary" href="/hinjewadi">Explore Hinjewadi</a>
        <Link className="text-button" href="/account">Open member account</Link>
      </div>
    </main>
  );
}
