# Seenlab for the web and Node

See the path to money on your site: who visits, signs up, sees your prices, starts a trial and pays, and which link brought them. No dependencies, no cookies.

One package for the browser, React, Next.js, Vue, Svelte, Angular, and for servers on Node 18+, Deno and Bun.

## Install

```sh
npm install github:MrEldin/seenlab-js
```

No build tool? [One script tag](#plain-html) is enough.

## Start

```js
import { Seenlab } from 'seenlab';

Seenlab.start('sl_xxxxxxxxxx');
```

Your key starts with `sl_`. Copy it in [Seenlab](https://seenlab.io): **Money → Connect**. It is public, so it may be in your site's code.

<details><summary><b>React</b></summary>

```jsx
import { SeenlabProvider } from 'seenlab/react';

<SeenlabProvider projectKey="sl_xxxxxxxxxx">
  <App />
</SeenlabProvider>
```

On your pricing component call `useSeenlabPaywall()`. Anywhere else: `const seenlab = useSeenlab(); seenlab.signup();`

</details>
<details><summary><b>Next.js</b></summary>

```jsx
// app/layout.jsx
import { SeenlabScript } from 'seenlab/next';

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
        <SeenlabScript projectKey="sl_xxxxxxxxxx" />
      </body>
    </html>
  );
}
```

On your pricing page put `<SeenlabPaywall />` (also from `seenlab/next`). It works inside server components.

</details>
<details><summary><b>Vue and Nuxt</b></summary>

```js
import { SeenlabPlugin } from 'seenlab/vue';

createApp(App).use(SeenlabPlugin, { projectKey: 'sl_xxxxxxxxxx' }).mount('#app');
```

In a component: `const seenlab = useSeenlab()` or `this.$seenlab`. In Nuxt, put this in `plugins/seenlab.client.js`:

```js
import { SeenlabPlugin } from 'seenlab/vue';

export default defineNuxtPlugin((nuxt) => {
  nuxt.vueApp.use(SeenlabPlugin, { projectKey: 'sl_xxxxxxxxxx' });
});
```

</details>
<details><summary><b>Svelte and SvelteKit</b></summary>

```svelte
<!-- src/routes/+layout.svelte -->
<script>
  import { onMount } from 'svelte';
  import { Seenlab } from 'seenlab';

  let { children } = $props();
  onMount(() => Seenlab.start('sl_xxxxxxxxxx'));
</script>

{@render children()}
```

</details>
<details><summary><b>Angular</b></summary>

```ts
// main.ts
import { Seenlab } from 'seenlab';

Seenlab.start('sl_xxxxxxxxxx');
```

</details>

### Plain HTML

```html
<script defer src="https://api.seenlab.io/s.js" data-site="sl_xxxxxxxxxx"></script>
```

Then call `seenlab('signup')`, `seenlab('paywall')`, `seenlab('trial')` or `seenlab('purchase', 49)`. Use the script or the package, not both. If both are there, visits still count once.

## That's it. This now works by itself

- **Visits**, also in apps that change the page without loading it.
- **Where people came from**: your Seenlab link, `utm_source`, or the site that linked to you. It is remembered for 30 days, so a later sign-up counts for the right link.
- **Seenlab links on your own address** (`yoursite.com/?via=name`): the click is counted. When that link leads to an app, a phone goes on to the App Store or Google Play, as you set it up in Seenlab.

You can also name your welcome page in Seenlab. Then sign-ups are counted without any code.

## Tell us about the paywall

One line where people see your prices:

```js
Seenlab.paywall();
```

And the steps after it, where they happen:

```js
Seenlab.signup();                          // someone made an account
Seenlab.trial();                           // a free trial started
Seenlab.purchase(49, 'USD', 'inv_123');    // someone paid
Seenlab.track('report exported');          // anything else
```

Do you use Stripe or Paddle? Connect them in Seenlab (**Money → Connect**) and leave out `purchase`.

## On your server

Calls from a server cannot be blocked by the browser, so they are the best place for sign-ups and payments.

```js
import { Seenlab } from 'seenlab';

const seenlab = new Seenlab(process.env.SEENLAB_KEY);

seenlab.signup(user.id);
seenlab.purchase(user.id, 49, 'USD', 'inv_123');
seenlab.track(user.id, 'report exported');
```

The calls return at once and events are sent in the background. In serverless functions (Vercel, Lambda, Workers) add `await seenlab.flush()` before the end.

Call `signup` in one place only, the browser or the server. They know the person under different ids, so calling both counts two sign-ups.

## All calls

In the browser:

| Call | When |
| --- | --- |
| `Seenlab.start('sl_…')` | Once. Options: `{ debug: true }`, `{ pageviews: false }`. |
| `Seenlab.signup()` | The visitor made an account. |
| `Seenlab.paywall()` | The visitor saw your prices. |
| `Seenlab.trial()` | The visitor started a free trial. |
| `Seenlab.purchase(49, 'USD', 'id')` | The visitor paid. With an id the same payment never counts twice. |
| `Seenlab.track('name')` | Anything else. |
| `Seenlab.optOut(true)` | Stop in this browser and delete what was kept. `false` starts again. |

On a server:

| Call | When |
| --- | --- |
| `new Seenlab('sl_…')` | Once. Options: `{ debug: true }`. |
| `seenlab.signup(customerId)` | The customer made an account. |
| `seenlab.paywall(customerId)` | The customer saw your prices. |
| `seenlab.trial(customerId)` | The customer started a free trial. |
| `seenlab.purchase(customerId, 49, 'USD', 'id')` | The customer paid. |
| `seenlab.track(customerId, 'name')` | Anything else. |
| `await seenlab.flush()` | Send now. Only needed in serverless functions and scripts. |

Every server call takes `{ country: 'DE' }` as its last argument, if you know it. Names have at most 40 characters: a-z, 0-9, `_`, `.`, `-` and spaces. Capital letters become small ones.

## See that it works

```js
Seenlab.start('sl_xxxxxxxxxx', { debug: true });       // browser: look at the console
new Seenlab(process.env.SEENLAB_KEY, { debug: true }); // server: look at the log
```

You see one line for everything that is sent, with the server's answer:

```
[Seenlab] sent open, paywall → 200, counted 2 of 2
```

The event shows in Seenlab a few seconds later. Page visits and sign-ups in the browser are shown as "sent", without a count.

## What is sent, and what never is

**Sent from the browser:** a random id kept in this site's `localStorage`, the event's name and time, the page's path (without what comes after `?`), where the visitor came from, and the country of the browser's language.

**Sent from your server:** your id for the customer, the event's name and time, and for a purchase the amount, currency and transaction id. An id of 8 to 64 letters, digits and dashes is sent as it is. Any other id, such as `42` or an email, is turned into a SHA-256 hash first. A number or an email can be guessed back from its hash, so a random id is the better choice.

**Never sent:** names, emails, or anything typed into your site. There are no cookies, no fingerprinting, and nothing is shared with ad networks. As with every request on the internet, our server sees the IP address. It uses it to stop abuse and never keeps it readable.

## Questions

**Does it slow my site down?**<br>
No. It is a few kilobytes, loads nothing else, and sends events in the background.

**What happens without internet?**<br>
Events wait in `localStorage` (up to 1,000) and are sent later. Page visits are not kept.

**What if someone leaves the page right after a click?**<br>
The browser sends what is left after the page is gone (`sendBeacon`).

**What about tests and development?**<br>
Everything counts, so you can see that it works. Call `start` only in production if you do not want that. On a server, a client without a key does nothing.

**What if I send something twice?**<br>
Sign-up, paywall and trial count once per person, and a purchase counts once per transaction id. Your own events count every time.

**How does someone opt out (GDPR)?**<br>
Call `Seenlab.optOut(true)`. It stops everything in that browser, deletes what was kept, and is remembered. Seenlab uses no cookies, but it does keep a random id in `localStorage`. If you ask for consent first, call `Seenlab.start` only after a yes.

**My site has a Content Security Policy.**<br>
Add `https://api.seenlab.io` to `connect-src`, and to `script-src` if you use the script tag.

**Which licence?**<br>
[MIT](LICENSE). Use it anywhere.
