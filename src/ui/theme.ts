import { useColorScheme } from 'react-native';

export const night = { sky: '#0B2228', mid: '#0F2A2E', low: '#1B4A50', wall: '#18393F', pane: '#0A1F24', line: '#2C545A', text: '#EAF3F1', dim: '#9DB8B9' };
export const lamp = { top: '#FFD983', base: '#FFB938', deep: '#FFA41F' };
export const alarm = { top: '#FF9A80', base: '#F0573C' };

const light = {
  dark: false,
  bg: '#F0F5F4', card: '#FFFFFF', sunk: '#E4ECEA', ink: '#0F2A2E', sub: '#557074', line: '#DCE6E4',
  good: '#00796A', goodBg: '#DDF2EE', bad: '#B93820', badBg: '#FCE6E1', warn: '#8A5600', warnBg: '#FFF0D0',
  income: '#008C78', expense: '#C26A15',
};
const dark: typeof light = {
  dark: true,
  bg: '#081A1E', card: '#13282D', sunk: '#0E2126', ink: '#EAF3F1', sub: '#9BB3B5', line: '#23424A',
  good: '#4CCDB9', goodBg: '#12393A', bad: '#FF8B74', badBg: '#40221F', warn: '#FFC65C', warnBg: '#3A2F17',
  income: '#1FA595', expense: '#C97A2B',
};
export type Theme = typeof light;

export const useColors = (): Theme => (useColorScheme() === 'dark' ? dark : light);

export const font = {
  display: 'BricolageGrotesque_700Bold',
  title: 'BricolageGrotesque_600SemiBold',
  body: 'HankenGrotesk_400Regular',
  medium: 'HankenGrotesk_500Medium',
  bold: 'HankenGrotesk_600SemiBold',
};
