# plugin-age

WordPress doesn't tell you when a plugin gets closed or its author walks away. This does.

```
$ wp plugin list --field=name | npx github:sparrowplugins/plugin-age

closed     display-widgets       closed on 2021-01-30, Security Issue
abandoned  limit-login-attempts  last update 2023-04-04, tested up to 6.2
watch      hello-dolly           last update 2025-10-24, tested up to 6.9
ok         akismet               last update 2026-12-08, tested up to 7.2

4 checked, 2 to replace.
```

It reads the public WordPress.org plugin directory. No account, no dependencies, Node 18 or newer.

## What to give it

- a plugins folder: `npx github:sparrowplugins/plugin-age wp-content/plugins`
- a `composer.json` with `wpackagist-plugin/...` packages
- a file, or a pipe, with one slug per line

Plugins you bought or wrote yourself aren't in the directory. They show up as `unknown` and never fail the check. Careful with names, though: if your own plugin has the same folder name as one on WordPress.org, you'll see the other one's date.

## The rules

| Result | When |
|---|---|
| closed | WordPress.org took it down |
| abandoned | no update for 2 years (change it with `--years=3`) |
| watch | no update for half that time, or 3 or more WordPress versions behind |
| ok | everything else |

An old plugin isn't always a bad one. If you've looked at it and you're happy, use `--ignore=slug`.

## In GitHub Actions

```yaml
on:
  schedule: [{ cron: '0 6 * * 1' }]
jobs:
  plugins:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: sparrowplugins/plugin-age@v1
        with:
          path: composer.json
```

The job turns red when a plugin is closed or abandoned. Exit code 1 means that, 2 means something else went wrong, such as WordPress.org not answering.

## Rather not install anything?

Paste your list at [pluginage.sparrowplugins.com](https://pluginage.sparrowplugins.com/). Same rules, plus a daily list of popular plugins that nobody looks after.

MIT licence. Not affiliated with WordPress.org.
