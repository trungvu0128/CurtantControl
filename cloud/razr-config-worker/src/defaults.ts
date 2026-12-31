import type {
  PaletteColor,
  Razr2Option,
  StockImage,
} from './types';

export const DEFAULT_PALETTE: PaletteColor[] = [
  { key: 'pink', name: 'Pink', color: '#D989AE', previewImage: '/stock/pink.webp', piPath: 'Backgrounds/pink.png' },
  { key: 'blue', name: 'Sky Blue', color: '#60BCD5', previewImage: '/stock/blue.webp', piPath: 'Backgrounds/blue.png' },
  { key: 'green', name: 'Green', color: '#42AD6A', previewImage: '/stock/green.webp', piPath: 'Backgrounds/green.png' },
  { key: 'gray', name: 'Gray', color: '#85858C', previewImage: '/stock/gray.webp', piPath: 'Backgrounds/gray.png' },
  { key: 'dark-blue', name: 'Dark Blue', color: '#233A73', previewImage: '/stock/dark-blue.webp', piPath: 'Backgrounds/dark-blue.png' },
  { key: 'purple', name: 'Purple', color: '#9580D5', previewImage: '/stock/purple.webp', piPath: 'Backgrounds/purple.png' },
  { key: 'yellow', name: 'Yellow', color: '#F4D35E', previewImage: '/stock/yellow.webp', piPath: 'Backgrounds/yellow.png' },
  { key: 'red', name: 'Red', color: '#B90D20', previewImage: '/stock/red.webp', piPath: 'Backgrounds/red.png' },
  { key: 'white', name: 'White', color: '#F2F2F2', previewImage: '/stock/white.webp', piPath: 'Backgrounds/white.png' },
  { key: 'brown', name: 'Brown', color: '#865E46', previewImage: '/stock/brown.webp', piPath: 'Backgrounds/brown.png' },
  { key: 'gold', name: 'Gold', color: '#C5A04A', previewImage: '/stock/gold.webp', piPath: 'Backgrounds/gold.png' },
  { key: 'black', name: 'Black', color: '#202126', previewImage: '/stock/black.webp', piPath: 'Backgrounds/black.png' },
  { key: 'silver', name: 'Silver', color: '#BFC5CB', previewImage: '/stock/silver.webp', piPath: 'Backgrounds/silver.png' },
  { key: 'grain-art', name: 'Grain Art', color: '#C9B491', previewImage: '/stock/grain-art.webp', piPath: 'Backgrounds/grain-art.png' },
  { key: 'vintage', name: 'Vintage', color: '#987B62', previewImage: '/stock/vintage.webp', piPath: 'Backgrounds/vintage.png' },
  { key: 'antique', name: 'Antique', color: '#A58C55', previewImage: '/stock/antique.webp', piPath: 'Backgrounds/antique.png' },
  { key: 'modern', name: 'Modern', color: '#A8B6C4', previewImage: '/stock/modern.webp', piPath: 'Backgrounds/modern.png' },
  { key: 'hip-hop', name: 'Hip-hop', color: '#655282', previewImage: '/stock/hip-hop.webp', piPath: 'Backgrounds/hip-hop.png' },
  { key: 'leopard', name: 'Leopard', color: '#C48A3A', previewImage: '/stock/leopard.webp', piPath: 'Backgrounds/leopard.png' },
  { key: 'lunar-green', name: 'Lunar Green', color: '#2E6264', previewImage: '/stock/lunar-green.webp', piPath: 'Backgrounds/lunar-green.png' },
  { key: 'lunar-red', name: 'Lunar Red', color: '#A81E24', previewImage: '/stock/lunar-red.webp', piPath: 'Backgrounds/lunar-red.png' },
];

export const DEFAULT_RAZR2_OPTIONS: Razr2Option[] = [
  { name: 'Red Room', color: 'red', previewImage: '/stock/red.webp', piPath: 'Backgrounds/red.png' },
  {
    name: 'Black Hole',
    color: 'black',
    previewImage: '/stock/black-hole.webp',
    piPath: 'avares://CurtantControl/Assets/RazrII/black-hole.jpg',
  },
  {
    name: 'Miller',
    color: 'silver',
    previewImage: '/stock/miller.webp',
    piPath: 'avares://CurtantControl/Assets/RazrII/miller.jpg',
  },
  {
    name: 'Elevator',
    color: 'gray',
    previewImage: '/stock/elevator.webp',
    piPath: 'avares://CurtantControl/Assets/RazrII/elevator.jpg',
  },
  { name: 'Subway', color: 'brown', previewImage: '/stock/brown.webp', piPath: 'Backgrounds/brown.png' },
  { name: 'LightBlue', color: 'blue', previewImage: '/stock/blue.webp', piPath: 'Backgrounds/blue.png' },
  { name: 'DarkBlue', color: 'dark-blue', previewImage: '/stock/dark-blue.webp', piPath: 'Backgrounds/dark-blue.png' },
  { name: 'Square pattern', color: 'silver', previewImage: '/stock/silver.webp', piPath: 'Backgrounds/silver.png' },
  { name: 'Green', color: 'green', previewImage: '/stock/green.webp', piPath: 'Backgrounds/green.png' },
  { name: 'Brown', color: 'brown', previewImage: '/stock/brown.webp', piPath: 'Backgrounds/brown.png' },
  { name: 'Yellow', color: 'yellow', previewImage: '/stock/yellow.webp', piPath: 'Backgrounds/yellow.png' },
  { name: 'Pink', color: 'pink', previewImage: '/stock/pink.webp', piPath: 'Backgrounds/pink.png' },
  { name: 'Hip-hop', color: 'hip-hop', previewImage: '/stock/hip-hop.webp', piPath: 'Backgrounds/hip-hop.png' },
  { name: 'Grain Art', color: 'grain-art', previewImage: '/stock/grain-art.webp', piPath: 'Backgrounds/grain-art.png' },
  { name: 'Vintage', color: 'vintage', previewImage: '/stock/vintage.webp', piPath: 'Backgrounds/vintage.png' },
  { name: 'Modern', color: 'modern', previewImage: '/stock/modern.webp', piPath: 'Backgrounds/modern.png' },
  {
    name: 'PS Pass I',
    color: 'gray',
    previewImage: '/stock/ps-pass.webp',
    piPath: 'avares://CurtantControl/Assets/RazrII/ps-pass.jpg',
  },
  {
    name: 'PS Pass II',
    color: 'gray',
    previewImage: '/stock/ps-pass.webp',
    piPath: 'avares://CurtantControl/Assets/RazrII/ps-pass.jpg',
  },
  {
    name: 'PS Pass III',
    color: 'gray',
    previewImage: '/stock/ps-pass.webp',
    piPath: 'avares://CurtantControl/Assets/RazrII/ps-pass.jpg',
  },
];

export const STOCK_IMAGES: StockImage[] = [
  {
    id: 'black-hole',
    label: 'Black Hole (Room)',
    url: '/stock/black-hole.webp',
    piPath: 'avares://CurtantControl/Assets/RazrII/black-hole.jpg',
    category: 'razr2',
  },
  {
    id: 'miller',
    label: 'Miller (Room)',
    url: '/stock/miller.webp',
    piPath: 'avares://CurtantControl/Assets/RazrII/miller.jpg',
    category: 'razr2',
  },
  {
    id: 'elevator',
    label: 'Elevator (Room)',
    url: '/stock/elevator.webp',
    piPath: 'avares://CurtantControl/Assets/RazrII/elevator.jpg',
    category: 'razr2',
  },
  {
    id: 'ps-pass',
    label: 'PS Pass (Room)',
    url: '/stock/ps-pass.webp',
    piPath: 'avares://CurtantControl/Assets/RazrII/ps-pass.jpg',
    category: 'razr2',
  },
  ...DEFAULT_PALETTE.map((c) => ({
    id: c.key,
    label: c.name,
    url: c.previewImage!,
    piPath: c.piPath!,
    category: 'backdrop' as const,
  })),
];

export function cloneDefaultCatalog(): {
  razr1Colors: PaletteColor[];
  razr2Options: Razr2Option[];
  razr3Colors: PaletteColor[];
} {
  return {
    razr1Colors: DEFAULT_PALETTE.map((c) => ({ ...c })),
    razr2Options: DEFAULT_RAZR2_OPTIONS.map((o) => ({ ...o })),
    razr3Colors: DEFAULT_PALETTE.map((c) => ({ ...c })),
  };
}
