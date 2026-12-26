import { SUPPORT_LINKS } from '../lib/support';

// Shown under the disclaimer on every page. It says first that the site is
// free, because many readers are looking for food and should never think that
// they have to pay.
export default function SupportNotice() {
  return (
    <section
      aria-label="Support this website"
      className="border-t border-stone-200 bg-white text-stone-600 print:hidden"
    >
      <p className="mx-auto max-w-7xl px-4 py-3 text-sm leading-relaxed md:px-8">
        This site is free, and you never have to pay to use it. If you’d like to support its development:{' '}
        <span className="whitespace-nowrap">
          {SUPPORT_LINKS.map(({ name, href }, i) => (
            <span key={name}>
              {i > 0 && ' or '}
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center rounded font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                {name}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </span>
          ))}
          .
        </span>
      </p>
    </section>
  );
}
