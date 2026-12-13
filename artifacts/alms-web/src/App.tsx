import { useEffect, useState, type ReactNode } from 'react';
import { Download, Copy, Bookmark, CheckCircle2, ShieldAlert, Briefcase, Moon, Lock, ChevronDown, Check, Github, ArrowRight } from 'lucide-react';

const APK = 'https://github.com/mechseiko/Alms/releases/latest/download/alms.apk';
const RELEASES = 'https://github.com/mechseiko/Alms/releases';
const TEAL = '#0F4C4A';
const GOLD = '#C9A227';
const OFF = '#F7F9F8';

function Logo({ size = 40, tile = true }: { size?: number; tile?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-label="Alms logo" role="img">
      {tile && <rect width="120" height="120" rx="28" fill={TEAL} />}
      <circle cx="60" cy="48" r="22" stroke={GOLD} strokeWidth="6.5" />
      <path d="M60 56.5C60 56.5 49.5 50.2 49.5 44.3C49.5 41.1 52 38.8 55 38.8C57.1 38.8 58.9 40 60 41.7C61.1 40 62.9 38.8 65 38.8C68 38.8 70.5 41.1 70.5 44.3C70.5 50.2 60 56.5 60 56.5Z" fill={GOLD} />
      <path d="M24 64C24 64 26 84 44 92L56 95C58 95.5 59.5 94 59.5 92V87C59.5 85.2 58.2 83.8 56.5 83.4L46.5 81C38.5 79 34 72.5 33 64C32.7 61.5 30.5 60 28 60.2C25.6 60.5 23.8 62.1 24 64Z" fill={GOLD} />
      <path d="M96 64C96 64 94 84 76 92L64 95C62 95.5 60.5 94 60.5 92V87C60.5 85.2 61.8 83.8 63.5 83.4L73.5 81C81.5 79 86 72.5 87 64C87.3 61.5 89.5 60 92 60.2C94.4 60.5 96.2 62.1 96 64Z" fill={GOLD} />
    </svg>
  );
}

function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll('.reveal');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0.12 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

function DownloadButton({ id, big = false }: { id: string; big?: boolean }) {
  return (
    <a href={APK} data-testid={`button-download-${id}`}
      className={`group inline-flex items-center justify-center gap-2.5 rounded-full font-semibold transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.98] ${big ? 'px-8 py-4 text-base' : 'px-5 py-2.5 text-sm'}`}
      style={{ background: GOLD, color: TEAL, boxShadow: '0 10px 24px -10px rgba(201,162,39,.6)' }}>
      <Download className={big ? 'h-5 w-5' : 'h-4 w-4'} strokeWidth={2.4} />
      Download APK
    </a>
  );
}

function Eyebrow({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return (
    <p className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em]" style={{ color: light ? GOLD : TEAL }}>
      <span className="h-px w-6" style={{ background: GOLD }} />{children}
    </p>
  );
}

function PhoneMock() {
  const [copied, setCopied] = useState(false);
  const items = [
    { name: 'Mama Ada', note: 'Surgery support for her son', acct: '0123 4567 89', bank: 'GTBank', time: '2h ago' },
    { name: 'Tunde O.', note: 'School fees, final term', acct: '2087 3341 56', bank: 'Opay', time: '5h ago' },
  ];
  return (
    <div className="floaty relative mx-auto w-[270px] rounded-[2.4rem] p-2.5" style={{ background: TEAL, boxShadow: '0 40px 80px -30px rgba(15,76,74,.55)' }}>
      <div className="overflow-hidden rounded-[1.9rem]" style={{ background: OFF }}>
        <div className="flex items-center gap-2 px-4 pb-3 pt-5">
          <Logo size={26} />
          <div>
            <p className="text-[13px] font-bold" style={{ color: TEAL }}>Today</p>
            <p className="text-[10px]" style={{ color: TEAL, opacity: .6 }}>2 donation requests found</p>
          </div>
        </div>
        <div className="space-y-2.5 px-3 pb-5">
          {items.map((it, i) => (
            <div key={it.name} className="rounded-2xl bg-white/70 p-3" style={{ border: `1px solid rgba(15,76,74,.1)` }}>
              <div className="flex justify-between text-[11px]">
                <span className="font-semibold" style={{ color: TEAL }}>{it.name}</span>
                <span style={{ color: TEAL, opacity: .5 }}>{it.time}</span>
              </div>
              <p className="mt-0.5 text-[10px]" style={{ color: TEAL, opacity: .7 }}>{it.note}</p>
              <div className="mt-2 flex items-center justify-between rounded-xl px-2.5 py-2" style={{ background: 'rgba(15,76,74,.06)' }}>
                <div>
                  <p className="font-mono text-[12px] font-semibold tracking-wide" style={{ color: TEAL }}>{it.acct}</p>
                  <p className="text-[9px]" style={{ color: TEAL, opacity: .6 }}>{it.bank}</p>
                </div>
                <button type="button" data-testid={`button-mock-copy-${i}`}
                  onClick={() => { if (i === 0) { setCopied(true); setTimeout(() => setCopied(false), 1600); } }}
                  className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold"
                  style={{ background: i === 0 ? GOLD : 'transparent', color: TEAL, border: i === 0 ? 'none' : `1px solid rgba(15,76,74,.2)` }}>
                  {i === 0 && copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {i === 0 && copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const features = [
  { icon: Copy, t: 'One-tap copy', d: 'Account number, bank and name, copied in one touch. Paste straight into your banking app.' },
  { icon: Bookmark, t: 'Save donations', d: 'Keep a request past its 24 hours, until payday or until you are ready.' },
  { icon: CheckCircle2, t: 'Mark as donated', d: 'A quiet record of who you have already helped, so you never send twice by accident.' },
  { icon: ShieldAlert, t: 'Duplicate account warning', d: 'When the same account number appears under different names or stories, Alms flags it as a possible scam.' },
  { icon: Briefcase, t: 'WhatsApp Business', d: 'Reads Statuses from WhatsApp and WhatsApp Business alike.' },
  { icon: Moon, t: 'Dark mode', d: 'Easy on the eyes for late-night scrolling.' },
];

const faqs = [
  { q: 'How do I install an APK?', a: 'Tap Download APK. When the download finishes, open the file. If Android asks, allow "Install unknown apps" for your browser (Chrome, for example) in Settings, then go back and tap Install. That is all.' },
  { q: 'Why does Alms ask for folder access?', a: 'WhatsApp keeps Statuses you have viewed in a folder on your phone. Alms needs permission to read that one folder so it can find donation flyers. It does not read your chats, contacts or other files.' },
  { q: 'Is Alms free?', a: 'Yes. Completely free, with no ads, no subscriptions and no account to create.' },
  { q: 'Does it work with WhatsApp Business?', a: 'Yes. Alms reads Statuses from both WhatsApp and WhatsApp Business.' },
];

function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="divide-y" style={{ borderColor: 'rgba(15,76,74,.12)' }}>
      {faqs.map((f, i) => (
        <div key={f.q} className="border-t py-1" style={{ borderColor: 'rgba(15,76,74,.12)' }}>
          <button type="button" data-testid={`button-faq-${i}`} onClick={() => setOpen(open === i ? null : i)}
            className="flex w-full items-center justify-between gap-4 py-4 text-left text-[17px] font-semibold" style={{ color: TEAL }}>
            {f.q}
            <ChevronDown className="h-5 w-5 shrink-0 transition-transform duration-300" style={{ transform: open === i ? 'rotate(180deg)' : 'none', color: GOLD }} />
          </button>
          <div className="grid transition-all duration-300" style={{ gridTemplateRows: open === i ? '1fr' : '0fr' }}>
            <p className="overflow-hidden pr-8 text-[15px] leading-relaxed" style={{ color: TEAL, opacity: .75 }}>
              <span className="block pb-5">{f.a}</span>
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

function Landing() {
  useReveal();
  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden" style={{ background: OFF, color: TEAL }}>
      <header className="sticky top-0 z-30 backdrop-blur-md" style={{ background: 'rgba(247,249,248,.85)', borderBottom: '1px solid rgba(15,76,74,.08)' }}>
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3">
          <a href="#top" className="flex items-center gap-2.5" data-testid="link-home">
            <Logo size={34} />
            <span className="text-lg font-bold tracking-tight">Alms</span>
          </a>
          <DownloadButton id="nav" />
        </div>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="mx-auto grid max-w-5xl items-center gap-12 px-5 pb-20 pt-12 md:grid-cols-[1.15fr_1fr] md:pt-20">
          <div className="reveal">
            <Eyebrow>Free Android app. Works offline.</Eyebrow>
            <h1 className="text-[2.6rem] font-bold leading-[1.05] tracking-[-0.03em] md:text-6xl">
              Never lose a donation request <span style={{ color: GOLD }}>again.</span>
            </h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed" style={{ opacity: .78 }}>
              Alms collects the donation flyers from your WhatsApp Statuses and keeps the account details ready to copy.
            </p>
            <div className="mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <DownloadButton id="hero" big />
              <a href={RELEASES} data-testid="link-releases-hero" className="inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline" style={{ opacity: .75 }}>
                All releases <ArrowRight className="h-4 w-4" />
              </a>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-sm" style={{ opacity: .7 }}>
              {['Nothing uploaded', 'No account needed', 'Never moves money'].map((t) => (
                <li key={t} className="flex items-center gap-1.5"><Check className="h-4 w-4" style={{ color: GOLD }} />{t}</li>
              ))}
            </ul>
          </div>
          <div className="reveal" style={{ transitionDelay: '.15s' }}><PhoneMock /></div>
        </section>

        {/* Problem */}
        <section className="px-5 py-24" style={{ background: TEAL, color: OFF }}>
          <div className="mx-auto max-w-3xl">
            <div className="reveal"><Eyebrow light>The problem</Eyebrow></div>
            <h2 className="reveal text-3xl font-bold leading-tight tracking-tight md:text-5xl">
              You saw the flyer. You meant to give. <span style={{ color: GOLD }}>Then it was gone.</span>
            </h2>
            <div className="reveal mt-10 grid gap-8 md:grid-cols-2" style={{ opacity: .85 }}>
              <p className="text-lg leading-relaxed">Donation requests on WhatsApp Status disappear after 24 hours. By the time payday arrives, you cannot remember whose friend was raising money for surgery, or which account number it was.</p>
              <div className="rounded-2xl p-6" style={{ border: '1px solid rgba(201,162,39,.35)' }}>
                <div className="flex items-baseline gap-2"><span className="text-6xl font-bold" style={{ color: GOLD }}>24</span><span className="text-lg">hours</span></div>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full" style={{ background: 'rgba(247,249,248,.15)' }}>
                  <div className="h-full w-[83%] rounded-full" style={{ background: GOLD }} />
                </div>
                <p className="mt-3 text-sm" style={{ opacity: .7 }}>That is all the time a Status lives. Alms gives the good intention a little longer.</p>
              </div>
            </div>
          </div>
        </section>

        {/* How */}
        <section className="mx-auto max-w-5xl px-5 py-24">
          <div className="reveal"><Eyebrow>How it works</Eyebrow></div>
          <h2 className="reveal max-w-xl text-3xl font-bold tracking-tight md:text-4xl">Three steps. No setup to speak of.</h2>
          <ol className="mt-12 grid gap-px overflow-hidden rounded-3xl md:grid-cols-3" style={{ background: 'rgba(15,76,74,.12)' }}>
            {[
              ['Open Alms.', 'It quietly looks through the Statuses you have already watched.'],
              ['See today\u2019s donations.', 'Flyers with account details are gathered into one calm list.'],
              ['Copy the account details.', 'One tap, then paste into your bank app and send.'],
            ].map(([t, d], i) => (
              <li key={t} className="reveal p-7" style={{ background: OFF, transitionDelay: `${i * 0.1}s` }} data-testid={`step-${i + 1}`}>
                <span className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold" style={{ background: GOLD, color: TEAL }}>{i + 1}</span>
                <h3 className="mt-6 text-xl font-semibold">{t}</h3>
                <p className="mt-2 leading-relaxed" style={{ opacity: .7 }}>{d}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Features */}
        <section className="px-5 py-24" style={{ background: 'rgba(15,76,74,.045)' }}>
          <div className="mx-auto max-w-5xl">
            <div className="reveal"><Eyebrow>Features</Eyebrow></div>
            <h2 className="reveal max-w-xl text-3xl font-bold tracking-tight md:text-4xl">Small things that make giving easier.</h2>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((f, i) => (
                <div key={f.t} data-testid={`card-feature-${i}`}
                  className={`reveal group rounded-2xl p-6 transition-transform duration-300 hover:-translate-y-1 ${i === 3 ? 'lg:row-span-1' : ''}`}
                  style={{ background: i === 3 ? TEAL : OFF, color: i === 3 ? OFF : TEAL, border: '1px solid rgba(15,76,74,.1)', transitionDelay: `${(i % 3) * 0.08}s` }}>
                  <f.icon className="h-6 w-6" style={{ color: GOLD }} strokeWidth={2} />
                  <h3 className="mt-5 text-lg font-semibold">{f.t}</h3>
                  <p className="mt-1.5 text-[15px] leading-relaxed" style={{ opacity: .75 }}>{f.d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Privacy */}
        <section className="mx-auto max-w-5xl px-5 py-24">
          <div className="reveal grid items-center gap-10 rounded-[2rem] p-8 md:grid-cols-[auto_1fr] md:p-14" style={{ background: TEAL, color: OFF }}>
            <div className="flex h-24 w-24 items-center justify-center rounded-3xl" style={{ background: 'rgba(201,162,39,.15)' }}>
              <Lock className="h-10 w-10" style={{ color: GOLD }} />
            </div>
            <div>
              <Eyebrow light>Privacy</Eyebrow>
              <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Your phone. Your Statuses. Nowhere else.</h2>
              <ul className="mt-6 space-y-3 text-lg">
                {['Everything is processed on your phone.', 'Nothing is uploaded. No servers, no tracking.', 'Alms never moves money. You send it yourself, from your own bank app.'].map((t) => (
                  <li key={t} className="flex gap-3"><Check className="mt-1 h-5 w-5 shrink-0" style={{ color: GOLD }} /><span style={{ opacity: .9 }}>{t}</span></li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-3xl px-5 py-16">
          <div className="reveal"><Eyebrow>Questions</Eyebrow></div>
          <h2 className="reveal mb-8 text-3xl font-bold tracking-tight md:text-4xl">Before you install.</h2>
          <div className="reveal"><Faq /></div>
        </section>

        {/* CTA */}
        <section className="px-5 py-24 text-center">
          <div className="reveal mx-auto flex max-w-xl flex-col items-center">
            <Logo size={72} />
            <h2 className="mt-6 text-3xl font-bold tracking-tight md:text-4xl">Give when you are ready. Alms will remember.</h2>
            <div className="mt-8"><DownloadButton id="footer-cta" big /></div>
            <a href={RELEASES} data-testid="link-releases-cta" className="mt-4 text-sm underline underline-offset-4" style={{ opacity: .7 }}>See all releases on GitHub</a>
          </div>
        </section>
      </main>

      <footer className="px-5 py-10" style={{ borderTop: '1px solid rgba(15,76,74,.1)' }}>
        <div className="mx-auto flex max-w-5xl flex-col gap-5 text-sm md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2.5">
            <Logo size={28} />
            <p style={{ opacity: .7 }}>Alms is not affiliated with WhatsApp.</p>
          </div>
          <div className="flex items-center gap-5 font-medium">
            <a href="https://github.com/mechseiko/Alms" data-testid="link-github" className="flex items-center gap-1.5 hover:underline underline-offset-4"><Github className="h-4 w-4" />GitHub</a>
            <a href="https://x.com/mechseiko" data-testid="link-x" className="hover:underline underline-offset-4">X / @mechseiko</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function App() {
  return <Landing />;
}

export default App;
