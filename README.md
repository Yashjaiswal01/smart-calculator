# Smart Calculator

A calculator that looks like a maths notebook, or a chalkboard in dark mode. It handles scientific sums, graphs, everyday money questions and plain-English maths.

![Notebook theme](docs/notebook.png)

## Features

- **Basic and scientific:** brackets, powers, roots, logs, trigonometry in degrees or radians, factorials and memory, with a live answer as you type
- **Plain-English sums:** `18% GST on 2500`, `split 1840 between 4`, `20% off 1999`, `emi 5 lakh at 9% for 5 years`, `5 km to miles`
- **Graphs:** up to three functions, with zoom, pan, value readout and the points where each crosses zero
- **Everyday tools:** loan EMI, GST, discount and age
- **Units:** length, weight, temperature, area, volume, speed, data and time, including gaj, tola and quintal
- **History:** saved in your browser; click an old sum or answer to reuse it
- **Comfortable to use:** two themes, Indian or international commas, full keyboard support and a phone layout

| Chalkboard theme | Graphs |
|---|---|
| ![Chalkboard theme](docs/chalkboard.png) | ![Graph page](docs/graph.png) |

## Run it

There is nothing to install. Download the project and double-click `index.html`.

## Keyboard

| Key | Does |
|---|---|
| `Enter` or `=` | Work out the answer |
| `Esc` | Clear |
| `sqrt(` `sin(` `pi` `ans` | Type functions and constants by name |

## How it works

| File | Job |
|---|---|
| `js/engine.js` | Splits a sum into tokens, builds a tree with a recursive-descent parser, then works it out. It never uses `eval()`. |
| `js/phrases.js` | Matches plain-English questions with rules. This is not an AI model. |
| `js/tools.js` | EMI, GST, discount, age and unit formulas |
| `js/graph.js` | Draws graphs on a canvas and finds zero crossings by bisection |
| `js/app.js` | Connects the page to everything else |

Run the tests with `node --test tests/*.test.js` (Node 18 or newer).

## Good to know

- `200 + 10%` gives 220, as on a pocket calculator. Write `200 + 0.1` for the plain sum.
- `1/2x` means `(1/2) × x`. Use brackets for `1/(2x)`.
- Answers show up to 12 significant digits.
- Loan and tax results are estimates. Check the terms with your bank, and the current GST rate, before relying on them.

## About the author

Made by [Yash Jaiswal](https://github.com/Yashjaiswal01), a B.Tech Computer Science student at SRM University, with help from Claude. See also his [Smart Travel Planner](https://github.com/Yashjaiswal01/smart-travel-planner).

Plain HTML, CSS and JavaScript. Fonts: Kalam and Hind (SIL Open Font License). MIT licensed.
