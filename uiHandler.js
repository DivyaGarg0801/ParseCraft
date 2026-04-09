import { parseGrammar, tokenizeInput } from './grammarParser.js';
import { computeFirst, computeFollow } from './firstFollow.js';
import { buildLL1Table, parseLL1 } from './ll1Parser.js';
import { buildLR1Table, parseLR1 } from './lr1Parser.js';

const elements = {
  grammarInput: document.getElementById('grammarInput'),
  parseGrammarBtn: document.getElementById('parseGrammarBtn'),
  computeAllBtn: document.getElementById('computeAllBtn'),
  loadExampleBtn: document.getElementById('loadExampleBtn'),
  exportJsonBtn: document.getElementById('exportJsonBtn'),
  toggleThemeBtn: document.getElementById('toggleThemeBtn'),
  inputString: document.getElementById('inputString'),
  runLl1Btn: document.getElementById('runLl1Btn'),
  runLr1Btn: document.getElementById('runLr1Btn'),
  firstTables: document.getElementById('firstTables'),
  followTables: document.getElementById('followTables'),
  ll1Table: document.getElementById('ll1Table'),
  ll1Conflict: document.getElementById('ll1Conflict'),
  lr1States: document.getElementById('lr1States'),
  lr1Table: document.getElementById('lr1Table'),
  lr1Conflict: document.getElementById('lr1Conflict'),
  traceOutput: document.getElementById('traceOutput'),
  statusOutput: document.getElementById('statusOutput'),
  nextStepBtn: document.getElementById('nextStepBtn'),
  resetStepBtn: document.getElementById('resetStepBtn'),
  tabButtons: Array.from(document.querySelectorAll('.tab-button')),
  tabContents: Array.from(document.querySelectorAll('.tab-content')),
};

const appState = {
  grammar: null,
  firstSets: null,
  followSets: null,
  ll1: null,
  lr1: null,
  trace: [],
  traceIndex: 0,
  lastMode: null,
};

const exampleGrammar = `E -> T E'
E' -> + T E' | ε
T -> F T'
T' -> * F T' | ε
F -> ( E ) | id`;

function updateStatus(message, type = 'success') {
  elements.statusOutput.textContent = message;
  elements.statusOutput.className = type === 'error' ? 'status-error' : 'status-success';
}

function createTableFromObject(header, rows) {
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  header.forEach(label => {
    const th = document.createElement('th');
    th.textContent = label;
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  rows.forEach(row => {
    const tr = document.createElement('tr');
    row.forEach(value => {
      const td = document.createElement('td');
      if (value instanceof Node) {
        td.appendChild(value);
      } else {
        td.textContent = value;
      }
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  return table;
}

function renderSets(target, sets) {
  target.innerHTML = '';
  const rows = Object.entries(sets).map(([symbol, values]) => [symbol, values.join(', ') || '∅']);
  target.appendChild(createTableFromObject(['Symbol', 'Set'], rows));
}

function renderLL1Table() {
  elements.ll1Conflict.innerHTML = '';
  elements.ll1Table.innerHTML = '';
  if (!appState.ll1) {
    return;
  }

  const { table, conflicts, terminals } = appState.ll1;
  const header = ['Non-terminal', ...terminals];
  const rows = appState.grammar.nonTerminals.map(nt => {
    const row = [nt];
    for (const terminal of terminals) {
      const entry = table[nt][terminal];
      row.push(entry ? `${entry.production.lhs} → ${entry.production.rhs.join(' ')}` : '');
    }
    return row;
  });
  elements.ll1Table.appendChild(createTableFromObject(header, rows));

  if (conflicts.length) {
    elements.ll1Conflict.textContent = `LL(1) conflicts detected: ${conflicts.length}. This grammar is not LL(1).`;
    elements.ll1Conflict.className = 'status-error';
  } else {
    elements.ll1Conflict.textContent = 'LL(1) table generated successfully. No LL(1) conflicts detected.';
    elements.ll1Conflict.className = 'status-success';
  }
}

function renderLR1Table() {
  elements.lr1Conflict.innerHTML = '';
  elements.lr1Table.innerHTML = '';
  elements.lr1States.innerHTML = '';
  if (!appState.lr1) {
    return;
  }
  const { states, action, goto, conflicts, augmented } = appState.lr1;
  const terminals = [...appState.grammar.terminals, '$'];
  const columns = ['State', ...terminals, ...augmented.nonTerminals];
  const rows = states.map((state, index) => {
    const row = [index];
    for (const terminal of terminals) {
      const entry = action[index][terminal];
      if (!entry) {
        row.push('');
      } else if (entry.type === 'shift') {
        row.push(`s${entry.target}`);
      } else if (entry.type === 'reduce') {
        row.push(`r ${entry.production.lhs}→${entry.production.rhs.join(' ')}`);
      } else if (entry.type === 'accept') {
        row.push('acc');
      }
    }
    for (const nonTerminal of augmented.nonTerminals) {
      row.push(goto[index][nonTerminal] ?? '');
    }
    return row;
  });
  elements.lr1Table.appendChild(createTableFromObject(columns, rows));

  const stateLines = states.map((items, index) => {
    const itemLines = items.map(item => {
      const rhs = [...item.rhs];
      rhs.splice(item.dot, 0, '•');
      return `${item.lhs} → ${rhs.join(' ')} , ${item.lookahead}`;
    });
    const container = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = `State ${index}`;
    container.appendChild(title);
    const list = document.createElement('div');
    list.textContent = '\n' + itemLines.join('\n');
    container.appendChild(list);
    return container;
  });
  stateLines.forEach(node => elements.lr1States.appendChild(node));

  if (conflicts.length) {
    elements.lr1Conflict.textContent = `LR(1) table conflicts detected: ${conflicts.length}. Shift/reduce or reduce/reduce conflicts may exist.`;
    elements.lr1Conflict.className = 'status-error';
  } else {
    elements.lr1Conflict.textContent = 'LR(1) table generated successfully. No conflicts detected.';
    elements.lr1Conflict.className = 'status-success';
  }
}

function renderTrace() {
  elements.traceOutput.innerHTML = '';
  if (!appState.trace || appState.trace.length === 0) {
    elements.traceOutput.textContent = 'Run a parser to see the simulation steps.';
    return;
  }
  const step = appState.trace[appState.traceIndex] || appState.trace[appState.trace.length - 1];
  const stepBlock = document.createElement('div');
  stepBlock.className = 'step-highlight';
  stepBlock.textContent = `Step ${appState.traceIndex + 1}/${appState.trace.length}\nStack: ${step.stack.join(' ')}\nInput: ${step.input.join(' ')}\nAction: ${step.action}`;
  if (step.message) {
    const message = document.createElement('div');
    message.textContent = step.message;
    stepBlock.appendChild(message);
  }
  elements.traceOutput.appendChild(stepBlock);
}

function switchTab(tabId) {
  elements.tabButtons.forEach(button => {
    button.classList.toggle('active', button.dataset.tab === tabId);
  });
  elements.tabContents.forEach(content => {
    content.classList.toggle('active', content.id === tabId);
  });
}

function runGrammarAnalysis() {
  const text = elements.grammarInput.value;
  if (!text.trim()) {
    updateStatus('Please enter a grammar before computing.', 'error');
    return;
  }
  try {
    const grammar = parseGrammar(text);
    const firstSets = computeFirst(grammar);
    const followSets = computeFollow(grammar, firstSets);
    const ll1 = buildLL1Table(grammar, firstSets, followSets);
    const lr1 = buildLR1Table(grammar);
    appState.grammar = grammar;
    appState.firstSets = firstSets;
    appState.followSets = followSets;
    appState.ll1 = ll1;
    appState.lr1 = lr1;
    appState.trace = [];
    appState.traceIndex = 0;
    renderSets(elements.firstTables, firstSets);
    renderSets(elements.followTables, followSets);
    renderLL1Table();
    renderLR1Table();
    updateStatus('Grammar parsed and tables computed successfully.');
  } catch (error) {
    updateStatus(error.message || 'Failed to parse grammar.', 'error');
  }
}

function runLL1Simulation() {
  if (!appState.grammar || !appState.ll1) {
    updateStatus('Compute grammar tables before running LL(1).', 'error');
    return;
  }
  const inputText = elements.inputString.value;
  const tokens = tokenizeInput(inputText);
  if (tokens.length === 0) {
    updateStatus('Enter a string to parse for LL(1).', 'error');
    return;
  }
  const { trace, error } = parseLL1(appState.grammar, appState.ll1.table, tokens);
  appState.trace = trace;
  appState.traceIndex = 0;
  appState.lastMode = 'LL(1)';
  renderTrace();
  if (error) {
    updateStatus(`LL(1) parse error: ${error}`, 'error');
  } else {
    updateStatus('LL(1) simulation ready. Use Next Step to advance.');
  }
  switchTab('ll1Tab');
}

function runLR1Simulation() {
  if (!appState.grammar || !appState.lr1) {
    updateStatus('Compute grammar tables before running LR(1).', 'error');
    return;
  }
  const inputText = elements.inputString.value;
  const tokens = tokenizeInput(inputText);
  if (tokens.length === 0) {
    updateStatus('Enter a string to parse for LR(1).', 'error');
    return;
  }
  const { trace, error } = parseLR1(appState.grammar, appState.lr1, tokens);
  appState.trace = trace;
  appState.traceIndex = 0;
  appState.lastMode = 'LR(1)';
  renderTrace();
  if (error) {
    updateStatus(`LR(1) parse error: ${error}`, 'error');
  } else {
    updateStatus('LR(1) simulation ready. Use Next Step to advance.');
  }
  switchTab('lr1Tab');
}

function nextStep() {
  if (!appState.trace || appState.trace.length === 0) {
    updateStatus('No simulation available. Run a parser first.', 'error');
    return;
  }
  if (appState.traceIndex < appState.trace.length - 1) {
    appState.traceIndex += 1;
    renderTrace();
  } else {
    updateStatus('Simulation complete. Reset to start over.', 'success');
  }
}

function resetStep() {
  appState.traceIndex = 0;
  renderTrace();
  updateStatus('Simulation reset.');
}

function exportJson() {
  if (!appState.grammar) {
    updateStatus('Compute grammar tables before exporting JSON.', 'error');
    return;
  }
  const data = {
    grammar: appState.grammar,
    firstSets: appState.firstSets,
    followSets: appState.followSets,
    ll1: {
      table: appState.ll1.table,
      conflicts: appState.ll1.conflicts,
    },
    lr1: {
      conflicts: appState.lr1.conflicts,
    },
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'parser-simulator-export.json';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  updateStatus('Exported tables as JSON.');
}

function toggleTheme() {
  document.body.classList.toggle('dark');
  const dark = document.body.classList.contains('dark');
  elements.toggleThemeBtn.textContent = dark ? 'Light Mode' : 'Dark Mode';
}

function attachListeners() {
  elements.parseGrammarBtn.addEventListener('click', runGrammarAnalysis);
  elements.computeAllBtn.addEventListener('click', runGrammarAnalysis);
  elements.runLl1Btn.addEventListener('click', runLL1Simulation);
  elements.runLr1Btn.addEventListener('click', runLR1Simulation);
  elements.nextStepBtn.addEventListener('click', nextStep);
  elements.resetStepBtn.addEventListener('click', resetStep);
  elements.loadExampleBtn.addEventListener('click', () => {
    elements.grammarInput.value = exampleGrammar;
    runGrammarAnalysis();
  });
  elements.exportJsonBtn.addEventListener('click', exportJson);
  elements.toggleThemeBtn.addEventListener('click', toggleTheme);
  elements.tabButtons.forEach(button => {
    button.addEventListener('click', () => switchTab(button.dataset.tab));
  });
}

function init() {
  elements.grammarInput.value = exampleGrammar;
  attachListeners();
  runGrammarAnalysis();
}

init();
