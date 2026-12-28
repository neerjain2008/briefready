import { BriefReadyWorkspace } from "@/components/BriefReadyWorkspace";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      {/* Swiss Editorial Masthead */}
      <header className="border-b border-ink bg-paper">
        <div className="mx-auto flex w-full max-w-[1360px] flex-wrap items-baseline justify-between gap-2 px-3 py-3.5 sm:gap-3 sm:px-6 sm:py-5 lg:px-8">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 sm:gap-x-4">
            <h1 className="text-[26px] font-bold leading-none tracking-[-0.03em] text-ink sm:text-[32px]">
              BriefReady<span className="text-vermilion">.</span>
            </h1>
            <p className="font-serif text-[15px] italic text-charcoal sm:text-[16px]">
              Clarity before code.
            </p>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted sm:text-[11px]">
            Hack the Future 2027 · Round 2 MVP · Team ByteSizedBrain
          </p>
        </div>
      </header>

      <main className="flex-1">
        <BriefReadyWorkspace />
      </main>

      {/* Quiet Editorial Footer — Round 3 Roadmap & Attribution */}
      <footer className="mt-10 border-t border-rule bg-paper">
        <div className="mx-auto grid w-full max-w-[1360px] grid-cols-1 gap-4 px-4 py-6 text-[12px] text-muted sm:px-6 md:grid-cols-12 lg:px-8">
          <div className="md:col-span-6">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink">
              BriefReady · Team ByteSizedBrain (Neer &amp; Janhavi)
            </p>
            <p className="mt-1 leading-relaxed">
              Quote checks verify phrase presence in the original text — they do not guarantee
              interpretation accuracy. Human review stays essential.
            </p>
          </div>
          <div className="md:col-span-6 md:text-right">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-vermilion">
              Planned for Round 3
            </p>
            <p className="mt-1 leading-relaxed">
              Interactive source highlighting · Dedicated contradiction detection · Question
              priority ranking &amp; Markdown export
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
