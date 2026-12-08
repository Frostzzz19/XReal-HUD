# XClaude OS HUD

_An unofficial personal project. Not made by, endorsed by or affiliated with XREAL or Anthropic._

A see-through heads-up display for XREAL glasses (made for the xbx A01). Black is transparent in the glasses, so only one light-blue column on the right lights up: clock, turn-by-turn directions and a Claude chat.

## Use it
1. Plug the glasses into your iPhone (USB-C) or Windows PC. They act as a mirrored or second screen in normal 2D mode.
2. iPhone: open the site in Safari, tap Share › Add to Home Screen, then open XClaude from the home screen and turn the phone sideways.
   Windows: open the site in Edge or Chrome, drag the window to the glasses display, press F11.
3. Press and hold the black left side of the screen (or press S) to open Setup and paste an Anthropic API key from https://console.anthropic.com. The key is kept only in that browser's local storage, never in this repository.

## What it does
- **Ask:** talk or type to Claude, a daily briefing (date, weather, timers), timers and reminders shown as countdown cards.
- **Navigate:** turn-by-turn directions (walk, cycle, drive), speedometer, live compass strip.
- **Apps:** flight radar (aircraft around you), song lyrics (AudD recognition + synced lyrics from LRCLIB), look and ask (photo to Claude), teleprompter, live translation.
- **Settings:** side, size, brightness, units, Claude model, API keys, translation languages.

## Controls
The empty black side of the phone is a touchpad: tap to talk, swipe up to type, swipe down to stop directions, swipe sideways to hide the chat, press and hold for Setup.
Keyboard: Space talk, T type, G go to, S setup, H hide chat, Esc close.

Say or type "take me to …" and Claude starts directions.

## Services used
- Claude: Anthropic Messages API, called directly from the browser with your own key.
- Song recognition: AudD (audd.io) with your own token, entered in Settings. Lyrics: LRCLIB. Flights: adsb.lol, with OpenSky as backup. Weather: Open-Meteo.
- Place search: OpenStreetMap Nominatim. Routes: OSRM at routing.openstreetmap.de (walking, cycling, driving). Both are free community services with fair-use limits.
