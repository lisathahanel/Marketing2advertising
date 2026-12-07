import React from 'react';
import {ExternalLink, Film, Globe2, Smartphone, Tv, Users} from 'lucide-react';
import {SeoHead} from '../components/SeoHead.tsx';
import {SITE_NAME} from '../lib/constants.ts';

type SourceLink = {label: string; href: string};
type Source = {
  name: string;
  description: string;
  type: string;
  icon: React.ComponentType<{size?: number; className?: string}>;
  links: SourceLink[];
};

const sources: Source[] = [
  {
    name: 'Izengad',
    description: 'Explore a separate catalogue of VJ movies, new releases, TV shows and live television.',
    type: 'Movies · TV shows · Live TV',
    icon: Tv,
    links: [{label: 'Visit Izengad', href: 'https://izengad.com/'}],
  },
  {
    name: 'Movviez',
    description: 'Browse translated movie releases, series seasons and VJ collections on the Movviez website.',
    type: 'Movies · Series · VJs',
    icon: Film,
    links: [
      {label: 'Movies', href: 'https://www.movviez.com/movies.php#gsc.tab=0'},
      {label: 'Series', href: 'https://www.movviez.com/series.php?sort=new#gsc.tab=0'},
      {label: 'All VJs', href: 'https://www.movviez.com/allvjs.php#gsc.tab=0'},
      {label: 'Movviez home', href: 'https://www.movviez.com/'},
    ],
  },
  {
    name: 'VjLuga',
    description: 'Discover a Ugandan VJ-focused catalogue with movie categories, series and collections by VJ.',
    type: 'Movies · Genres · VJs',
    icon: Users,
    links: [
      {label: 'All movies', href: 'https://vjluga.com/all'},
      {label: 'Latest movies', href: 'https://vjluga.com/latest'},
      {label: 'Visit VjLuga', href: 'https://vjluga.com/'},
    ],
  },
  {
    name: 'Neto Watch',
    description: 'Open the Android app listing for a separate local entertainment app featuring movies, series and live TV.',
    type: 'Android app',
    icon: Smartphone,
    links: [{label: 'Google Play listing', href: 'https://play.google.com/store/apps/details?id=com.neto.watch'}],
  },
  {
    name: 'Your VJ',
    description: 'View the official App Store listing for the Ugandan entertainment app by its listed developer.',
    type: 'iPhone · iPad app',
    icon: Smartphone,
    links: [
      {label: 'Apple App Store', href: 'https://apps.apple.com/ug/app/your-vj/id6450009705'},
    ],
  },
];

export const DiscoveryPage: React.FC = () => (
  <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
    <SeoHead
      title={`Explore More Cinema Sources — ${SITE_NAME}`}
      description="Discover independent Ugandan VJ movie, series and entertainment catalogues from across the web."
      canonicalPath="/discover"
    />
    <div className="mb-9 max-w-3xl">
      <p className="mb-2 text-xs font-bold uppercase tracking-[.22em] text-[#D8B65A]">Beyond this catalogue</p>
      <h1 className="font-display text-3xl font-extrabold text-white sm:text-5xl">Explore more cinema</h1>
      <p className="mt-3 text-sm leading-6 text-[#A4A9B8] sm:text-base">
        Discover other independent movie, series and VJ destinations. These services are operated by their respective owners and open separately from FIRIMU.
      </p>
    </div>
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {sources.map((source) => {
        const Icon = source.icon;
        return (
          <section key={source.name} className="flex flex-col rounded-2xl border border-white/10 bg-[#101522] p-6 shadow-[0_18px_40px_rgba(0,0,0,.2)]">
            <div className="mb-5 flex items-start justify-between gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#D8B65A]/25 bg-[#D8B65A]/10 text-[#E6C66C]">
                <Icon size={23} />
              </span>
              <span className="rounded-full border border-white/10 px-3 py-1 text-[11px] font-semibold text-[#C8B77F]">{source.type}</span>
            </div>
            <h2 className="font-display text-xl font-bold text-white">{source.name}</h2>
            <p className="mt-2 min-h-[72px] text-sm leading-6 text-[#A4A9B8]">{source.description}</p>
            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-3 border-t border-white/[0.08] pt-4">
              {source.links.map((link) => (
                <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#E6C66C] transition hover:text-white">
                  {link.label}<ExternalLink size={13} />
                </a>
              ))}
            </div>
          </section>
        );
      })}
    </div>
    <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-xs leading-6 text-[#A4A9B8]">
      <strong className="text-white">About these links:</strong> These are independent third-party websites and apps, not confirmed FIRIMU partners. FIRIMU does not claim ownership of their catalogues or media and does not re-host their videos. Availability, access rules and content rights are controlled by each provider.
    </div>
  </div>
);
