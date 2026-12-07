import React, {useMemo} from 'react';
import {Link, useParams} from 'react-router-dom';
import {ArrowLeft, Film} from 'lucide-react';
import {MovieCard} from '../components/MovieCard.tsx';
import {SeoHead} from '../components/SeoHead.tsx';
import {useCatalogue} from '../context/CatalogueContext.tsx';
import {SITE_NAME} from '../lib/constants.ts';

function slugify(value: string): string {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export const VJDetailPage: React.FC = () => {
  const {slug = ''} = useParams<{slug: string}>();
  const {items, loading} = useCatalogue();
  const collection = useMemo(() => items.filter((item) => slugify(item.vjName) === slug), [items, slug]);
  const name = collection[0]?.vjName || slug.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
  const movies = collection.filter((item) => item.contentType === 'movie');
  const series = collection.filter((item) => item.contentType === 'series');
  const sections = [{heading: 'Movies', entries: movies}, {heading: 'Series', entries: series}];
  return <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
    <SeoHead title={\`\${name} Collection — \${SITE_NAME}\`} description={\`Browse movies and series narrated by \${name} in FIRIMU.\`} canonicalPath={\`/vj/\${slug}\`}/>
    <Link to="/vjs" className="mb-6 inline-flex items-center gap-2 text-sm text-[#D8B65A] hover:text-white"><ArrowLeft size={16}/> All VJs</Link>
    <section className="mb-10 rounded-3xl border border-[#D8B65A]/20 bg-gradient-to-br from-[#292318] via-[#171614] to-[#101010] p-7 sm:p-10">
      <p className="text-xs font-bold uppercase tracking-[.22em] text-[#D8B65A]">FIRIMU VJ collection</p>
      <h1 className="mt-3 font-display text-3xl font-extrabold text-white sm:text-5xl">{name}</h1>
      <p className="mt-3 text-sm text-[#C5C0B5]">{movies.length} movies · {series.length} series</p>
    </section>
    {loading && !items.length ? <div className="py-16 text-center text-[#A4A9B8]">Loading collection…</div> : collection.length === 0 ? <div className="rounded-2xl border border-white/10 p-10 text-center"><Film className="mx-auto mb-3 text-[#D8B65A]" size={28}/><p className="text-white">No titles found for this VJ yet.</p><Link to="/vjs" className="mt-4 inline-block text-sm text-[#D8B65A]">Browse all VJs</Link></div> : <>
      {sections.map(({heading, entries}) => entries.length ? <section key={heading} className="mb-12"><h2 className="mb-5 font-display text-2xl font-bold text-white">{heading} ({entries.length})</h2><div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">{entries.map((item)=><MovieCard key={item.pathname} item={item}/>)}</div></section> : null)}
    </>}
  </div>;
};
