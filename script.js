/* ---------- elements ---------- */

const displayEl = document.getElementById("display");
const expressionEl = document.getElementById("expression");
const previewEl = document.getElementById("preview");
const historyEl = document.getElementById("history");
const modeTag = document.getElementById("modeTag");
const modeKey = document.getElementById("modeKey");
const keysEl = document.querySelector(".keys");
const secondKey = document.querySelector('[data-action="second"]');

/* ---------- state ---------- */

const state = {
  expr: "",
  preview: "",
  history: "",
  error: false,
  justEvaluated: false,
  second: false,
  degrees: true,
};

const FUNCTIONS = ["sin⁻¹", "cos⁻¹", "tan⁻¹", "sin", "cos", "tan", "ln", "log", "√", "∛", "inv"];
const OP_CHARS = ["+", "−", "×", "÷", "^"];
const FN_SUFFIXES = [
  "sin⁻¹(", "cos⁻¹(", "tan⁻¹(", "10^(", "e^(", "inv(",
  "sin(", "cos(", "tan(", "log(", "ln(", "√(", "∛(",
];

/* ---------- tokenizer ---------- */

function tokenize(input) {
  const tokens = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (ch === " ") {
      i += 1;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      const match = input
        .slice(i)
        .match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
      if (!match) throw new Error("Invalid number");
      tokens.push({ type: "num", value: parseFloat(match[0]) });
      i += match[0].length;
      continue;
    }

    const rest = input.slice(i);
    const fn = FUNCTIONS.find((name) => rest.startsWith(name));
    if (fn) {
      tokens.push({ type: "func", name: fn });
      i += fn.length;
      continue;
    }

    if (ch === "π") {
      tokens.push({ type: "const", name: "pi" });
      i += 1;
      continue;
    }
    if (ch === "e") {
      tokens.push({ type: "const", name: "e" });
      i += 1;
      continue;
    }

    const op = {
      "+": "+",
      "−": "-",
      "-": "-",
      "×": "*",
      "*": "*",
      "÷": "/",
      "/": "/",
      "^": "^",
      "!": "!",
      "%": "%",
    }[ch];

    if (op) {
      tokens.push({ type: "op", value: op });
      i += 1;
      continue;
    }

    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i += 1;
      continue;
    }

    throw new Error("Unexpected character: " + ch);
  }

  return tokens;
}

/* ---------- parser ---------- */

function factorial(n) {
  if (!Number.isInteger(n) || n < 0) throw new Error("Invalid factorial");
  if (n > 170) return Infinity;
  let result = 1;
  for (let i = 2; i <= n; i += 1) result *= i;
  return result;
}

function toRadians(value) {
  return state.degrees ? (value * Math.PI) / 180 : value;
}

function fromRadians(value) {
  return state.degrees ? (value * 180) / Math.PI : value;
}

function applyFunction(name, arg) {
  switch (name) {
    case "sin":
      return Math.sin(toRadians(arg));
    case "cos":
      return Math.cos(toRadians(arg));
    case "tan":
      return Math.tan(toRadians(arg));
    case "sin⁻¹":
      return fromRadians(Math.asin(arg));
    case "cos⁻¹":
      return fromRadians(Math.acos(arg));
    case "tan⁻¹":
      return fromRadians(Math.atan(arg));
    case "ln":
      return Math.log(arg);
    case "log":
      return Math.log10(arg);
    case "√":
      return Math.sqrt(arg);
    case "∛":
      return Math.cbrt(arg);
    case "inv":
      return 1 / arg;
    default:
      throw new Error("Unknown function");
  }
}

function evaluateExpression(text) {
  const tokens = tokenize(text);
  let pos = 0;

  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  function parseExpression() {
    let value = parseTerm();

    while (peek() && peek().type === "op" && (peek().value === "+" || peek().value === "-")) {
      const op = next().value;
      const rhs = parseTerm();
      value = op === "+" ? value + rhs : value - rhs;
    }

    return value;
  }

  function startsPrimary(token) {
    return (
      token &&
      (token.type === "num" ||
        token.type === "const" ||
        token.type === "func" ||
        token.type === "lparen")
    );
  }

  function parseTerm() {
    let value = parseUnary();

    while (true) {
      const token = peek();

      if (token && token.type === "op" && (token.value === "*" || token.value === "/")) {
        next();
        const rhs = parseUnary();
        value = token.value === "*" ? value * rhs : value / rhs;
      } else if (startsPrimary(token)) {
        value *= parseUnary();
      } else {
        break;
      }
    }

    return value;
  }

  function parseUnary() {
    const token = peek();

    if (token && token.type === "op" && (token.value === "+" || token.value === "-")) {
      next();
      const value = parseUnary();
      return token.value === "-" ? -value : value;
    }

    return parsePower();
  }

  function parsePower() {
    const base = parsePostfix();
    const token = peek();

    if (token && token.type === "op" && token.value === "^") {
      next();
      const exponent = parseUnary();
      return Math.pow(base, exponent);
    }

    return base;
  }

  function parsePostfix() {
    let value = parsePrimary();

    while (peek() && peek().type === "op" && (peek().value === "!" || peek().value === "%")) {
      const op = next().value;
      value = op === "!" ? factorial(value) : value / 100;
    }

    return value;
  }

  function parsePrimary() {
    const token = next();
    if (!token) throw new Error("Missing value");

    if (token.type === "num") return token.value;
    if (token.type === "const") return token.name === "pi" ? Math.PI : Math.E;

    if (token.type === "lparen") {
      const value = parseExpression();
      const close = next();
      if (!close || close.type !== "rparen") throw new Error("Unclosed parenthesis");
      return value;
    }

    if (token.type === "func") {
      const open = next();
      if (!open || open.type !== "lparen") throw new Error("Missing parenthesis");
      const value = parseExpression();
      const close = next();
      if (!close || close.type !== "rparen") throw new Error("Unclosed parenthesis");
      return applyFunction(token.name, value);
    }

    throw new Error("Unexpected token");
  }

  const result = parseExpression();
  if (pos < tokens.length) throw new Error("Unexpected trailing input");
  return result;
}

/* ---------- formatting ---------- */

function formatResult(value) {
  if (!Number.isFinite(value)) return "Error";
  if (Math.abs(value) < 1e-12) value = 0;

  const rounded = Number(value.toPrecision(12));
  const abs = Math.abs(rounded);
  let text;

  if (abs !== 0 && (abs >= 1e12 || abs < 1e-9)) {
    text = rounded.toExponential(8).replace(/\.?0+e/, "e");
  } else {
    text = String(rounded);
  }

  if (text.startsWith("-")) text = "−" + text.slice(1);
  return text;
}

function closeParens(text) {
  const open = (text.match(/\(/g) || []).length;
  const close = (text.match(/\)/g) || []).length;
  return text + ")".repeat(Math.max(0, open - close));
}

/* ---------- input helpers ---------- */

function isOpChar(ch) {
  return OP_CHARS.includes(ch);
}

function lastChar() {
  return state.expr.slice(-1);
}

function needsImplicitMultiply() {
  return /[0-9.]/.test(lastChar()) || endsWithClosedValue();
}

function openParens() {
  const open = (state.expr.match(/\(/g) || []).length;
  const close = (state.expr.match(/\)/g) || []).length;
  return open - close;
}

function startNewEntry() {
  state.expr = "";
  state.history = "";
  state.preview = "";
  state.error = false;
  state.justEvaluated = false;
}

/* ---------- editing actions ---------- */

function inputDigit(digit) {
  if (state.error || state.justEvaluated) startNewEntry();

  if (endsWithClosedValue()) {
    state.expr += "×";
  }

  const match = state.expr.match(/(\d*\.?\d*)$/);
  const segment = match ? match[1] : "";

  if (segment.replace(/\./g, "").length >= 15) return;

  if (segment === "0") {
    state.expr = state.expr.slice(0, -1) + digit;
  } else {
    state.expr += digit;
  }

  state.justEvaluated = false;
  update();
}

// Digits after a completed constant or ")" need an explicit multiply sign.
function endsWithClosedValue() {
  const ch = lastChar();
  return ch === ")" || ch === "π" || ch === "e" || ch === "!" || ch === "%";
}

function inputDecimal() {
  if (state.error || state.justEvaluated) startNewEntry();

  if (endsWithClosedValue()) return;

  const match = state.expr.match(/(\d*\.?\d*)$/);
  const segment = match ? match[1] : "";

  if (segment.includes(".")) return;

  if (segment === "") {
    state.expr += "0.";
  } else {
    state.expr += ".";
  }

  state.justEvaluated = false;
  update();
}

function inputOperator(op) {
  if (state.error) return;

  const expr = state.expr;

  if (!expr || expr === "−") return;

  const ch = expr.slice(-1);

  if (ch === "(") {
    if (op === "−") {
      state.expr += "−";
      state.justEvaluated = false;
      update();
    }
    return;
  }

  if (ch === "^" && op === "−") {
    state.expr += "−";
    state.justEvaluated = false;
    update();
    return;
  }

  if (isOpChar(ch)) {
    state.expr = expr.slice(0, -1) + op;
    state.justEvaluated = false;
    update();
    return;
  }

  state.expr = expr + op;
  state.justEvaluated = false;
  update();
}

function inputSquare(power) {
  if (state.error) return;

  const ch = lastChar();
  if (ch === "" || ch === "(" || isOpChar(ch)) return;

  state.expr += power;
  state.justEvaluated = false;
  update();
}

function inputParen(paren) {
  if (paren === "(") {
    if (state.error || state.justEvaluated) startNewEntry();
    if (needsImplicitMultiply()) state.expr += "×";
    state.expr += "(";
    state.justEvaluated = false;
    update();
    return;
  }

  if (state.justEvaluated) return;
  if (openParens() <= 0) return;

  const ch = lastChar();
  if (ch === "" || ch === "(" || isOpChar(ch)) return;

  state.expr += ")";
  update();
}

function inputConstant(constant) {
  if (state.error || state.justEvaluated) startNewEntry();
  if (needsImplicitMultiply()) state.expr += "×";
  state.expr += constant;
  state.justEvaluated = false;
  update();
}

function inputFunction(fn) {
  if (state.error || state.justEvaluated) startNewEntry();
  if (needsImplicitMultiply()) state.expr += "×";
  state.expr += fn;
  state.justEvaluated = false;
  update();
}

function inputPostfix(op) {
  if (state.error) return;

  const ch = lastChar();
  if (ch === "" || ch === "!" || ch === "%") return;
  if (!(/[0-9]/.test(ch) || ch === ")" || ch === "π" || ch === "e")) return;

  state.expr += op;
  state.justEvaluated = false;
  update();
}

function toggleSign() {
  if (state.error) return;

  const expr = state.expr;
  if (!expr) {
    state.expr = "−";
    state.justEvaluated = false;
    update();
    return;
  }

  const match = expr.match(/(\d+\.?\d*)$/);

  if (match) {
    const start = expr.length - match[1].length;
    const before = expr.slice(0, start);
    const ch = before.slice(-1);
    const prior = before.slice(-2, -1);

    if (ch === "−" && (before.length === 1 || isOpChar(prior) || prior === "(")) {
      state.expr = before.slice(0, -1) + match[1];
    } else {
      state.expr = before + "−" + match[1];
    }
  } else if (expr.endsWith("π") || expr.endsWith("e")) {
    const before = expr.slice(0, -1);
    const ch = before.slice(-1);
    const prior = before.slice(-2, -1);

    if (ch === "−" && (before.length === 1 || isOpChar(prior) || prior === "(")) {
      state.expr = before.slice(0, -1) + expr.slice(-1);
    } else {
      state.expr = before + "−" + expr.slice(-1);
    }
  } else {
    return;
  }

  state.justEvaluated = false;
  update();
}

function backspace() {
  if (state.error) {
    clearAll();
    return;
  }
  if (state.justEvaluated || !state.expr) return;

  const suffix = FN_SUFFIXES.find((fn) => state.expr.endsWith(fn));
  state.expr = suffix
    ? state.expr.slice(0, -suffix.length)
    : state.expr.slice(0, -1);

  update();
}

function clearAll() {
  startNewEntry();
  state.justEvaluated = false;
  render();
}

function handleEquals() {
  if (!state.expr) return;

  const closed = closeParens(state.expr);
  let text;

  try {
    text = formatResult(evaluateExpression(closed));
  } catch {
    showError();
    return;
  }

  if (text === "Error") {
    showError();
    return;
  }

  state.history = closed + " =";
  state.expr = text;
  state.preview = "";
  state.error = false;
  state.justEvaluated = true;
  render();
}

/* ---------- preview + rendering ---------- */

function computePreview() {
  state.preview = "";

  const raw = state.expr.trim();
  if (!raw || raw === "−") return;

  try {
    const text = formatResult(evaluateExpression(closeParens(raw)));
    if (text === "Error") return;
    if (text !== raw.replace(/\s+/g, "")) {
      state.preview = text;
    }
  } catch {
    /* an incomplete expression has no preview */
  }
}

function update() {
  state.history = "";
  state.error = false;
  computePreview();
  render();
}

function render() {
  const hasExpr = state.expr.length > 0;
  expressionEl.textContent = hasExpr ? state.expr : "0";
  expressionEl.classList.toggle("placeholder", !hasExpr);

  const length = state.expr.length;
  expressionEl.classList.toggle("small", length > 14 && length <= 22);
  expressionEl.classList.toggle("tiny", length > 22);

  historyEl.textContent = state.history || "";
  modeTag.textContent = state.degrees ? "DEG" : "RAD";

  if (state.error) {
    previewEl.textContent = "Error";
    previewEl.classList.add("error");
  } else {
    previewEl.classList.remove("error");
    previewEl.textContent = state.preview ? `= ${state.preview}` : "\u00A0";
  }

  expressionEl.scrollLeft = expressionEl.scrollWidth;
}

function clearError() {
  if (!state.error) return;
  state.error = false;
  render();
}

function showError() {
  state.error = true;
  state.preview = "";
  render();

  displayEl.classList.remove("shake");
  void displayEl.offsetWidth;
  displayEl.classList.add("shake");
  setTimeout(() => displayEl.classList.remove("shake"), 320);
}

/* ---------- toggles ---------- */

function toggleSecond() {
  state.second = !state.second;

  keysEl.querySelectorAll("[data-alt-key]").forEach((button) => {
    if (state.second) {
      if (button.dataset.primaryStored !== "1") {
        button.dataset.primaryKey = button.dataset.key;
        button.dataset.primaryStored = "1";
      }
      button.dataset.key = button.dataset.altKey;
      button.textContent = button.dataset.altLabel;
    } else {
      button.dataset.key = button.dataset.primaryKey;
      button.textContent = button.dataset.label;
    }
    button.setAttribute("aria-label", button.textContent);
  });

  secondKey.classList.toggle("active", state.second);
  secondKey.setAttribute("aria-pressed", String(state.second));
}

function toggleMode() {
  state.degrees = !state.degrees;
  const label = state.degrees ? "DEG" : "RAD";
  modeKey.textContent = label;
  modeTag.textContent = label;
  update();
}

/* ---------- dispatch ---------- */

function handleKey(key) {
  if (/^[0-9]$/.test(key)) {
    inputDigit(key);
  } else if (key === ".") {
    inputDecimal();
  } else if (OP_CHARS.includes(key)) {
    inputOperator(key);
  } else if (key === "(" || key === ")") {
    inputParen(key);
  } else if (key === "!" || key === "%") {
    inputPostfix(key);
  } else if (key === "^2" || key === "^3") {
    inputSquare(key);
  } else if (key === "π" || key === "e") {
    inputConstant(key);
  } else if (key.endsWith("(")) {
    inputFunction(key);
  }
}

function handleAction(action) {
  switch (action) {
    case "clear":
      clearAll();
      break;
    case "second":
      toggleSecond();
      break;
    case "mode":
      toggleMode();
      break;
    case "backspace":
      backspace();
      break;
    case "sign":
      toggleSign();
      break;
    case "equals":
      handleEquals();
      break;
  }
}

/* ---------- events ---------- */

keysEl.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  if (button.dataset.action) {
    handleAction(button.dataset.action);
  } else if (button.dataset.key !== undefined) {
    handleKey(button.dataset.key);
  }
});

const keyMap = {
  Enter: "=",
  "=": "=",
  "+": "+",
  "-": "−",
  "*": "×",
  x: "×",
  X: "×",
  "/": "÷",
  "^": "^",
  "(": "(",
  ")": ")",
  "!": "!",
  "%": "%",
  ".": ".",
  ",": ".",
  p: "π",
  P: "π",
  e: "e",
  E: "e",
};

function pulse(button) {
  if (!button) return;
  button.classList.add("pressed");
  setTimeout(() => button.classList.remove("pressed"), 130);
}

function flashByKey(key) {
  pulse(
    Array.from(keysEl.querySelectorAll("[data-key]")).find(
      (button) => button.dataset.key === key
    )
  );
}

function flashByAction(action) {
  pulse(keysEl.querySelector(`[data-action="${action}"]`));
}

window.addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  const key = event.key;

  if (/^[0-9]$/.test(key)) {
    event.preventDefault();
    handleKey(key);
    flashByKey(key);
    return;
  }

  if (key === "Backspace") {
    event.preventDefault();
    backspace();
    flashByAction("backspace");
    return;
  }

  if (key === "Escape" || key === "Delete" || key === "c" || key === "C") {
    event.preventDefault();
    clearError();
    clearAll();
    flashByAction("clear");
    return;
  }

  if (key === "Enter" || key === "=") {
    event.preventDefault();
    clearError();
    handleEquals();
    flashByAction("equals");
    return;
  }

  const mapped = keyMap[key];
  if (mapped !== undefined) {
    event.preventDefault();
    handleKey(mapped);
    flashByKey(mapped);
  }
});

/* ---------- init ---------- */

// Remember the primary label/key of every alternative button up front.
keysEl.querySelectorAll("[data-alt-key]").forEach((button) => {
  button.dataset.primaryKey = button.dataset.key;
  button.dataset.primaryStored = "1";
});

render();
