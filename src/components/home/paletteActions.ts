import { articles } from '@/lib/articles';
import { caseStudies } from '@/lib/case-studies';
import { profile } from '@/lib/data';
import { tools } from '@/lib/tools';
import { toggleTheme } from '@/components/ui/ThemeToggle';
import { trackPortfolioAction, type PortfolioAction } from '@/lib/analytics';

// Every command, article and case study. CommandPalette imports this file when it first opens,
// so the article data is not part of every page's script.
export interface Action { label: string; hint: string; run: () => void }

const go = (href: string, action?: PortfolioAction) => () => {
  if (action) trackPortfolioAction(action, 'command_palette');
  window.location.href = href;
};
const open = (href: string, action?: PortfolioAction) => () => {
  if (action) trackPortfolioAction(action, 'command_palette');
  window.open(href, '_blank', 'noopener');
};

export const ACTIONS: Action[] = [
  { label: 'Download CV', hint: 'PDF', run: open(profile.resume, 'cv') },
  { label: 'Email Adnan', hint: profile.email, run: go(`mailto:${profile.email}`, 'email') },
  { label: 'Copy email address', hint: 'Clipboard', run: () => { navigator.clipboard?.writeText(profile.email); } },
  ...(profile.booking ? [{ label: 'Book a call', hint: 'Calendar', run: open(profile.booking, 'booking') }] : []),
  { label: 'Check a job description against my stack', hint: 'Page', run: go('/hire') },
  { label: 'Open the lab: live demos', hint: 'Page', run: go('/lab') },
  { label: 'About Adnan: photos and quick answers', hint: 'Page', run: go('/about') },
  { label: 'Certifications, with verification links', hint: 'Page', run: go('/certifications') },
  { label: 'Frontend developer: React, Next.js, Angular', hint: 'Page', run: go('/frontend-developer') },
  { label: '.NET developer: C#, ASP.NET Core, Blazor', hint: 'Page', run: go('/dotnet-developer') },
  { label: 'AI engineer: LLMs, agents, evaluation', hint: 'Page', run: go('/ai-engineer') },
  { label: 'Azure developer: Functions, App Service, OpenAI', hint: 'Page', run: go('/azure-developer') },
  { label: 'Visual FoxPro migration: FoxPro to .NET and SQL Server', hint: 'Page', run: go('/visual-foxpro-migration') },
  { label: 'DBF viewer: open a FoxPro table, export CSV', hint: 'Tool', run: go(tools.dbf.path) },
  { label: 'FoxPro migration estimator: time and cost', hint: 'Tool', run: go(tools.estimator.path) },
  { label: 'Home', hint: 'Page', run: go('/') },
  { label: 'Impact', hint: 'Section', run: go('/#about') },
  { label: 'Selected work', hint: 'Section', run: go('/#projects') },
  { label: 'Experience', hint: 'Section', run: go('/#experience') },
  { label: 'Stack', hint: 'Section', run: go('/#skills') },
  { label: 'Terminal', hint: 'Section', run: go('/#terminal') },
  { label: 'Contact', hint: 'Section', run: go('/#contact') },
  ...caseStudies.map((study) => ({ label: study.title, hint: 'Case study', run: go(`/work/${study.slug}`) })),
  ...articles.map((a) => ({ label: a.title, hint: 'Article', run: go(`/articles/${a.slug}`) })),
  { label: 'LinkedIn', hint: 'Opens in a new tab', run: open(profile.linkedin, 'linkedin') },
  { label: 'GitHub', hint: 'Opens in a new tab', run: open(profile.github) },
  { label: 'X', hint: 'Opens in a new tab', run: open(profile.x) },
  { label: 'Facebook', hint: 'Opens in a new tab', run: open(profile.facebook) },
  { label: 'Instagram', hint: 'Opens in a new tab', run: open(profile.instagram) },
  { label: 'Switch light and dark theme', hint: 'Theme', run: toggleTheme },
];
