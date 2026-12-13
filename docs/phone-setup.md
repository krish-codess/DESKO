# Setting up an old Android phone as your DESKOS desk display

You don't need to factory reset or root the phone. Anything from roughly Android 8 with an
up-to-date Chrome works. The phone only displays DESKOS; all your data stays on the DESKOS server.

## 1. Connect to Wi-Fi

Settings → Network → Wi-Fi → join the same network as the computer running DESKOS
(or any network, if you use a hosted or Tailscale address).

## 2. Update Chrome

Play Store → search *Chrome* → Update. Old Chrome versions may not support everything.

## 3. Open DESKOS

In Chrome, type your DESKOS address, for example:

- `https://deskos.yourdomain.com` (hosted), or
- `https://yourlaptop.tailnet-name.ts.net` (Tailscale), or
- `http://192.168.1.50:8000` (same Wi-Fi, plain address — works, but see the note at the end)

Sign in with your account.

## 4. Install it

Chrome menu **⋮ → Install app** (or **Add to Home screen**). A DESKOS icon appears on the home
screen; opening it shows DESKOS without the browser bar.

## 5. Turn on Desk Mode

Tap **⛶** at the top right. The dashboard goes full screen and rotates through your slides.
Tap anywhere to show the controls; **Exit desk mode** is at the top right.
Tip: the installed app's long-press menu has a *Desk mode* shortcut.

## 6. Keep the screen on and charging

- Keep the phone on its charger.
- DESKOS asks the browser to keep the screen awake (works on HTTPS; the top-right note says
  "screen kept on" when active).
- As a backup: Settings → Display → **Screen timeout** → the longest option.
- Optional, if available: Settings → Developer options → **Stay awake** (screen stays on while
  charging). To enable Developer options: Settings → About phone → tap *Build number* 7 times.
- Many phones have a battery-protection setting (e.g. "charge to 85%") — turn it on if the phone
  will be plugged in permanently.

## 7. Stop Android from interrupting it

- Settings → Apps → Chrome → Battery → **Unrestricted** (wording varies: "Don't optimise").
- Turn off the lock screen if the phone never leaves your desk: Settings → Security → Screen lock → None.
- Lower brightness a little to reduce burn-in on OLED screens; Midnight and Plum themes are darkest.

## 8. Optional: kiosk behaviour

For a locked-down display that survives reboots, **Fully Kiosk Browser** (Play Store, free with
paid extras) can open your DESKOS address at startup, keep the screen on and hide system bars.
Set its *Start URL* to your DESKOS address + `/desk`. This is optional; DESKOS works without it.

## Notifications on the phone

Reminders show inside DESKOS while it's open. System notifications are optional
(Settings → Reminders → *Enable notifications*) and need HTTPS. Android may delay notifications to
save battery, especially if Chrome isn't set to *Unrestricted*. Treat them as helpful, not guaranteed.

## Swapping phones

Install DESKOS on the new phone and sign in. Nothing is stored only on the old phone.

## About plain `http://` addresses

On `http://192.168.x.x`, Chrome treats DESKOS as a normal website: it can't be installed as a real
app, can't keep the screen awake, can't show offline copies after a restart and can't receive push
notifications. Use the screen timeout setting above, or switch to an HTTPS address (see
[deployment.md](deployment.md#reaching-it-from-the-phone)).
