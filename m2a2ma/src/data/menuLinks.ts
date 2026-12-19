export type MenuIconKey =
  | 'tv'
  | 'film'
  | 'apps'
  | 'bot'
  | 'mail'
  | 'gamepad'
  | 'briefcase'
  | 'video'
  | 'info'
  | 'phone'
  | 'radio'
  | 'chart-line'
  | 'wallet'
  | 'globe';

export interface ExternalMenuLink {
  id: string;
  label: string;
  href: string;
  icon: MenuIconKey;
  category: 'explore' | 'company';
}

export const MENU_LINKS: ExternalMenuLink[] = [
  {
    id: 'tv',
    label: 'TV',
    href: 'https://marketing2advertising.com/tv/',
    icon: 'tv',
    category: 'explore',
  },
  {
    id: 'firimu',
    label: 'Firimu',
    href: 'https://marketing2advertising.com/ganda/',
    icon: 'film',
    category: 'explore',
  },
  {
    id: 'apps',
    label: 'Apps',
    href: 'https://marketing2advertising.com/apps/',
    icon: 'apps',
    category: 'explore',
  },
  {
    id: 'm2a-bot',
    label: 'M2A Bot',
    href: 'https://marketing2advertising.com/m2abot-main/',
    icon: 'bot',
    category: 'explore',
  },
  {
    id: 'email-extraction',
    label: 'Email Extraction',
    href: 'https://marketing2advertising.com/m2a-emailextractor/',
    icon: 'mail',
    category: 'explore',
  },
  {
    id: 'games',
    label: 'Games',
    href: 'https://marketing2advertising.com/game/',
    icon: 'gamepad',
    category: 'explore',
  },
  {
    id: 'aviator',
    label: 'Aviator',
    href: 'https://marketing2advertising.com/aviator',
    icon: 'gamepad',
    category: 'explore',
  },
  {
    id: 'm2atrader',
    label: 'M2A Trader',
    href: 'https://marketing2advertising.com/m2atrader/',
    icon: 'chart-line',
    category: 'explore',
  },
  {
    id: 'bixberry',
    label: 'Bixberry Money',
    href: 'https://marketing2advertising.com/bixberry/',
    icon: 'wallet',
    category: 'explore',
  },

  {
    id: 'brightdata',
    label: 'BrightData',
    href: 'https://marketing2advertising.com/brightdata/',
    icon: 'globe',
    category: 'explore',
  },
  {
    id: 'freecash',
    label: 'Freecash',
    href: 'https://marketing2advertising.com/freecash/',
    icon: 'gamepad',
    category: 'explore',
  },  {
    id: 'jobs',
    label: 'Jobs & Sponsorships',
    href: 'https://marketing2advertising.com/jobs/',
    icon: 'briefcase',
    category: 'explore',
  },
  {
    id: 'radio',
    label: 'Radio',
    href: 'https://marketing2advertising.com/radio/',
    icon: 'radio',
    category: 'explore',
  },
  {
    id: 'videos',
    label: 'Videos',
    href: 'https://marketing2advertising.com/vidoes/',
    icon: 'video',
    category: 'explore',
  },
  {
    id: 'about-us',
    label: 'About Us',
    href: 'https://marketing2advertising.com/p/about-us.html',
    icon: 'info',
    category: 'company',
  },
  {
    id: 'contact-us',
    label: 'Contact Us',
    href: 'https://marketing2advertising.com/p/contact-us.html',
    icon: 'phone',
    category: 'company',
  },
];
