import { CharacterAppearance } from '../types';
import { SeededRNG } from '../../utils/rng';

const INDIAN_FIRST_NAMES = [
  'Aarav', 'Priya', 'Rohan', 'Ananya', 'Vikram', 'Neha', 'Karthik', 'Meera',
  'Siddharth', 'Kavya', 'Arjun', 'Divya', 'Aditya', 'Riya', 'Nikhil', 'Pooja',
  'Rahul', 'Shreya', 'Dev', 'Tanvi', 'Varun', 'Sneha', 'Akash', 'Ishita',
  'Harsh', 'Aditi', 'Kunal', 'Nandini', 'Pranav', 'Swati', 'Gaurav', 'Aishwarya',
];

const SKIN_TONES = ['#E8C2A2', '#D8A884', '#C6906B', '#B07652', '#8D5838', '#E2B792'];
const HAIR_COLORS = ['#1B1817', '#261D18', '#33241D', '#141312'];
const SHIRT_COLORS = [
  '#4A6B82', // dusty slate blue
  '#A65E52', // muted terracotta
  '#5A7B64', // sage green
  '#C4934A', // warm ochre
  '#6E6482', // plum slate
  '#D4CEC1', // crisp cotton cream
  '#3A5268', // denim navy
  '#8C5A58', // rose brown
  '#5E7D8B', // teal mist
  '#9A7C58', // khaki linen
];
const PANTS_COLORS = ['#2A303A', '#3B3632', '#263442', '#47433E', '#2F3640'];
const ACCENT_COLORS = ['#E8A84A', '#DF725D', '#779EBB', '#8CA87A', '#C8B89A', '#9A6E7A'];
const HAIR_STYLES: CharacterAppearance['hairStyle'][] = ['short', 'bun', 'parted', 'curly', 'bob'];
const STYLES: CharacterAppearance['style'][] = ['kurta', 'shirt', 'sweater', 'blazer'];

export const PLAYER_APPEARANCE: CharacterAppearance = {
  skinTone: '#CFA078',
  hairColor: '#181514',
  hairStyle: 'parted',
  shirtColor: '#242C36',
  pantsColor: '#1A2029',
  accentColor: '#C8E66B',
  style: 'blazer',
  hasGlasses: true,
  hasBackpack: true,
  hasFolder: true,
};

export function createClerkAppearance(counterId: 'A' | 'B' | 'C'): CharacterAppearance {
  if (counterId === 'A') {
    return {
      skinTone: '#C8956E',
      hairColor: '#242220',
      hairStyle: 'parted',
      shirtColor: '#EAE4D5',
      pantsColor: '#2F3640',
      accentColor: '#779EBB',
      style: 'shirt',
      hasGlasses: true,
      hasBackpack: false,
      hasFolder: false,
    };
  }
  if (counterId === 'B') {
    return {
      skinTone: '#D9AE88',
      hairColor: '#1A1615',
      hairStyle: 'bun',
      shirtColor: '#5B7C88',
      pantsColor: '#2A303A',
      accentColor: '#C8E66B',
      style: 'kurta',
      hasGlasses: false,
      hasBackpack: false,
      hasFolder: false,
    };
  }
  return {
    skinTone: '#B57B56',
      hairColor: '#2F2C2A',
    hairStyle: 'short',
    shirtColor: '#B59B78',
    pantsColor: '#36322D',
    accentColor: '#E8A84A',
    style: 'sweater',
    hasGlasses: true,
    hasBackpack: false,
    hasFolder: false,
  };
}

export function generateNPCProfile(rng: SeededRNG, index: number): {
  name: string;
  appearance: CharacterAppearance;
} {
  const name = INDIAN_FIRST_NAMES[(index + rng.int(0, INDIAN_FIRST_NAMES.length - 1)) % INDIAN_FIRST_NAMES.length];
  return {
    name,
    appearance: {
      skinTone: rng.pick(SKIN_TONES),
      hairColor: rng.pick(HAIR_COLORS),
      hairStyle: rng.pick(HAIR_STYLES),
      shirtColor: rng.pick(SHIRT_COLORS),
      pantsColor: rng.pick(PANTS_COLORS),
      accentColor: rng.pick(ACCENT_COLORS),
      style: rng.pick(STYLES),
      hasGlasses: rng.next() > 0.72,
      hasBackpack: rng.next() > 0.45,
      hasFolder: rng.next() > 0.35,
    },
  };
}
