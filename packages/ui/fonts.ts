import { GeistMono_400Regular } from '@expo-google-fonts/geist-mono/400Regular';
import { GeistMono_500Medium } from '@expo-google-fonts/geist-mono/500Medium';
import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold';
import { Geist_700Bold } from '@expo-google-fonts/geist/700Bold';
import { SourceSerif4_400Regular } from '@expo-google-fonts/source-serif-4/400Regular';
import { SourceSerif4_400Regular_Italic } from '@expo-google-fonts/source-serif-4/400Regular_Italic';
import { type FontFamilyDefinition, useFonts } from 'expo-font';
import { font } from './theme';

/**
 * The app's typefaces, one family name per typeface with a face per weight (SDK 58+), so styles
 * pick a face with `fontWeight` / `fontStyle`. Only these eight files are bundled.
 */
const FAMILIES: FontFamilyDefinition[] = [
  {
    fontFamily: font.sans,
    fontDefinitions: [
      { path: Geist_400Regular, weight: 400, style: 'normal' },
      { path: Geist_500Medium, weight: 500, style: 'normal' },
      { path: Geist_600SemiBold, weight: 600, style: 'normal' },
      { path: Geist_700Bold, weight: 700, style: 'normal' },
    ],
  },
  {
    fontFamily: font.mono,
    fontDefinitions: [
      { path: GeistMono_400Regular, weight: 400, style: 'normal' },
      { path: GeistMono_500Medium, weight: 500, style: 'normal' },
    ],
  },
  {
    fontFamily: font.serif,
    fontDefinitions: [
      { path: SourceSerif4_400Regular, weight: 400, style: 'normal' },
      { path: SourceSerif4_400Regular_Italic, weight: 400, style: 'italic' },
    ],
  },
];

/** True once the fonts are ready, or once loading failed (the app then uses system fonts). */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts(FAMILIES);
  return loaded || !!error;
}
