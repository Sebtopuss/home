import { signal } from '@preact/signals';

export type Lang = 'en' | 'nl';
const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('sh-lang') : null;
const guess: Lang = stored === 'en' || stored === 'nl' ? stored : (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('nl') ? 'nl' : 'en');
export const lang = signal<Lang>(guess);
export function setLang(l: Lang) { lang.value = l; localStorage.setItem('sh-lang', l); document.documentElement.lang = l; }

const nl: Record<string, string> = {
  'Home': 'Thuis', 'Rooms': 'Kamers', 'Music': 'Muziek', 'Pup': 'Pup', 'Settings': 'Instellingen',
  'Good morning': 'Goedemorgen', 'Good afternoon': 'Goedemiddag', 'Good evening': 'Goedenavond', 'Good night': 'Goedenacht',
  'Shortcuts': 'Snelkoppelingen', 'All rooms': 'Alle kamers', 'On': 'Aan', 'Off': 'Uit', 'Unavailable': 'Niet bereikbaar',
  'lights on': 'lampen aan', 'All off': 'Alles uit', 'Nothing on': 'Niets aan', 'Run': 'Start', 'Done': 'Klaar',
  'Heating': 'Verwarming', 'Heat': 'Verwarmen', 'Now': 'Nu', 'Target': 'Doel', 'Lower': 'Lager', 'Higher': 'Hoger',
  'Volume': 'Volume', 'Mute': 'Dempen', 'Unmute': 'Geluid aan', 'Play or pause': 'Afspelen of pauzeren', 'Next': 'Volgende', 'Previous': 'Vorige',
  'Remote': 'Afstandsbediening', 'Input': 'Bron', 'Back': 'Terug', 'OK': 'OK', 'Start': 'Start', 'Pause': 'Pauze', 'Dock': 'Naar dock', 'Battery': 'Batterij',
  'Brightness': 'Helderheid', 'Colour': 'Kleur', 'Nothing playing': 'Er speelt niets',
  'No music players here yet.': 'Nog geen muziekspelers.', 'Nothing to show yet.': 'Nog niets te zien.',
  'Ask the owner to add rooms in Settings.': 'Vraag de eigenaar om kamers toe te voegen in Instellingen.',
  'Home Assistant is offline. Controls come back by themselves.': 'Home Assistant is offline. De bediening komt vanzelf terug.',
  'Reconnecting…': 'Opnieuw verbinden…', 'Say something to Pup…': 'Zeg iets tegen Pup…', 'Send': 'Versturen',
  'Pup is napping. Chat comes back soon.': 'Pup doet een dutje. Chatten kan zo weer.', 'Pup is thinking…': 'Pup denkt na…',
  'Chatting with Pup is switched off.': 'Chatten met Pup staat uit.', 'Say hi to Pup!': 'Zeg hoi tegen Pup!',
  'Owner': 'Eigenaar', 'Owner mode': 'Eigenaarmodus', 'Unlock': 'Ontgrendelen', 'Lock': 'Vergrendelen', 'Password': 'Wachtwoord', 'Cancel': 'Annuleren',
  'Theme': 'Thema', 'Light': 'Licht', 'Dark': 'Donker', 'Auto': 'Auto', 'Language': 'Taal',
  'More controls': 'Meer bediening', 'Heating now': 'Verwarmt nu', 'Humidity': 'Luchtvochtigheid', 'Status': 'Status', 'Idle': 'Rust',
  'Warm ↔ cool': 'Warm ↔ koel', 'Shuffle': 'Shuffle', 'Repeat': 'Herhalen', 'Repeat one': 'Eén herhalen', 'Power': 'Aan/uit',
  'Apps & inputs': 'Apps en bronnen', 'Channel up': 'Zender omhoog', 'Channel down': 'Zender omlaag', 'Menu': 'Menu', 'Info': 'Info', 'Exit': 'Sluiten',
  'Find an app': 'Zoek een app', 'Find it': 'Zoeken', 'Suction': 'Zuigkracht', 'Scene': 'Sfeer', 'Routine': 'Routine',
  'Ready': 'Klaar', 'Cooking': 'Bezig', 'Starting later': 'Start later', 'Paused': 'Gepauzeerd', 'Needs attention': 'Actie nodig', 'Error': 'Fout', 'Stopping': 'Stopt',
  'Inside': 'Binnen', 'Ready at': 'Klaar om', 'Stop the oven': 'Oven stoppen', 'Programme': 'Programma', 'Temperature': 'Temperatuur', 'Time': 'Tijd',
  'Less time': 'Korter', 'More time': 'Langer', 'at': 'op', 'for': 'voor', 'Yes, start': 'Ja, starten',
  'Close the oven door first.': 'Doe eerst de ovendeur dicht.', 'Turn on remote start on the oven.': 'Zet afstandsstart aan op de oven.',
  'Someone is using the oven’s buttons.': 'Iemand gebruikt de knoppen van de oven.', 'The child lock is on.': 'Het kinderslot staat aan.',
  'Switch the oven on at its front panel first.': 'Zet de oven eerst aan via het bedieningspaneel.', 'The oven is busy. Stop it first or check its panel.': 'De oven is bezig. Stop hem eerst of kijk op het paneel.',
  'Now playing': 'Speelt nu', 'Lights off': 'Lampen uit', 'Lights': 'Lampen', 'Climate': 'Klimaat', 'Media': 'Media', 'Kitchen & cleaning': 'Keuken en schoonmaak', 'Other': 'Overig',
  'Happening now': 'Nu bezig',
  'Loading…': 'Laden…', 'Close': 'Sluiten', 'Open': 'Open', 'Closed': 'Dicht',
};
export function t(s: string): string { return lang.value === 'nl' ? (nl[s] ?? s) : s; }
