# gusam

gusam is a small TypeScript tool for diff scan on JSON documents: it reads input, reports what it finds, and exits with a clear status code.

gusam: compact json utility for diff scan (typescript)


## Documentation

- [Usage guide](./USAGE.md): commands, flags and exit codes
- [Design notes](./DESIGN.md): scope and the decisions behind the output format
- [FAQ](./FAQ.md): common questions about diff scan
- [Changelog](./CHANGELOG.md): what changed in each release
- [Examples](./EXAMPLES.md): sample inputs and the reports they produce
- [Releases](https://github.com/fehoz/gusam/releases) and [wiki](https://github.com/fehoz/gusam/wiki)

## Why

Most projects meet this problem only at the edges, which is why it is easy to get wrong: integers above 2^53 lose precision when parsed as IEEE-754 doubles, and NaN and Infinity are not valid JSON even though JavaScript can print them.

## Usage

```sh
npx gusam input.json
```

Or from code:

```ts
import { run } from "./index";

const status = run(["--strict", "data.json"]);
console.log(status);
```

Exit status is 0 when every document passes, 1 when something needs attention, 2 on bad input.

## Edge cases it handles

- Key order is not significant, so canonical output needs an explicit sort.
- A UTF-8 byte order mark before the first brace breaks many strict parsers.
- Deeply nested arrays can exhaust a recursive parser's stack.

## Install

```sh
npm install github:fehoz/gusam
```

No runtime dependencies. Tested with Node 20+.

## Options

| Flag | What it does |
|---|---|
| `--fix` | write a corrected copy next to the input |
| `--strict` | fail on the first problem instead of collecting all of them |
| `--stdin` | read from standard input instead of a file |
| `--max N` | stop after N documents |

## Limitations

Only JSON syntax is checked; locale-specific formats are not detected.

## Contributing

Small pull requests with a test case are welcome.

## Background

Integers above 2^53 lose precision when parsed as IEEE-754 doubles. NaN and Infinity are not valid JSON even though JavaScript can print them. Key order is not significant, so canonical output needs an explicit sort. A UTF-8 byte order mark before the first brace breaks many strict parsers. Deeply nested arrays can exhaust a recursive parser's stack. Duplicate object keys are legal per RFC 8259 but most parsers keep only the last one.

## Example report

```
gusam: document 1: warn - integers above 2^53 lose precision when parsed as IEEE-754 d
gusam: document 2: ok - NaN and Infinity are not valid JSON even though JavaScript c
gusam: document 3: ok - key order is not significant, so canonical output needs an e
gusam: document 4: fix - a UTF-8 byte order mark before the first brace breaks many s
```

## Testing

The test suite feeds each edge case above through the index.ts entry point and compares the report byte for byte with a stored expectation. Add a fixture and an expected report for every bug you fix.

## Design choices

Findings are sorted so output is stable. The parser never guesses silently; it reports ambiguity. Defaults are strict; flags relax them.

## Changelog

- 0.1.0: first release.
