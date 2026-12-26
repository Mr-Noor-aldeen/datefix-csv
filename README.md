# Fix a column of mixed dates

> Part of a set of thirty-six small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

Every export from a system that has been alive for a few years ends up with a date column like this:

```
12/03/2026
3 Mar 2026
45363
2026-02-28
31/01/2026
```

Sort it and it is nonsense. Load it into anything and half the rows go missing or land in the wrong month.

This page reads the column, converts each value to an ISO date, and tells you what it did with each row. Values that could genuinely be read two ways (`03/12/2026`) are marked as ambiguous and are converted using the order you pick, not silently guessed.

https://mr-noor-aldeen.github.io/datefix-csv/

Part of a set of thirty-six small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

## Formats it reads

- `2026-02-28`, and ISO timestamps (`2026-02-28T14:05:00Z`)
- `28/02/2026`, `28.02.2026`, `28-02-2026`, and two digit years (`28/02/26`)
- `3 Mar 2026`, `3 March 2026`, `Mar 3, 2026`, `1 Sept 2026`
- Spreadsheet serial numbers (`45363` means 12 March 2024)
- Unix seconds and milliseconds
- `2026/02/28`

Anything else is reported as not a date, with the original value kept in the output next to it.

## What the output looks like

The chosen column is replaced with the ISO date. Two columns are added: the status for that row, and the original value as it arrived. Nothing is thrown away, so you can check the result instead of trusting it.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Thirty-six checks: every format above, leap years, impossible dates like 29 February 2025, serial numbers, the shape of the output table, a date written in Arabic-Indic digits, and month names written out in Arabic - the Levantine names (كانون الأول, شباط, أيلول, تشرين الثاني) and the transliterated ones (يناير to ديسمبر) - as well as in English.
