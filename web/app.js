const strategies = [
  { points: [1, 3, 4], defaultPoint: 3 },
  { points: [1, 2, 3], defaultPoint: 2 },
  { points: [1, 3], defaultPoint: 3 },
];

const pointLabels = {
  1: "After receiving the job",
  2: "After saving the claim",
  3: "After provider charges",
  4: "After recording completion",
};

// IDs are the timeline event codes exported by browser.blood.
const events = {
  1: ["Job received", "The worker starts processing order-001."],
  2: ["Claim saved", "The claim survives a worker crash."],
  3: ["Charge skipped", "The worker sees the claim and acknowledges the job."],
  4: ["Charge skipped", "The worker sees a completion record and acknowledges."],
  5: ["Stable key sent", "The payment request uses key order-001."],
  6: ["Original receipt returned", "The provider recognizes the same key.", "success"],
  7: ["Provider charges ₹500", "The charge survives a worker crash.", "provider"],
  8: ["Completion recorded", "The worker saves that the charge succeeded."],
  9: ["Job acknowledged", "The queue can remove the job.", "success"],
  10: ["Worker crashed", "No acknowledgement reached the queue.", "crash"],
  11: ["Job redelivered", "The queue sends order-001 again."],
};

const outcomes = [
  ["Missed payment", "The saved claim makes the retry skip the charge.", "failure"],
  ["One payment", "The customer is charged the expected amount.", "success"],
  ["Duplicate payment", "Both attempts charged the customer.", "failure"],
];

const controls = document.querySelector("#strategies");
const pointControl = document.querySelector("#crash-point");
const crashButton = document.querySelector("#crash");
const replayButton = document.querySelector("#replay");
const timeline = document.querySelector("#timeline");
const phase = document.querySelector("#phase");
const announcement = document.querySelector("#announcement");
const result = document.querySelector("#result");
const resultTitle = document.querySelector("#result-title");
const resultDetail = document.querySelector("#result-detail");
const resultAmount = document.querySelector("#result-amount");
const providerAssumption = document.querySelector("#provider-assumption");
const runtime = document.querySelector("#runtime");
const error = document.querySelector("#load-error");
const amounts = new Intl.NumberFormat("en-IN");

let replayInBlood;
let scenario;
let state = "ready";

function decodeReplay(raw) {
  if (raw === 0n) throw new Error("Blood rejected this scenario");
  let packed = BigInt.asUintN(64, raw);
  const charges = Number(packed & 15n);
  const codes = [];
  while ((packed >>= 4n) !== 0n) codes.push(Number(packed & 15n));

  const redelivery = codes.indexOf(11);
  if (!outcomes[charges] || redelivery < 2 || codes[redelivery - 1] !== 10 || codes.some(code => !events[code])) {
    throw new Error("Unexpected Blood timeline data");
  }
  return { charges, first: codes.slice(0, redelivery), second: codes.slice(redelivery) };
}

function text(tag, value, className) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = value;
  return element;
}

function attempt(heading, steps, emptyMessage) {
  const section = document.createElement("section");
  section.className = "attempt";
  section.append(text("h3", heading));
  if (steps.length === 0) {
    section.append(text("p", emptyMessage, "empty-line"));
    return section;
  }

  const list = document.createElement("ol");
  list.className = "events";
  for (const [title, detail, tone = "worker"] of steps) {
    const item = document.createElement("li");
    item.className = "event";
    item.dataset.tone = tone;
    item.append(text("span", title, "event-title"), text("span", detail, "event-detail"));
    list.append(item);
  }
  section.append(list);
  return section;
}

function render() {
  const completed = state === "complete";
  const first = scenario.first.map(code => events[code]);
  if (state === "ready") {
    first[first.length - 1] = ["Crash point", `${pointLabels[pointControl.value]}.`, "pending"];
  }
  const second = attempt(
    "Attempt 2 · Redelivery",
    completed ? scenario.second.map(code => events[code]) : [],
    state === "ready" ? "Crash the worker to interrupt the first attempt." : "Select Replay to redeliver the job.",
  );
  if (completed) second.classList.add("revealed");
  timeline.replaceChildren(attempt("Attempt 1 · Original job", first), second);

  phase.dataset.state = state;
  phase.textContent = { ready: "Ready to crash", crashed: "Worker crashed", complete: "Replay complete" }[state];
  crashButton.disabled = state === "crashed";
  replayButton.disabled = state === "ready";
  providerAssumption.hidden = !completed || controls.querySelector(":checked").value !== "2";

  if (completed) {
    const [title, detail, tone] = outcomes[scenario.charges];
    const amount = `₹${amounts.format(scenario.charges * 500)}`;
    result.dataset.tone = tone;
    resultTitle.textContent = title;
    resultDetail.textContent = detail;
    resultAmount.textContent = amount;
    resultAmount.removeAttribute("aria-hidden");
    announcement.textContent = `Replay complete. ${title}. Total charged: ${amount}.`;
  } else {
    delete result.dataset.tone;
    resultTitle.textContent = "Payment outcome";
    resultDetail.textContent = state === "crashed" ? "Replay the job to see the final amount." : "The final amount appears after replay.";
    resultAmount.textContent = "—";
    resultAmount.setAttribute("aria-hidden", "true");
    announcement.textContent = state === "crashed"
      ? "Worker crashed. Replay is available."
      : `Ready to crash. ${pointLabels[pointControl.value]}.`;
  }
}

function setScenario(strategyChanged) {
  const strategy = Number(controls.querySelector(":checked").value);
  if (strategyChanged) {
    pointControl.replaceChildren(...strategies[strategy].points.map(id => new Option(pointLabels[id], id)));
    pointControl.value = strategies[strategy].defaultPoint;
  }
  scenario = decodeReplay(replayInBlood(strategy, Number(pointControl.value)));
  state = "ready";
  render();
}

async function start() {
  try {
    const response = await fetch(new URL("./retry-lab.wasm", import.meta.url));
    if (!response.ok) throw new Error(`Engine request failed (${response.status})`);
    const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
    replayInBlood = instance.exports.retry_lab_replay;
    setScenario(true);
    controls.disabled = false;
    pointControl.disabled = false;
    runtime.classList.add("ready");
    runtime.lastChild.textContent = "Blood / WebAssembly";
  } catch (cause) {
    console.error(cause);
    crashButton.disabled = true;
    replayButton.disabled = true;
    timeline.replaceChildren();
    phase.textContent = "Unavailable";
    runtime.lastChild.textContent = "Blood engine unavailable";
    error.textContent = "The Blood engine could not load. Serve this folder over HTTP and check that retry-lab.wasm is present, then reload.";
    error.hidden = false;
  } finally {
    timeline.setAttribute("aria-busy", "false");
  }
}

controls.addEventListener("change", () => setScenario(true));
pointControl.addEventListener("change", () => setScenario(false));
crashButton.addEventListener("click", () => {
  state = "crashed";
  render();
  replayButton.focus();
});
replayButton.addEventListener("click", () => {
  const strategy = Number(controls.querySelector(":checked").value);
  scenario = decodeReplay(replayInBlood(strategy, Number(pointControl.value)));
  state = "complete";
  render();
  if (result.getBoundingClientRect().bottom > window.innerHeight) {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    result.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "instant" : "smooth" });
  }
});

start();
