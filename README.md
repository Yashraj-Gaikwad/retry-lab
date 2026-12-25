# Retry Lab

Crash a worker in the middle of a simulated ₹500 payment and replay what happens when the queue delivers the job again.

[Try the live demo](https://yashraj-gaikwad.github.io/retry-lab/)

Written in [Blood](https://github.com/anomalyco/blood). Start with the [shared simulation](simulation.blood), [WebAssembly export](browser.blood), or [terminal CLI](main.blood).

## Browser

To run it locally, serve the `web` directory and open [Retry Lab](http://127.0.0.1:4174/):

```sh
python -m http.server 4174 --bind 127.0.0.1 --directory web
```

Pick a strategy and crash point, select **Crash worker** to interrupt the first attempt, then select **Replay** to redeliver the job and see the final charge. The browser and terminal use the same Blood simulation. The browser runs it as WebAssembly and uses HTML controls and a JavaScript renderer for the timeline.

To rebuild the WebAssembly file, use Blood 0.0.23 with Clang that supports `wasm32` and `wasm-ld` available:

```sh
blood build retry_lab.browser_replay --dev --opt z --emit cdylib --target wasm32 -o web/retry-lab.wasm
```

The GitHub Pages workflow runs the Blood tests and rebuilds the demo from source before publishing.

## Terminal

Install [Blood 0.0.23](https://github.com/anomalyco/blood/releases/tag/v0.0.23) and its native build prerequisites for your platform. From this directory, run:

```sh
blood run
blood run -- scan
blood run -- replay charge-first after-charge
blood run -- replay claim-first after-claim
blood run -- replay provider-key after-charge
```

`demo` (the default) runs the three replays below. `scan` lists all eight applicable strategy and crash-point pairs. For example, only `claim-first` saves a claim and can crash at `after-claim`. `replay` prints the full trace for one pair. Use `blood run -- --help` for the available inputs.

On Windows, install the [Blood Windows prerequisites](https://github.com/anomalyco/blood/blob/v0.0.23/docs/windows-bootstrap.md). From a developer shell with Clang available, run `blood build -o out/retry-lab.exe` and then `./out/retry-lab.exe demo`.

| Strategy | Crash point | Total charged |
| --- | --- | ---: |
| `charge-first` | After the provider charges, before the worker records completion | ₹1,000 |
| `claim-first` | After the worker records a claim, before the provider charges | ₹0 |
| `provider-key` | After the provider charges, before the worker acknowledges | ₹500 |

The model uses one job, one crash, and one redelivery. Worker claims, completion records, and provider receipts survive the simulated crash. The fake provider honors one stable key for that payment. The app runs entirely in memory and makes no payment or network calls.

Run all tests with `blood test`. Use `blood test simulation.blood --engine vm` to run just the simulation tests without the native linker.

## License

[MIT](LICENSE)

The compiled WebAssembly includes the Blood runtime. Its upstream licenses and notices are in [licenses/blood](licenses/blood).
