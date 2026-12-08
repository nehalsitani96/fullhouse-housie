# FullHouse Housie

Build a vibrant, mobile-first, 100% ONLINE Traditional Indian Housie (Tambola) web app UI called "FullHouse" using React, Tailwind CSS, and Lucide icons. Use realistic mock data for now—do NOT wire any backend or database yet.

Brand & Visual Identity:
- Brand Name: FullHouse (use the attached logo in the top header and lobby).
- Default Theme ("Royal Diwali"): Deep Royal Maroon (#5B1326), Marigold Gold (#E5A024), Warm Cream background (#FDF8F0), and crisp cream paper-textured Housie tickets with dark ink (#2A0A12) and bold circular maroon/gold daub stamps when tapped.
- Include a Theme Switcher in the top bar with 3 themes: "Royal Diwali" (default), "Classic Club" (emerald green & white), and "Neon Party" (dark purple & glowing gold/cyan).
- Make every screen look festive, energetic, clean, and modern—zero clutter.

Build these 5 screens with smooth navigation so I can preview every state:

1. Home Screen (100% Online Only — no offline mode):
   - FullHouse logo and tagline ("Traditional Indian Housie, Live with Friends").
   - Two prominent cards: "Create a Room" (choose between "Host-Led Live Room" or "Auto-Caller Room") and "Join a Room" (6-digit Room Code input + Player Name + Emoji Avatar picker).

2. Lobby / Waiting Room:
   - Giant 6-digit Room Code card with "Copy Code" and "Share on WhatsApp" buttons.
   - Live list of joined players with their avatars and ticket counts.
   - Host Configuration Panel (clean collapsible accordion/tabs):
     * Game Mode: Host-Led Live Room vs Auto-Caller Room.
     * Caller Voice Mode Toggle: "Classic Club English" vs "Hinglish Masala".
     * Call Speed Slider: 3s to 15s (for Auto-Call).
     * Tickets per Player: 1 to 6 (with Full Sheet = 6 tickets badge).
     * All 18 Traditional Indian Dividends (toggle switches with custom point/prize labels): Early 5 (Jaldi 5), Early 7 (Jaldi 7), Top Line, Middle Line, Bottom Line, Four Corners, Star, Breakfast, Lunch, Dinner, Bamboo, Temperature, Unlucky/Virgin Ticket (with call threshold input, default 15), Half Sheet Bonus, Full Sheet Bonus, 1st Full House, 2nd Full House, 3rd Full House.
     * Bogey (False Claim) Penalty Selector: Gentle (Warning + Buzzer), Standard (Lock Ticket for 3 Calls), Strict (Disqualify Ticket for That Prize).
     * Same-Number Tie Rule Toggle: "Split Prize on Same Number" vs "Fastest Finger Wins".
   - Big glowing "Start Game" button.

3. Live Game Screen — Player View (CRITICAL: Must fit cleanly on a mobile screen without awkward scrolling):
   - Compact Top Caller Strip: Animated glowing gold Current Number ball (e.g., 47) + its spoken rhyme subtitle + horizontal strip of the last 5 called numbers + Sound Mute/Unmute button + "1-90 Board" drawer button.
   - Center Ticket Area: Interactive 3x9 Indian Housie ticket(s) (if player has multiple tickets, show clean numbered tabs like Ticket 1, Ticket 2, or compact stacked view). Tapping any number stamps it with a satisfying animated daub mark. Include an "Auto-Daub" toggle switch.
   - Bottom Action Bar: Horizontal scrollable CLAIM buttons showing only the room's active dividends (clearly showing Open vs Already Won with winner's name). Below that, a compact Emoji Reaction bar (🔥 👏 😂 😱) and quick-chat chips ("Wait!", "Slow down!", "Bogey!").

4. Live Game Screen — Host Controls View (add a quick "Switch to Host View / Player View" demo toggle in the top corner so I can test both):
   - Big "Call Next Number" button + "Auto-Call Play/Pause" toggle + Voice Mode quick switch (English / Hinglish).
   - Clean, compact 1-90 Master Calling Board highlighting called numbers in gold and the latest number with a pulse ring.
   - Incoming Claim Alert popup showing the player's ticket with matched numbers highlighted and "Valid Win" / "Bogey" preview states.

5. Winner Celebration Modal & End-of-Game Podium:
   - Festive celebration popup with trophy icon, prize won, winner name(s) (supporting Tie-Split multiple winners), and a Bogey alert banner variant (red shake banner).
   - End-of-Game Summary screen listing every dividend and who won it, with a "Play Again in Same Room" button.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/8726af4e-a751-49ba-8fd1-288e7b065c9e).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
