import type { GameItem } from '../types.ts';

export const NATIVE_GAMES: GameItem[] = [
  {
    id: 'native-snake',
    title: 'Signal Snake',
    category: 'Arcade',
    thumbPath: '/src/assets/images/arcade_cabinet_focus_1796278988318.jpg',
    isFeatured: true,
    isMultiplayer: false,
    kind: 'native',
    nativeId: 'native-snake',
  },
  {
    id: 'native-2048',
    title: 'Frequency 2048',
    category: 'Puzzle',
    thumbPath: '/src/assets/images/vinyl_turntable_mix_1796278989091.jpg',
    isFeatured: true,
    isMultiplayer: false,
    kind: 'native',
    nativeId: 'native-2048',
  },
  {
    id: 'native-breaker',
    title: 'Brick Pulse',
    category: 'Action',
    thumbPath: '/src/assets/images/radio_studio_deck_1796278989035.jpg',
    isFeatured: true,
    isMultiplayer: false,
    kind: 'native',
    nativeId: 'native-breaker',
  },
];
