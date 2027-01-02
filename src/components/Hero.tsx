import { ArrowRight, BookOpen, Terminal } from 'lucide-react';
import { AvatarCircles } from './ui/AvatarCircles';
import { contributors } from '../data/siteData';

const teamAvatars = contributors.map((c) => ({
  imageUrl: c.imageUrl,
  profileUrl: c.profileUrl,
  name: c.hoverText || (c.name === 'dashutosh04' ? 'Just a guy' : `${c.name} (${c.role})`),
}));

export default function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-[#090d20]">
      <img src="./ridge.svg" alt="" className="absolute right-0 top-0 -z-20 h-full w-full object-cover object-[76%_center]" />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,#080d1b_4%,#080d1be6_32%,transparent_74%),linear-gradient(0deg,#080d18,transparent_24%)] max-md:bg-[linear-gradient(0deg,#080d18_20%,#080d18e6_51%,transparent_88%)]" />
      <div className="mx-auto max-w-6xl px-6 pb-12 pt-60 md:pb-20 md:pt-40">
        <p className="mb-5 flex items-center gap-3 text-sm font-medium tracking-wide text-indigo-200">
          <span className="h-px w-7 bg-indigo-300" />PotenFYR Studios
        </p>
        <h1 className="text-[clamp(2.5rem,5.4vw,5rem)] font-bold leading-[1.06] tracking-[-0.055em]">
          Open tools for<br/><span className="text-[#bfbbff]">server builders.</span>
        </h1>
        <p className="mt-5 max-w-md text-[17px] leading-7 text-slate-300">
          Run game servers, manage hosting and connect your community with open-source software.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3 text-sm font-semibold">
          <a className="inline-flex items-center gap-3 rounded-xl bg-white px-5 py-3.5 text-slate-950 transition hover:bg-indigo-100" href="#projects">Browse projects <ArrowRight size={16}/></a>
          <a className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 py-3.5 backdrop-blur hover:bg-white/10" href="https://docs.potenfyr.in/"><BookOpen size={16}/> Read docs</a>
        </div>
        <div className="mt-9 flex flex-wrap items-center gap-5 text-sm text-slate-300">
          <AvatarCircles avatarUrls={teamAvatars}/>
          <a href="#community" className="hover:text-white">Join the community</a>
          <a href="#terminal" className="inline-flex items-center gap-2 hover:text-white"><Terminal size={15}/> Terminal</a>
        </div>
      </div>
    </section>
  );
}
