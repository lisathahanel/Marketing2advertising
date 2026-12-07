import React, {useMemo} from 'react';
import {Link} from 'react-router-dom';
import {ArrowRight, Clapperboard} from 'lucide-react';
import {SeoHead} from '../components/SeoHead.tsx';
import {useCatalogue} from '../context/CatalogueContext.tsx';
import {SITE_NAME} from '../lib/constants.ts';

function slugify(value: string): string {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export const VJDirectoryPage: React.FC = () => {
  const {items, vjs, loading} = useCatalogue();
  const people = useMemo(() => {
    const names = new Set<string>(vjs);
    for (const item of items) if (item.vjName && item.vjName !== 'All VJs') names.add(item.vjName);
    return [...names].sort((a, b) => a.localeCompare(b)).map((name) => ({
      name, slug: slugify(name),
      movies: items.filter((item) => item.vjName.toLowerCase() === name.toLowerCase() && item.contentType === 'movie').length,
      series: items.filter((item) => item.vjName.toLowerCase() === name.toLowerCase() && item.contentType === 'series').length,
      poster: items.find((item) => item.vjName.toLowerCase() === name.toLowerCase() && item.posterUrl)?.posterUrl || '',
    }));
  }, [items, vjs]);

  return <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
    <SeoHead title={\`All Video Jockeys — \${SITE_NAME}\`} description="Explore Video Jockey collections, movies and series in the FIRIMU catalogue." canonicalPath="/vjs" />
    <div className="mb-8 flex items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
      <div><p className="mb-2 text-xs font-bold uppercase tracking-[.22em] text-[#D8B65A]">Meet the voices</p><h1 className="font-display text-3xl font-extrabold text-white sm:text-4xl">Video Jockeys</h1><p className="mt-2 text-sm text-[#A4A9B8]">Browse collections by narrator and discover their movies and series.</p></div>
      <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-[#D8B65A]">{people.length} profiles</span>
    </div>
    {loading && !items.length ? <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">{Array.from({length:10}).map((_,i)=><div key={i} className="h-40 animate-pulse rounded-2xl bg-white/[0.05]"/>)}</div> :
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {people.map((person) => <Link key={person.slug} to={\`/vj/\${person.slug}\`} className="group overflow-hidden rounded-2xl border border-white/10 bg-[#151515] transition hover:-translate-y-1 hover:border-[#D8B65A]/60">
        <div className="relative h-36 overflow-hidden bg-gradient-to-br from-[#3a3020] via-[#191714] to-[#101010]">
          {person.poster ? <img src={person.poster} alt="" loading="lazy" className="h-full w-full object-cover opacity-45 blur-[1px] transition duration-500 group-hover:scale-105"/> : null}
          <div className="absolute inset-0 bg-gradient-to-t from-[#151515] via-black/15 to-transparent"/>
          <div className="absolute bottom-4 left-4 flex h-11 w-11 items-center justify-center rounded-xl border border-[#D8B65A]/40 bg-black/55 text-[#E7C66C]"><Clapperboard size={21}/></div>
        </div>
        <div className="p-4"><h2 className="font-display text-lg font-bold text-white">{person.name}</h2><p className="mt-1 text-xs text-[#A4A9B8]">{person.movies} movies · {person.series} series</p><span className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-[#D8B65A]">View collection <ArrowRight size={14}/></span></div>
      </Link>)}
    </div>}
    {!loading && people.length === 0 && <div className="rounded-2xl border border-white/10 p-10 text-center text-[#A4A9B8]">No VJ profiles are available yet. Refresh the catalogue and try again.</div>}
  </div>;
};
